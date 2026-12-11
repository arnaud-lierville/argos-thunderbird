// Applications Grist : client de l'API (lecture seule, arrière-plan seulement, rien sans la permission
// facultative ORIGINE_GRIST) et mise en forme des lignes (pure, sans base).
// API : GET /api/docs/<doc>/tables → { tables: [{ id }] } ; /tables/<t>/columns → { columns: [{ id, fields }] } ;
// /tables/<t>/records → { records: [{ id, fields }] }. Une référence = numéro de ligne (0 : vide), une
// liste = ["L", …], une date = secondes (UTC), une erreur de formule = ["E", …].

import { ADRESSE_GRIST, ORIGINE_GRIST, type AppGrist, type ColonneGrist, type CopieGrist, type FicheGrist, type PersonneGrist, type TableGrist, type ValeurGrist } from "./grist-commun";

export interface LigneGrist {
  id: number;
  fields: Record<string, unknown>;
}

const DELAI_MS = 60_000;

/** GET sur l'API de Grist (la clé n'est envoyée qu'à grist.numerique.gouv.fr). */
async function lireGristApi<T>(cle: string, chemin: string, quoi: string): Promise<T> {
  if (!(await messenger.permissions.contains({ origins: [ORIGINE_GRIST] }))) {
    throw new Error("Argos n'a pas l'autorisation de lire Grist (Options → Applications Grist : l'activer).");
  }
  if (!cle) throw new Error("Aucune clé d'API Grist (Options → Applications Grist).");
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), DELAI_MS);
  let rep: Response;
  try {
    rep = await fetch(`${ADRESSE_GRIST}/api/docs/${chemin}`, {
      headers: { Authorization: `Bearer ${cle}` },
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: arret.signal,
    });
  } catch {
    throw new Error(arret.signal.aborted ? "Grist n'a pas répondu à temps." : "Grist ne répond pas (pas de connexion ?).");
  } finally {
    clearTimeout(minuterie);
  }
  if (rep.status === 401) throw new Error("Clé refusée par Grist (vérifiez-la dans Options → Applications Grist).");
  if (rep.status === 403) throw new Error(`Grist refuse l'accès à ${quoi} avec cette clé.`);
  if (rep.status === 404) throw new Error(`${quoi[0].toUpperCase()}${quoi.slice(1)} introuvable dans Grist (vérifiez l'adresse du document).`);
  if (!rep.ok) throw new Error(`Grist a répondu ${rep.status} pour ${quoi}.`);
  return (await rep.json()) as T;
}

/** Lit toutes les lignes d'une table ; les colonnes `jamais` sont retirées aussitôt (jamais gardées). */
export async function lireTableGrist(cle: string, doc: string, table: string, jamais: string[] = []): Promise<LigneGrist[]> {
  const j = await lireGristApi<{ records?: LigneGrist[] }>(cle, `${encodeURIComponent(doc)}/tables/${encodeURIComponent(table)}/records`, `la table « ${table} »`);
  const exclues = jamais.filter((x) => x.startsWith(`${table}.`)).map((x) => x.slice(table.length + 1));
  const lignes = Array.isArray(j.records) ? j.records : [];
  if (exclues.length) for (const l of lignes) for (const c of exclues) delete l.fields[c];
  return lignes;
}

/** Tables et colonnes du document (colonnes techniques de Grist exclues). */
export async function lireStructureGrist(cle: string, doc: string): Promise<TableGrist[]> {
  const d = encodeURIComponent(doc);
  const { tables = [] } = await lireGristApi<{ tables?: { id: string }[] }>(cle, `${d}/tables`, "ce document");
  const visibles = tables.filter((t) => !t.id.startsWith("GristHidden_") && !t.id.startsWith("_grist"));
  return Promise.all(
    visibles.map(async (t) => {
      const { columns = [] } = await lireGristApi<{ columns?: { id: string; fields: Record<string, unknown> }[] }>(
        cle,
        `${d}/tables/${encodeURIComponent(t.id)}/columns`,
        `la table « ${t.id} »`,
      );
      return { id: t.id, colonnes: columns.filter((c) => !c.id.startsWith("gristHelper_") && c.id !== "manualSort").map(colonne) };
    }),
  );
}

function colonne(c: { id: string; fields: Record<string, unknown> }): ColonneGrist {
  const f = c.fields;
  const type = typeof f.type === "string" ? f.type : "Any";
  const ref = type.match(/^Ref(?:List)?:(.+)$/)?.[1];
  let choix: string[] | undefined;
  if (typeof f.widgetOptions === "string" && f.widgetOptions) {
    try {
      const o = JSON.parse(f.widgetOptions) as { choices?: unknown };
      if (Array.isArray(o.choices)) choix = o.choices.filter((x): x is string => typeof x === "string");
    } catch {
      /* options illisibles : sans choix */
    }
  }
  return {
    id: c.id,
    libelle: typeof f.label === "string" && f.label ? f.label : c.id,
    type,
    ...(ref ? { ref } : {}),
    ...(typeof f.colRef === "number" ? { colRef: f.colRef } : {}),
    ...(typeof f.visibleCol === "number" && f.visibleCol ? { visible: f.visibleCol } : {}),
    ...(choix ? { choix } : {}),
  };
}

/** Tables à lire pour une application : principale, liées, et celles que visent ses références. */
export function tablesALire(app: AppGrist, structure: TableGrist[]): string[] {
  const parId = new Map(structure.map((t) => [t.id, t]));
  const res = new Set([app.table, ...app.liees.filter((t) => parId.has(t))]);
  for (const t of [...res]) for (const c of parId.get(t)?.colonnes ?? []) if (c.ref && parId.has(c.ref)) res.add(c.ref);
  return [...res];
}

// ---------------------------------------------------------------------------
// Mise en forme (pure)
// ---------------------------------------------------------------------------

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const liste = (v: unknown): unknown[] => (Array.isArray(v) && v[0] === "L" ? v.slice(1) : []);
const estErreur = (v: unknown) => Array.isArray(v) && v[0] === "E";

/** Commune lisible (« BOURGES » → « Bourges ») ; laissée telle quelle si elle a des minuscules. */
function communeLisible(c: string): string {
  if (c !== c.toUpperCase()) return c;
  return c.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

/**
 * Nom propre d'un établissement, sans son type ni sa précision : « Lycée général et technologique
 * Marguerite de Navarre » → « Marguerite de Navarre ». Rien de reconnu : le nom entier.
 */
export function nomCourtEtablissement(nom: string): string {
  const sansPrecision = nom.split(/\s+-\s+/)[0].trim();
  const court = sansPrecision
    .replace(
      /^(?:lyc[ée]e(?:\s+(?:g[ée]n[ée]ral|polyvalent|professionnel|technologique|agricole|et|des\s+m[ée]tiers))*|coll[èe]ge|erea|lpo|lgt|lp|ensemble\s+scolaire|[ée]tablissement\s+r[ée]gional\s+d'enseignement\s+adapt[ée])(?:\s+priv[ée]e?)?\s+/i,
      "",
    )
    .trim();
  return court || sansPrecision || nom;
}

/** « Nom propre (Commune) » d'un établissement. */
export function nomAvecCommune(etab: { nom: string; commune: string }): string {
  return etab.commune ? `${nomCourtEtablissement(etab.nom)} (${communeLisible(etab.commune)})` : nomCourtEtablissement(etab.nom);
}

export interface ContexteMiseEnForme {
  /** Établissement de l'annuaire d'Argos (par l'UAI). */
  etablissement: (uai: string) => { nom: string; commune: string; departement?: string; lat?: number; lon?: number } | undefined;
}

/** « Coordonnateur·trices » → « Coordonnateur·trice » ; « Formateurs » → « Formateur ». */
export function auSingulier(libelle: string): string {
  return libelle
    .split(/\s+/)
    .map((m) => (m.length > 3 && /[^s]s$/i.test(m) ? m.slice(0, -1) : m))
    .join(" ");
}

const MOTIF_UAI = /\b\d{7}[A-Z]\b/g;
const MOTIF_EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** Les lignes de la table principale d'une application, mises en forme pour la vue. */
export function fichesGrist(app: AppGrist, structure: TableGrist[], lignes: Map<string, LigneGrist[]>, ctx: ContexteMiseEnForme): CopieGrist {
  const tables = new Map(structure.map((t) => [t.id, t]));
  const parLigne = new Map([...lignes].map(([t, l]) => [t, new Map(l.map((x) => [x.id, x]))]));
  const jamais = new Set(app.jamais);
  const colonnesDe = (t: string) => (tables.get(t)?.colonnes ?? []).filter((c) => !jamais.has(`${t}.${c.id}`));
  const principale = tables.get(app.table);
  if (!principale) throw new Error(`Table « ${app.table} » introuvable dans le document.`);

  // Colonne affichée d'une table visée par une référence : `visibleCol`, sinon un nom parlant, sinon le premier texte.
  const affichee = (c: ColonneGrist): string | undefined => {
    const cible = c.ref ? tables.get(c.ref) : undefined;
    if (!cible) return undefined;
    const parRef = c.visible ? cible.colonnes.find((x) => x.colRef === c.visible) : undefined;
    return (
      parRef?.id ??
      cible.colonnes.find((x) => /^(nom_complet|libelle|titre|nom|name|label)$/i.test(x.id))?.id ??
      cible.colonnes.find((x) => x.type === "Text")?.id
    );
  };
  const memoAffichee = new Map<string, string | undefined>();
  const valeurRef = (c: ColonneGrist, id: unknown): string => {
    if (typeof id !== "number" || id <= 0 || !c.ref) return "";
    const cle = `${c.ref}|${c.visible ?? ""}`;
    if (!memoAffichee.has(cle)) memoAffichee.set(cle, affichee(c));
    const col = memoAffichee.get(cle);
    const l = parLigne.get(c.ref)?.get(id);
    const v = col && l ? l.fields[col] : undefined;
    return estErreur(v) || Array.isArray(v) ? "" : texte(v);
  };

  const lisible = (c: ColonneGrist, v: unknown): string => {
    if (v === null || v === undefined || estErreur(v)) return "";
    if (c.type.startsWith("RefList:")) return liste(v).map((x) => valeurRef(c, x)).filter(Boolean).join(", ");
    if (c.type.startsWith("Ref:")) return valeurRef(c, v);
    if (c.type === "ChoiceList") return liste(v).map(texte).filter(Boolean).join(", ");
    if (c.type === "Attachments") {
      const n = liste(v).length;
      return n ? `${n} pièce${n > 1 ? "s" : ""} jointe${n > 1 ? "s" : ""}` : "";
    }
    if (c.type === "Date" && typeof v === "number") return new Date(v * 1000).toLocaleDateString("fr-FR", { timeZone: "UTC" });
    if (c.type.startsWith("DateTime") && typeof v === "number") return new Date(v * 1000).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
    if (c.type === "Bool") return v === true ? "Oui" : v === false ? "Non" : "";
    if ((c.type === "Numeric" || c.type === "Int") && typeof v === "number") return v.toLocaleString("fr-FR");
    return Array.isArray(v) || typeof v === "object" ? "" : texte(v);
  };

  const col = (t: string, id?: string) => (id ? colonnesDe(t).find((c) => c.id === id) : undefined);
  const cTitre = col(app.table, app.titre);
  const cEtat = col(app.table, app.etat);
  const cLien = col(app.table, app.lien);
  const cEtab = col(app.table, app.etablissement);
  const cAppoint = app.appoint.map((id) => col(app.table, id)).filter((c): c is ColonneGrist => !!c).slice(0, 3);
  const cPersonnes = app.personnes.map((id) => col(app.table, id)).filter((c): c is ColonneGrist => !!c && !!c.ref);

  // Tables de personnes (colonne e-mail) et d'établissements (colonne UAI).
  const colEmail = (t: string) => colonnesDe(t).find((c) => /^(e-?mail|courriel|mail|adresse_?e?mail)$/i.test(c.id) || /e-?mail|courriel/i.test(c.libelle));
  const colUai = (t: string) => colonnesDe(t).find((c) => /^uai$/i.test(c.id));
  const idsDe = (c: ColonneGrist, v: unknown) => (c.type.startsWith("RefList:") ? liste(v) : [v]).filter((x): x is number => typeof x === "number" && x > 0);
  const uaiDeLigne = (t: string, id: number) => {
    const cu = colUai(t);
    const l = parLigne.get(t)?.get(id);
    return cu && l ? texte(l.fields[cu.id]).toUpperCase() : "";
  };
  const nomEtab = (uai: string, repli: string) => ctx.etablissement(uai)?.nom || repli || uai;

  /** Personnes désignées par une colonne (référence vers une table de personnes, ou adresses écrites). */
  const personnesDe = (c: ColonneGrist, v: unknown, uaiLigne: string): PersonneGrist[] => {
    const fonction = auSingulier(c.libelle);
    if (c.ref) {
      const ce = colEmail(c.ref);
      if (!ce) return [];
      const cols = colonnesDe(c.ref);
      const cPrenom = cols.find((x) => /^pr[ée]nom$/i.test(x.id));
      const cNom = cols.find((x) => /^nom$/i.test(x.id));
      // Établissement propre de la personne : une référence vers une table d'établissements.
      const cEtabP = cols.find((x) => x.ref && !!colUai(x.ref) && !x.type.startsWith("RefList:"));
      return idsDe(c, v)
        .map((id): PersonneGrist | null => {
          const l = parLigne.get(c.ref!)?.get(id);
          const email = texte(l?.fields[ce.id]).toLowerCase();
          if (!email.includes("@")) return null;
          const etabP = cEtabP && l ? l.fields[cEtabP.id] : undefined;
          const uai = (typeof etabP === "number" && etabP > 0 ? uaiDeLigne(cEtabP!.ref!, etabP) : "") || uaiLigne;
          return {
            email,
            nom: valeurRef(c, id) || email,
            ...(cPrenom && l && texte(l.fields[cPrenom.id]) ? { prenom: texte(l.fields[cPrenom.id]) } : {}),
            ...(cNom && l && texte(l.fields[cNom.id]) ? { nomFamille: texte(l.fields[cNom.id]) } : {}),
            libelle: c.libelle,
            fonction,
            ...(uai ? { uai } : {}),
          };
        })
        .filter((x): x is PersonneGrist => !!x);
    }
    if (typeof v !== "string") return [];
    return [...new Set(v.match(MOTIF_EMAIL) ?? [])].map((e) => ({ email: e.toLowerCase(), nom: e.toLowerCase(), libelle: c.libelle, fonction, ...(uaiLigne ? { uai: uaiLigne } : {}) }));
  };

  /** Établissements désignés par une colonne (référence vers une table d'établissements, ou UAI écrits). */
  const etabsDe = (c: ColonneGrist, v: unknown): { uai: string; nom: string }[] => {
    if (c.ref) {
      if (!colUai(c.ref)) return [];
      return idsDe(c, v)
        .map((id) => ({ uai: uaiDeLigne(c.ref!, id), nom: valeurRef(c, id) }))
        .filter((x) => x.uai)
        .map((x) => ({ uai: x.uai, nom: nomEtab(x.uai, x.nom) }));
    }
    if (typeof v !== "string") return [];
    return [...new Set(v.toUpperCase().match(MOTIF_UAI) ?? [])].map((uai) => ({ uai, nom: nomEtab(uai, uai) }));
  };

  // UAI de la ligne : colonne Établissement choisie.
  const uaiDe = (v: unknown): string => (cEtab ? (etabsDe(cEtab, v)[0]?.uai ?? "") : "");

  // Ce qui ne se lit pas : colonne e-mail absente ou vide (règle d'accès), table refusée.
  const avertissements: string[] = [];
  for (const c of cPersonnes) {
    const ce = colEmail(c.ref!);
    if (!lignes.has(c.ref!)) continue;
    if (!ce) avertissements.push(`« ${c.libelle} » : la table ${c.ref} n'a pas de colonne e-mail lisible ; ces personnes ne sont pas reconnues.`);
    else if (!(lignes.get(c.ref!) ?? []).some((l) => texte(l.fields[ce.id]).includes("@")))
      avertissements.push(`« ${c.libelle} » : aucune adresse lisible dans ${c.ref} (colonne masquée par une règle d'accès de Grist ?).`);
  }

  // Tables liées : lignes regroupées par la référence vers la table principale.
  const liees = app.liees
    .filter((t) => tables.has(t) && t !== app.table)
    .map((t) => {
      const versPrincipale = colonnesDe(t).find((c) => c.type === `Ref:${app.table}`);
      const voulues = app.colonnesLiees?.[t];
      const montrees = (voulues ? voulues.map((id) => col(t, id)).filter((c): c is ColonneGrist => !!c) : colonnesDe(t).filter((c) => c !== versPrincipale && !c.type.startsWith("RefList:"))).slice(0, voulues ? 6 : 3);
      const groupes = new Map<number, string[][]>();
      if (versPrincipale) {
        for (const l of lignes.get(t) ?? []) {
          const p = l.fields[versPrincipale.id];
          if (typeof p !== "number" || p <= 0) continue;
          const g = groupes.get(p) ?? [];
          g.push(montrees.map((c) => lisible(c, l.fields[c.id])));
          groupes.set(p, g);
        }
      }
      return { table: t, colonnes: montrees.map((c) => c.libelle), groupes, sansLien: !versPrincipale };
    });
  // Références de la table principale vers une table liée : montrées dans le détail, pas en champ.
  const versLiees = new Set(liees.map((l) => l.table));

  const fiches: FicheGrist[] = (lignes.get(app.table) ?? []).map((l) => {
    const f = l.fields;
    const uai = uaiDe(cEtab ? f[cEtab.id] : undefined);
    const etab = uai ? ctx.etablissement(uai) : undefined;
    const valeur = (c: ColonneGrist): ValeurGrist => {
      const etabs = etabsDe(c, f[c.id]);
      const gens = personnesDe(c, f[c.id], uai);
      return { libelle: c.libelle, valeur: lisible(c, f[c.id]), ...(etabs.length ? { etabs } : {}), ...(gens.length ? { gens } : {}) };
    };
    const titre = (app.titreEtablissement && etab ? nomAvecCommune(etab) : "") || (cTitre ? lisible(cTitre, f[cTitre.id]) : "") || `Ligne ${l.id}`;
    const lien = cLien ? texte(f[cLien.id]) : "";
    return {
      ligne: l.id,
      titre,
      ...(cEtat && lisible(cEtat, f[cEtat.id]) ? { etat: lisible(cEtat, f[cEtat.id]) } : {}),
      appoint: cAppoint.map((c) => ({ libelle: c.libelle, valeur: lisible(c, f[c.id]) })).filter((x) => x.valeur),
      personnes: cPersonnes.flatMap((c) => personnesDe(c, f[c.id], uai)),
      ...(uai ? { uai } : {}),
      ...(etab?.departement ? { departement: etab.departement } : {}),
      ...(typeof etab?.lat === "number" && typeof etab?.lon === "number" ? { position: { lat: etab.lat, lon: etab.lon } } : {}),
      ...(/^https?:\/\//.test(lien) ? { lien } : {}),
      champs: colonnesDe(app.table)
        .filter((c) => !(c.ref && versLiees.has(c.ref)))
        .map(valeur)
        .filter((x) => x.valeur),
      liees: liees.filter((x) => !x.sansLien).map((x) => ({ table: x.table, colonnes: x.colonnes, lignes: x.groupes.get(l.id) ?? [] })),
    };
  });
  fiches.sort((a, b) => a.titre.localeCompare(b.titre, "fr"));

  const valeursEtat = cEtat ? [...new Set([...(cEtat.choix ?? []), ...fiches.map((x) => x.etat ?? "").filter(Boolean)])] : [];
  return { fiches, ...(cEtat ? { etat: { libelle: cEtat.libelle, valeurs: valeursEtat } } : {}), ...(avertissements.length ? { avertissements } : {}) };
}
