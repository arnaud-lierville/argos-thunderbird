// Aperçu d'un import : compare les données actuelles à une sauvegarde (fichier ou mail), avant le
// remplacement. Calculs purs : rien n'est écrit, l'import reste un remplacement complet.
//
// Les objets sont rapprochés par leur identifiant (UUID) : une sauvegarde issue de cette base, ou une
// base restaurée depuis elle, partage les mêmes. Deux bases parties chacune de zéro n'ont presque rien
// en commun : `origineCommune` le dit, plutôt qu'un aperçu où tout disparaît et tout apparaît.
//
// Ce qui se recalcule à partir des mails (interlocuteurs d'une conversation, comptes, date du dernier
// mail) et les dates de modification elles-mêmes ne comptent pas comme des différences.

import type { Donnees } from "./db";
import type { Contact, Conversation, Deplacement, Dossier, Rattachement, Regle, Tache } from "./types";

/** Une ligne du tableau : ce que l'import ferait apparaître, disparaître ou changer. */
export interface LigneComparaison {
  type: TypeCompare;
  libelle: string;
  apparaitraient: number;
  disparaitraient: number;
  changeraient: number;
  identiques: number;
  /** Détail (noms), dans le même ordre ; tronqué à `MAX_DETAIL` par catégorie. */
  detail: { apparaitraient: string[]; disparaitraient: string[]; changeraient: string[] };
}

export type TypeCompare = "domaines" | "dossiers" | "conversations" | "classements" | "taches" | "deplacements" | "contacts" | "regles";

export interface Comparaison {
  lignes: LigneComparaison[];
  /** Dernière modification repérée de chaque côté (ISO), si une date est connue. */
  derniereIci?: string;
  derniereSauvegarde?: string;
  /** Date de la sauvegarde (`exporteLe`). */
  exporteLe?: string;
  /** Changements faits ici après la date de la sauvegarde : ce que l'import ferait perdre à coup sûr. */
  apresSauvegarde: number;
  /** Faux : presque aucun dossier ni conversation en commun (bases parties chacune de zéro). */
  origineCommune: boolean;
  /** Vrai : aucune différence. */
  identique: boolean;
}

export const MAX_DETAIL = 15;

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

/** JSON aux clés triées : deux objets égaux donnent le même texte, quel que soit l'ordre des clés. */
function canonique(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonique).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonique(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

function sans<T extends object>(o: T, cles: string[]): Record<string, unknown> {
  const copie = { ...o } as Record<string, unknown>;
  for (const k of cles) delete copie[k];
  return copie;
}

function plusRecente(a: string | undefined, b: string | undefined): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

interface Element {
  cle: string;
  nom: string;
  /** Valeur montrée après le nom (« : Fait ») ; un changement l'affiche « avant → après ». */
  valeur?: string;
  /** Texte comparé (canonique). */
  empreinte: string;
  /** Ce qui a changé, à montrer dans le détail (« notes », « tâches »…), si on sait le dire. */
  parties?: Record<string, string>;
}

/** Compare deux listes d'éléments par leur clé. */
function comparerListes(
  type: TypeCompare,
  libelle: string,
  ici: Element[],
  la: Element[],
): LigneComparaison {
  const mapIci = new Map(ici.map((e) => [e.cle, e]));
  const mapLa = new Map(la.map((e) => [e.cle, e]));
  const ligne: LigneComparaison = {
    type,
    libelle,
    apparaitraient: 0,
    disparaitraient: 0,
    changeraient: 0,
    identiques: 0,
    detail: { apparaitraient: [], disparaitraient: [], changeraient: [] },
  };
  const noter = (cat: "apparaitraient" | "disparaitraient" | "changeraient", texte: string) => {
    ligne[cat]++;
    if (ligne.detail[cat].length < MAX_DETAIL) ligne.detail[cat].push(texte);
  };
  const texte = (e: Element) => (e.valeur !== undefined ? `${e.nom} : ${e.valeur}` : e.nom);
  for (const e of la) {
    const x = mapIci.get(e.cle);
    if (!x) noter("apparaitraient", texte(e));
    else if (x.empreinte === e.empreinte) ligne.identiques++;
    else if (e.valeur !== undefined) noter("changeraient", `${e.nom} : ${x.valeur ?? "?"} → ${e.valeur}`);
    else {
      const quoi = Object.keys(e.parties ?? {}).filter((k) => e.parties![k] !== x.parties?.[k]);
      const renomme = x.nom !== e.nom ? `${x.nom} → ${e.nom}` : e.nom;
      noter("changeraient", quoi.length ? `${renomme} (${quoi.join(", ")})` : renomme);
    }
  }
  for (const e of ici) if (!mapLa.has(e.cle)) noter("disparaitraient", texte(e));
  return ligne;
}

const ETATS: Record<string, string> = { a_traiter: "À traiter", en_attente: "En attente", pour_info: "Pour info", fait: "Fait" };

// ---------------------------------------------------------------------------
// Éléments de chaque type
// ---------------------------------------------------------------------------

/** Dossiers Général : présentés sous le nom de leur domaine, jamais comme des dossiers. */
function generaux(d: Donnees): Set<string> {
  return new Set(d.domaines.map((x) => x.dossierGeneralId).filter((x): x is string => !!x));
}

function nomsDomaines(d: Donnees): Map<string, string> {
  return new Map(d.domaines.map((x) => [x.id, x.nom]));
}

function elementsDomaines(d: Donnees): Element[] {
  return d.domaines.map((x) => ({
    cle: x.id,
    nom: x.nom,
    empreinte: canonique(sans(x, ["ordre"])),
    parties: {
      champs: canonique(x.champs),
      description: x.description ?? "",
      couleur: x.couleur,
      icône: x.icone ?? "",
    },
  }));
}

function elementsDossiers(d: Donnees): Element[] {
  const gen = generaux(d);
  const doms = nomsDomaines(d);
  return d.dossiers
    .filter((x) => !gen.has(x.id))
    .map((x: Dossier) => ({
      cle: x.id,
      nom: `${x.nom} (${doms.get(x.domaineId) ?? "?"})`,
      empreinte: canonique(sans(x, ["modifieLe", "echeancesVues"])),
      parties: {
        état: x.etat,
        champs: canonique(x.valeurs),
        notes: x.notes ?? "",
        tâches: canonique(x.taches ?? []),
        "rendez-vous": canonique(x.rendezVous ?? []),
        déplacements: canonique(x.deplacements ?? []),
        rapports: canonique(x.rapports ?? []),
        domaine: x.domaineId,
      },
    }));
}

function elementsConversations(d: Donnees): Element[] {
  return d.conversations.map((x: Conversation) => ({
    cle: x.id,
    nom: x.sujet || "(sans objet)",
    // Recalculé à partir des mails : interlocuteurs, comptes, dernier mail.
    empreinte: canonique({ messageIds: [...x.messageIds].sort(), detaches: [...(x.detaches ?? [])].sort() }),
    parties: { mails: canonique([...x.messageIds].sort()), détachés: canonique([...(x.detaches ?? [])].sort()) },
  }));
}

/** Classements : une conversation dans un dossier, avec son état. */
function elementsClassements(d: Donnees): Element[] {
  const sujets = new Map(d.conversations.map((c) => [c.id, c.sujet || "(sans objet)"]));
  const gen = generaux(d);
  const doms = nomsDomaines(d);
  const dossiers = new Map(d.dossiers.map((x) => [x.id, gen.has(x.id) ? doms.get(x.domaineId) ?? "?" : x.nom]));
  return d.rattachements.map((r: Rattachement) => ({
    cle: `${r.conversationId}>${r.dossierId}`,
    nom: `${sujets.get(r.conversationId) ?? "?"} → ${dossiers.get(r.dossierId) ?? "?"}`,
    valeur: ETATS[r.etat] ?? r.etat,
    empreinte: r.etat,
  }));
}

function elementsTaches(d: Donnees): Element[] {
  return d.dossiers.flatMap((x) =>
    (x.taches ?? []).map((t: Tache) => ({
      cle: t.id,
      nom: `${t.texte}${t.faiteLe ? " (faite)" : ""}`,
      empreinte: canonique({ ...t, dossier: x.id }),
      parties: { texte: t.texte, échéance: t.echeance ?? "", faite: t.faiteLe ? "oui" : "", dossier: x.id },
    })),
  );
}

function elementsDeplacements(d: Donnees): Element[] {
  return d.dossiers.flatMap((x) =>
    (x.deplacements ?? []).map((t: Deplacement) => ({
      cle: t.id,
      nom: `${t.date.split("-").reverse().join("/")} ${t.objet}`.trim(),
      empreinte: canonique(sans({ ...t, dossier: x.id }, ["modifieLe"])),
    })),
  );
}

function elementsContacts(d: Donnees): Element[] {
  return d.contacts.map((c: Contact) => ({
    cle: c.email,
    nom: [c.prenom, c.nom].filter(Boolean).join(" ") || c.nomAffiche || c.email,
    empreinte: canonique(sans(c, ["modifieLe", "nomAffiche"])),
    parties: { nom: `${c.prenom} ${c.nom}`, téléphone: c.telephone, rôles: canonique(c.roles), ignoré: c.ignore ? "oui" : "" },
  }));
}

function elementsRegles(d: Donnees): Element[] {
  const regles = (d.reglages.find((r) => r.cle === "regles")?.valeur ?? []) as Regle[];
  if (!Array.isArray(regles)) return [];
  return regles.map((r) => ({
    cle: r.id,
    nom: r.nom,
    // L'apprentissage (pause, promotion) suit la règle : ce n'est pas une modification de l'utilisateur.
    empreinte: canonique(sans(r, ["modifieLe", "pauseAuto", "promotionRefusee", "promotionReporteeLe"])),
  }));
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** Toutes les dates de modification connues d'un jeu de données. */
function dates(d: Donnees): string[] {
  const res: string[] = [];
  for (const x of d.dossiers) {
    res.push(x.modifieLe);
    for (const t of x.taches ?? []) res.push(t.creeLe, t.faiteLe ?? "");
    for (const t of x.deplacements ?? []) res.push(t.modifieLe);
    for (const t of x.rapports ?? []) res.push(t.le);
  }
  for (const r of d.rattachements) res.push(r.etatDepuis);
  for (const c of d.contacts) res.push(c.modifieLe);
  const regles = d.reglages.find((r) => r.cle === "regles")?.valeur;
  if (Array.isArray(regles)) for (const r of regles as Regle[]) res.push(r.modifieLe ?? r.creeLe);
  return res.filter((x) => typeof x === "string" && x.length >= 10);
}

// ---------------------------------------------------------------------------
// Comparaison
// ---------------------------------------------------------------------------

/**
 * Compare les données actuelles (`ici`) à celles d'une sauvegarde déjà vérifiée et mise au format actuel
 * (`la`). `exporteLe` : date de la sauvegarde.
 */
export function comparerDonnees(ici: Donnees, la: Donnees, exporteLe?: string): Comparaison {
  const lignes = [
    comparerListes("domaines", "Domaines", elementsDomaines(ici), elementsDomaines(la)),
    comparerListes("dossiers", "Dossiers", elementsDossiers(ici), elementsDossiers(la)),
    comparerListes("conversations", "Conversations suivies", elementsConversations(ici), elementsConversations(la)),
    comparerListes("classements", "Classements (conversation → dossier, état)", elementsClassements(ici), elementsClassements(la)),
    comparerListes("taches", "Tâches", elementsTaches(ici), elementsTaches(la)),
    comparerListes("deplacements", "Déplacements", elementsDeplacements(ici), elementsDeplacements(la)),
    comparerListes("contacts", "Annuaire", elementsContacts(ici), elementsContacts(la)),
    comparerListes("regles", "Règles de classement", elementsRegles(ici), elementsRegles(la)),
  ];

  const datesIci = dates(ici);
  const datesLa = dates(la);
  const derniereIci = datesIci.reduce<string | undefined>((m, x) => plusRecente(m, x), undefined);
  const derniereSauvegarde = datesLa.reduce<string | undefined>((m, x) => plusRecente(m, x), undefined);
  const reference = exporteLe ?? derniereSauvegarde;
  const apresSauvegarde = reference ? datesIci.filter((x) => x > reference).length : 0;

  // Origine commune : au moins un dossier ou une conversation de même identifiant de part et d'autre,
  // s'il y en a des deux côtés.
  const communs = (a: { id: string }[], b: { id: string }[]) => {
    const ids = new Set(a.map((x) => x.id));
    return b.filter((x) => ids.has(x.id)).length;
  };
  const deuxCotes = (ici.dossiers.length > 0 || ici.conversations.length > 0) && (la.dossiers.length > 0 || la.conversations.length > 0);
  const origineCommune = !deuxCotes || communs(ici.dossiers, la.dossiers) + communs(ici.conversations, la.conversations) > 0;

  const identique = lignes.every((l) => !l.apparaitraient && !l.disparaitraient && !l.changeraient);
  return { lignes, derniereIci, derniereSauvegarde, exporteLe, apresSauvegarde, origineCommune, identique };
}
