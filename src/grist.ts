// Applications Grist : client de l'API (lecture seule) et calcul de l'import LaboMath (pur, sans base).
// Client : arrière-plan seulement, rien sans la permission facultative (ORIGINE_GRIST).
// API : GET /api/docs/<document>/tables/<table>/records → { records: [{ id, fields }] } ;
// une référence = numéro de ligne (0 : vide), une liste de références = ["L", 1, 2], une date = secondes (UTC).

import { ADRESSE_GRIST, ORIGINE_GRIST, type ChangementImport, type LigneImport } from "./grist-commun";
import type { ChampPropre, Contact, Domaine, Dossier, EtatDossier, Participant, Role, TypeChamp } from "./types";

export interface LigneGrist {
  id: number;
  fields: Record<string, unknown>;
}

const DELAI_MS = 60_000;

/** Lit toutes les lignes d'une table (la clé n'est envoyée qu'à grist.numerique.gouv.fr). */
export async function lireTableGrist(cle: string, doc: string, table: string): Promise<LigneGrist[]> {
  if (!(await messenger.permissions.contains({ origins: [ORIGINE_GRIST] }))) {
    throw new Error("Argos n'a pas l'autorisation de lire Grist (Options → Applications Grist : l'activer).");
  }
  if (!cle) throw new Error("Aucune clé d'API Grist (Options → Applications Grist).");
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), DELAI_MS);
  let rep: Response;
  try {
    rep = await fetch(`${ADRESSE_GRIST}/api/docs/${encodeURIComponent(doc)}/tables/${encodeURIComponent(table)}/records`, {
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
  if (rep.status === 403) throw new Error(`Grist refuse l'accès à la table « ${table} » avec cette clé.`);
  if (rep.status === 404) throw new Error(`Document ou table « ${table} » introuvable dans Grist (vérifiez l'adresse du document).`);
  if (!rep.ok) throw new Error(`Grist a répondu ${rep.status} pour « ${table} ».`);
  const j = (await rep.json()) as { records?: LigneGrist[] };
  return Array.isArray(j.records) ? j.records : [];
}

// ---------------------------------------------------------------------------
// LaboMath (grist-labomath-app) → domaine Labomaths
// ---------------------------------------------------------------------------

/** Champs du domaine remplis par l'import (ajoutés s'ils manquent). */
export const CHAMPS_LABOMATH = [
  { cle: "etab", label: "Établissement", type: "etablissement" },
  { cle: "coord", label: "Coordonnateur·trices", type: "personnes", options: ["Coordonnateur·trice"] },
  { cle: "them", label: "Thématique", type: "texte" },
  { cle: "date", label: "Date de création", type: "date" },
  { cle: "assoc", label: "Établissements associés", type: "texte" },
  { cle: "rapports", label: "Rapports (Grist)", type: "texte" },
  { cle: "lien", label: "Grist", type: "lien" },
] as const satisfies readonly { cle: string; label: string; type: TypeChamp; options?: string[] }[];

export type CleChampLabomath = (typeof CHAMPS_LABOMATH)[number]["cle"];
type SpecChamp = (typeof CHAMPS_LABOMATH)[number];

export const ROLE_COORDO = "Coordonnateur·trice";

/** Champ du domaine qui reçoit cette donnée : Établissement = le premier champ de ce type ; sinon même libellé et même type. */
export function trouverChamp(champs: ChampPropre[], spec: SpecChamp): ChampPropre | undefined {
  if (spec.type === "etablissement") return champs.find((c) => c.type === "etablissement" && !c.masque) ?? champs.find((c) => c.type === "etablissement");
  const l = spec.label.toLowerCase();
  return champs.find((c) => c.type === spec.type && c.label.toLowerCase() === l && !c.masque) ?? champs.find((c) => c.type === spec.type && c.label.toLowerCase() === l);
}

export interface TablesLabomath {
  labos: LigneGrist[];
  personnes: LigneGrist[];
  etablissements: LigneGrist[];
  /** null : table illisible (droits) ; le champ « Rapports (Grist) » n'est alors pas rempli. */
  rapports: LigneGrist[] | null;
}

export interface ContexteLabomath {
  doc: string;
  adresse: string;
  domaine: Domaine;
  /** Dossiers du domaine (hors Général). */
  dossiers: Dossier[];
  contacts: Map<string, Contact>;
  /** Nom d'un établissement de l'annuaire d'Argos (par l'UAI). */
  nomEtablissement: (uai: string) => string | undefined;
  /** Commune d'un établissement de l'annuaire d'Argos (par l'UAI). */
  communeEtablissement?: (uai: string) => string | undefined;
}

export interface PlanLabo {
  cle: string;
  ligne: number;
  dossierId?: string;
  nom: string;
  /** Absent : rien à écrire dans ce champ (ex. Rapports si la table est illisible). */
  valeurs: Partial<Record<CleChampLabomath, string>>;
  etat: EtatDossier;
  apercu: LigneImport;
}

export interface PlanPersonne {
  cle: string;
  email: string;
  prenom: string;
  nom: string;
  role?: Role;
  ligne: number;
  existe: boolean;
  apercu: LigneImport;
}

export interface PlanLabomath {
  labos: PlanLabo[];
  personnes: PlanPersonne[];
  champsAjoutes: string[];
}

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const ref = (v: unknown): number => (typeof v === "number" && v > 0 ? v : 0);
const refs = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === "number" && x > 0) : []);

/** Date Grist (secondes depuis 1970, UTC, ou texte) → AAAA-MM-JJ. */
export function dateGrist(v: unknown): string {
  if (typeof v === "number" && Number.isFinite(v)) return new Date(v * 1000).toISOString().slice(0, 10);
  const t = texte(v);
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : "";
}

/** État Argos d'un laboratoire d'après son état LaboMath (décidé le 07/12/2026). */
export function etatDepuisGrist(etat: string): EtatDossier {
  return etat === "Actif" ? "actif" : etat === "En projet" ? "veille" : etat === "Inactif" ? "clos" : "actif";
}

const LIBELLES_ETAT: Record<EtatDossier, string> = { actif: "Actif", veille: "En veille", clos: "Clos", archive: "Archivé" };

/** Commune lisible (« BOURGES » → « Bourges », « LA CHATRE » → « La Chatre ») ; laissée telle quelle si elle a des minuscules. */
function communeLisible(c: string): string {
  if (c !== c.toUpperCase()) return c;
  return c.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

/**
 * Nom propre d'un établissement, sans son type ni sa précision : « Lycée général et technologique
 * Marguerite de Navarre » → « Marguerite de Navarre » ; « Lycée polyvalent Balzac-D'Alembert - Lycée
 * des métiers… » → « Balzac-D'Alembert ». Rien de reconnu : le nom entier.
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

/** Nom d'un dossier de laboratoire : « Nom propre (Commune) » de son établissement (décidé le 07/12/2026). */
export function nomLabo(etab: { nom: string; commune: string } | undefined, nomGrist: string): string {
  if (etab?.nom) return etab.commune ? `${nomCourtEtablissement(etab.nom)} (${communeLisible(etab.commune)})` : nomCourtEtablissement(etab.nom);
  return nomGrist;
}

function normaliser(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Liste de personnes rangée (comparaison sans tenir compte de l'ordre). */
function personnesTriees(json: string): string {
  try {
    const l = JSON.parse(json) as Participant[];
    return l.map((p) => `${p.email.toLowerCase()}|${p.role}`).sort().join(",");
  } catch {
    return json;
  }
}

export function planLabomath(t: TablesLabomath, ctx: ContexteLabomath): PlanLabomath {
  const etabs = new Map(t.etablissements.map((e) => [e.id, e]));
  const pers = new Map(t.personnes.map((p) => [p.id, p]));
  const uaiDe = (id: number) => texte(etabs.get(id)?.fields.UAI).toUpperCase();
  const nomEtab = (id: number) => {
    const uai = uaiDe(id);
    return (uai && ctx.nomEtablissement(uai)) || texte(etabs.get(id)?.fields.Nom);
  };
  const emailDe = (id: number) => texte(pers.get(id)?.fields.Email).toLowerCase();
  const nomPersonne = (email: string) => {
    const p = t.personnes.find((x) => texte(x.fields.Email).toLowerCase() === email);
    const c = ctx.contacts.get(email);
    return (p && `${texte(p.fields.Prenom)} ${texte(p.fields.Nom)}`.trim()) || (c && `${c.prenom} ${c.nom}`.trim()) || email;
  };

  const champs = ctx.domaine.champs;
  const champsAjoutes = CHAMPS_LABOMATH.filter((s) => !trouverChamp(champs, s)).map((s) => s.label);

  // Rapports annuels : années et statuts seulement (jamais le contenu).
  const rapportsDe = new Map<number, string>();
  if (t.rapports) {
    const parLabo = new Map<number, { annee: string; statut: string }[]>();
    for (const r of t.rapports) {
      const labo = ref(r.fields.Laboratoire);
      if (!labo) continue;
      const l = parLabo.get(labo) ?? [];
      l.push({ annee: texte(r.fields.Annee), statut: texte(r.fields.Statut) });
      parLabo.set(labo, l);
    }
    for (const [labo, l] of parLabo) {
      rapportsDe.set(
        labo,
        l
          .sort((a, b) => b.annee.localeCompare(a.annee))
          .map((x) => `${x.annee || "?"} : ${x.statut || "?"}`)
          .join(" ; "),
      );
    }
  }

  const deja = new Set<string>();
  const labos: PlanLabo[] = t.labos.map((l) => {
    const f = l.fields;
    const etabId = ref(f.Etablissement);
    const uai = uaiDe(etabId);
    // Nom court d'après l'établissement (annuaire d'Argos, sinon Grist) ; à défaut, le nom donné dans Grist.
    const fe = etabs.get(etabId)?.fields;
    const nomArgos = uai ? ctx.nomEtablissement(uai) : undefined;
    const etab = nomArgos
      ? { nom: nomArgos, commune: ctx.communeEtablissement?.(uai) ?? "" }
      : fe && texte(fe.Nom)
        ? { nom: texte(fe.Nom), commune: texte(fe.Commune) || texte(fe.Ville) }
        : undefined;
    const nom = nomLabo(etab, texte(f.Nom) || texte(f.Libelle) || `Labo ${l.id}`);
    const coord: Participant[] = refs(f.Coordonnateurs)
      .map(emailDe)
      .filter(Boolean)
      .map((email) => ({ email, role: ROLE_COORDO }));
    const valeurs: Partial<Record<CleChampLabomath, string>> = {
      etab: uai,
      coord: coord.length ? JSON.stringify(coord) : "",
      them: texte(f.Thematique),
      date: dateGrist(f.Date_creation),
      assoc: refs(f.Etablissements_associes).map(nomEtab).filter(Boolean).join(" ; "),
      ...(t.rapports ? { rapports: rapportsDe.get(l.id) ?? "" } : {}),
      lien: ctx.adresse,
    };
    const etat = etatDepuisGrist(texte(f.Etat));

    // Dossier existant : même source, sinon même établissement, sinon même nom.
    const champEtab = trouverChamp(champs, CHAMPS_LABOMATH[0]);
    const libres = ctx.dossiers.filter((d) => !deja.has(d.id));
    const d =
      libres.find((x) => x.source?.doc === ctx.doc && x.source.table === "Laboratoires" && x.source.ligne === l.id) ??
      libres.find((x) => !x.source && !!uai && !!champEtab && x.valeurs[champEtab.id]?.toUpperCase() === uai) ??
      libres.find((x) => !x.source && normaliser(x.nom) === normaliser(nom));
    if (d) deja.add(d.id);

    const changements: ChangementImport[] = [];
    const lisible = (s: SpecChamp, v: string): string => {
      if (!v) return "—";
      if (s.cle === "etab") return ctx.nomEtablissement(v) ?? v;
      if (s.cle === "coord") {
        try {
          return (JSON.parse(v) as Participant[]).map((p) => nomPersonne(p.email.toLowerCase())).join(", ");
        } catch {
          return v;
        }
      }
      return v;
    };
    if (d && d.nom !== nom) changements.push({ champ: "Nom", avant: d.nom, apres: nom });
    for (const s of CHAMPS_LABOMATH) {
      const v = valeurs[s.cle];
      if (v === undefined) continue;
      const c = trouverChamp(champs, s);
      const avant = d && c ? (d.valeurs[c.id] ?? "") : "";
      const egal = s.cle === "coord" ? personnesTriees(avant || "[]") === personnesTriees(v || "[]") : avant === v;
      if (d ? !egal : !!v) changements.push({ champ: s.label, avant: d ? lisible(s, avant) : "", apres: lisible(s, v) });
    }
    const etatDiffere = !!d && d.etat !== "archive" && d.etat !== etat;
    const apercu: LigneImport = {
      cle: `labo:${l.id}`,
      action: !d ? "creer" : changements.length ? "maj" : "inchange",
      libelle: nom,
      ...(uai ? { detail: ctx.nomEtablissement(uai) ?? uai } : {}),
      changements,
      ...(etatDiffere ? { etat: { avant: LIBELLES_ETAT[d.etat], apres: LIBELLES_ETAT[etat] } } : {}),
    };
    return { cle: apercu.cle, ligne: l.id, ...(d ? { dossierId: d.id } : {}), nom, valeurs, etat, apercu };
  });

  const personnes: PlanPersonne[] = [];
  const vues = new Set<string>();
  for (const p of t.personnes) {
    const f = p.fields;
    const email = texte(f.Email).toLowerCase();
    if (!email.includes("@") || vues.has(email)) continue;
    vues.add(email);
    const prenom = texte(f.Prenom);
    const nom = texte(f.Nom);
    const etabId = ref(f.Etablissement);
    const uai = uaiDe(etabId);
    const fonction = texte(f.Fonction);
    const lieu = etabId ? nomEtab(etabId) : texte(f.Ville);
    const role: Role | undefined = fonction || lieu ? { fonction, lieu, ...(uai ? { uai } : {}) } : undefined;
    const c = ctx.contacts.get(email);
    const changements: ChangementImport[] = [];
    if (c) {
      if (!c.prenom && prenom) changements.push({ champ: "Prénom", avant: "—", apres: prenom });
      if (!c.nom && nom) changements.push({ champ: "Nom", avant: "—", apres: nom });
      const memeRole = (r: Role) => (uai && r.uai ? r.uai === uai : normaliser(r.lieu) === normaliser(role?.lieu ?? "")) && normaliser(r.fonction) === normaliser(role?.fonction ?? "");
      if (role && !c.roles.some(memeRole)) changements.push({ champ: "Rôle", avant: "", apres: [role.fonction, role.lieu].filter(Boolean).join(", ") });
    }
    personnes.push({
      cle: `personne:${email}`,
      email,
      prenom,
      nom,
      ...(role ? { role } : {}),
      ligne: p.id,
      existe: !!c,
      apercu: {
        cle: `personne:${email}`,
        action: !c ? "creer" : changements.length ? "maj" : "inchange",
        libelle: `${prenom} ${nom}`.trim() || email,
        detail: [email, role ? [role.fonction, role.lieu].filter(Boolean).join(", ") : ""].filter(Boolean).join(" · "),
        changements,
      },
    });
  }
  return { labos, personnes, champsAjoutes };
}
