// Dossiers de Thunderbird → dossiers d'Argos (1.6) : calculs purs, sans accès à Thunderbird ni au
// stockage. Le rangement fait dans Thunderbird (à la main ou par des filtres) est jugé fiable :
// chaque dossier Thunderbird choisi est associé à un dossier d'Argos (existant, nouveau, ou le
// Général d'un domaine), ses fils y sont rattachés, puis l'association reste (suivi continu).

import type { EtatRattachement } from "./types";

/** Un dossier de Thunderbird, repéré d'un ordinateur à l'autre par la clé du compte et son chemin. */
export interface DossierTb {
  /** `compte|chemin` : jamais l'id Thunderbird, propre à la session. */
  cle: string;
  /** Clé du compte (adresse de sa première identité ; « local » pour les dossiers locaux). */
  compte: string;
  chemin: string;
  nom: string;
  /** Noms des dossiers parents, du plus haut au plus proche (sans la racine du compte). */
  ancetres: string[];
}

/** Ce que deviennent les fils d'un dossier Thunderbird. */
export type CibleTb =
  | { type: "dossier"; dossierId: string }
  | { type: "general"; domaineId: string }
  | { type: "nouveau"; domaineId: string; nom: string; uai?: string }
  | { type: "ignorer" };

export interface PropositionTb {
  cible: CibleTb;
  /** sûre : cochée d'office ; probable : cochée, à vérifier ; aucune : rien trouvé, décochée. */
  force: "sure" | "probable" | "aucune";
  raison: string;
}

/** Association gardée (réglage `correspondancesTb`) : suivi continu du dossier Thunderbird. */
export interface CorrespondanceTb {
  id: string;
  compte: string;
  chemin: string;
  /** Dernier nom connu (affichage, et pour retrouver un dossier renommé Thunderbird fermé). */
  nom: string;
  dossierId: string;
  creeLe: string;
  /** Dernier passage du rattrapage (mails rangés pendant que Thunderbird était fermé). */
  vuLe?: string;
  /** Dossier Thunderbird introuvable (supprimé, ou renommé Thunderbird fermé) : en pause. */
  introuvable?: boolean;
  /** Mise en pause à la main (Options). */
  pause?: boolean;
}

export const cleDossierTb = (compte: string, chemin: string) => `${compte}|${chemin}`;

/** Période relue par défaut à l'import, en mois. */
export const MOIS_IMPORT_DEFAUT = 12;

/** Au-delà, un fil importé est « Fait » : le rangement dit où il va, pas ce qui reste à faire. */
export const JOURS_FAIT_IMPORT = 30;

/**
 * État d'un fil rattaché depuis un dossier Thunderbird : « Fait » si son dernier mail a plus de
 * 30 jours ; sinon « En attente » si j'ai écrit le dernier ; « Pour info » si tous ses mails sont
 * lus (lu et rangé : déjà vu, décidé le 12/12/2026) ; sinon « À traiter ».
 */
export function etatImport(dernierMail: string, dernierDeMoi: boolean, toutLu = false, maintenant = Date.now()): EtatRattachement {
  if (maintenant - new Date(dernierMail).getTime() > JOURS_FAIT_IMPORT * 24 * 60 * 60 * 1000) return "fait";
  if (dernierDeMoi) return "en_attente";
  return toutLu ? "pour_info" : "a_traiter";
}

/** Nom comparable : sans accents, minuscules, sans ponctuation ni mots vides (« collège », « de »…). */
export function cleDeNom(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(college|clg|lycee|lgt|lp|lpo|le|la|les|de|du|des|d|l|general|et|technologique|professionnel|polyvalent)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** `a` contient `b` comme suite de mots entiers. */
function contientMots(a: string, b: string): boolean {
  return !!b && ` ${a} `.includes(` ${b} `);
}

export interface ContexteProposition {
  domaines: { id: string; nom: string; dossierGeneralId?: string }[];
  /** Dossiers proposables (ni Général ni archivés) ; `uai` : valeur de leur champ Établissement. */
  dossiers: { id: string; nom: string; domaineId: string; uai: string[] }[];
  etablissements: { uai: string; nom: string; commune: string }[];
  /** Association déjà gardée pour ce dossier Thunderbird. */
  correspondance?: string;
  /** Meilleure suggestion d'après les correspondants des mails du dossier (comme « À classer »). */
  suggestion?: { dossierId: string; force: "sure" | "probable"; raison: string };
}

/** Établissement désigné sans ambiguïté par un nom de dossier (UAI tapé, nom, nom + commune). */
export function etablissementDuNom<E extends { uai: string; nom: string; commune: string }>(nom: string, etabs: E[]): E | undefined {
  const uai = nom.toUpperCase().match(/\b\d{7}[A-Z]\b/)?.[0];
  if (uai) return etabs.find((e) => e.uai === uai);
  const cible = cleDeNom(nom);
  if (cible.length < 3) return undefined;
  const trouves = etabs.filter((e) => {
    const n = cleDeNom(e.nom);
    return cible === n || cible === cleDeNom(`${e.nom} ${e.commune}`) || cible === cleDeNom(`${e.commune} ${e.nom}`);
  });
  return trouves.length === 1 ? trouves[0] : undefined;
}

/** Domaine désigné par le dossier lui-même (« RPDM2 ») ou, sinon, par son parent le plus proche. */
export function domaineDuDossierTb(f: Pick<DossierTb, "nom" | "ancetres">, domaines: ContexteProposition["domaines"]): { domaineId: string; lui: boolean } | undefined {
  const parNom = (nom: string) => {
    const n = cleDeNom(nom);
    return domaines.find((d) => cleDeNom(d.nom) === n) ?? domaines.find((d) => cleDeNom(d.nom).length >= 4 && contientMots(n, cleDeNom(d.nom)));
  };
  const lui = parNom(f.nom);
  if (lui) return { domaineId: lui.id, lui: true };
  for (const a of [...f.ancetres].reverse()) {
    const d = parNom(a);
    if (d) return { domaineId: d.id, lui: false };
  }
  return undefined;
}

/**
 * Où ranger les fils d'un dossier Thunderbird, dans l'ordre : association déjà gardée ; dossier du
 * domaine lui-même (→ Général) ; dossier d'Argos de même nom ; dossier de l'établissement nommé ;
 * suggestion sûre d'après les correspondants ; nom approchant ; suggestion probable ; sinon un
 * nouveau dossier dans le domaine du parent (ou à choisir).
 */
export function proposerCible(f: DossierTb, ctx: ContexteProposition): PropositionTb {
  const dossier = (id: string) => ctx.dossiers.find((d) => d.id === id);
  if (ctx.correspondance) {
    const d = dossier(ctx.correspondance);
    if (d) return { cible: { type: "dossier", dossierId: d.id }, force: "sure", raison: "déjà associé" };
    const g = ctx.domaines.find((x) => x.dossierGeneralId === ctx.correspondance);
    if (g) return { cible: { type: "general", domaineId: g.id }, force: "sure", raison: "déjà associé" };
  }
  const dom = domaineDuDossierTb(f, ctx.domaines);
  const nomDom = dom ? ctx.domaines.find((d) => d.id === dom.domaineId)?.nom : undefined;
  if (dom?.lui) return { cible: { type: "general", domaineId: dom.domaineId }, force: "sure", raison: `porte le nom du domaine ${nomDom}` };
  // Dans le domaine désigné par le parent d'abord, sinon partout.
  const candidats = dom ? ctx.dossiers.filter((d) => d.domaineId === dom.domaineId) : ctx.dossiers;
  const unique = <T>(l: T[]) => (l.length === 1 ? l[0] : undefined);

  const cle = cleDeNom(f.nom);
  const memeNom = unique(candidats.filter((d) => cleDeNom(d.nom) === cle));
  if (cle && memeNom) return { cible: { type: "dossier", dossierId: memeNom.id }, force: "sure", raison: "même nom" };

  const etab = etablissementDuNom(f.nom, ctx.etablissements);
  if (etab) {
    const d = unique(candidats.filter((x) => x.uai.includes(etab.uai)));
    if (d) return { cible: { type: "dossier", dossierId: d.id }, force: "sure", raison: `établissement ${etab.nom}` };
  }

  const sugg = ctx.suggestion && dossier(ctx.suggestion.dossierId);
  const memeDomaine = !!sugg && (!dom || sugg.domaineId === dom.domaineId);
  if (sugg && memeDomaine && ctx.suggestion!.force === "sure") return { cible: { type: "dossier", dossierId: sugg.id }, force: "sure", raison: ctx.suggestion!.raison };

  const approchant = cle.length >= 5 ? unique(candidats.filter((d) => contientMots(cleDeNom(d.nom), cle) || (cleDeNom(d.nom).length >= 5 && contientMots(cle, cleDeNom(d.nom))))) : undefined;
  if (approchant) return { cible: { type: "dossier", dossierId: approchant.id }, force: "probable", raison: "nom proche" };

  if (sugg && memeDomaine) return { cible: { type: "dossier", dossierId: sugg.id }, force: "probable", raison: ctx.suggestion!.raison };

  return {
    cible: { type: "nouveau", domaineId: dom?.domaineId ?? "", nom: f.nom.trim(), ...(etab ? { uai: etab.uai } : {}) },
    force: dom ? "probable" : "aucune",
    raison: dom ? `nouveau dossier dans ${nomDom}` : "domaine à choisir",
  };
}

// ---------------------------------------------------------------------------
// Échanges pages ↔ arrière-plan
// ---------------------------------------------------------------------------

/** Un dossier de l'arborescence, à plat (profondeur pour l'indentation). */
export interface NoeudTb {
  cle: string;
  nom: string;
  chemin: string;
  profondeur: number;
  /** Faux pour la boîte de réception elle-même (« À classer » s'en charge) : seuls ses sous-dossiers se choisissent. */
  choisissable: boolean;
  /** Dossier d'Argos déjà associé. */
  associeA?: string;
}

export interface CompteTb {
  cle: string;
  nom: string;
  noeuds: NoeudTb[];
}

export interface LigneAnalyseTb {
  dossier: DossierTb;
  mails: number;
  fils: number;
  /** Fils dont au moins un mail est déjà dans une conversation suivie. */
  dejaSuivis: number;
  /** Fils qui seront « Fait » (dernier mail de plus de 30 jours). */
  anciens: number;
  dernier?: string;
  proposition: PropositionTb;
  erreur?: string;
}

export interface AnalyseTb {
  depuis: string;
  lignes: LigneAnalyseTb[];
}

/** Lignes cochées : ce que devient chaque dossier Thunderbird (jamais « ignorer »). */
export interface ChoixTb {
  cle: string;
  cible: Exclude<CibleTb, { type: "ignorer" }>;
}

export interface BilanImportTb {
  dossiersCrees: number;
  conversations: number;
  /** Parmi elles, rattachées à « Fait » (anciennes). */
  faites: number;
  erreurs: number;
  correspondances: number;
  annulation?: string;
}

export interface CorrespondanceAffichee extends CorrespondanceTb {
  /** Nom du dossier d'Argos (le domaine, pour un Général), vide s'il n'existe plus. */
  dossierNom: string;
  domaineNom: string;
  /** Pourquoi rien n'est suivi en ce moment (pause, dossier supprimé ou archivé, introuvable). */
  arret?: string;
}

/** Progression d'une analyse ou d'un import (avis à l'onglet). */
export interface ProgressionTb {
  etape: "analyse" | "import";
  fait: number;
  total: number;
}
