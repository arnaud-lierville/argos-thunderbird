// Applications Grist (import en lecture seule) : ce que l'arrière-plan et les pages partagent.
//
// Décidé le 07/12/2026 (1.6) : Argos lit, à la demande, les tables d'un document Grist de
// l'utilisateur (grist.numerique.gouv.fr) avec sa clé d'API, et n'y écrit jamais. Désactivé par
// défaut ; clé gardée sur cet ordinateur (hors sauvegardes). Première application : LaboMath.

export const ADRESSE_GRIST = "https://grist.numerique.gouv.fr";
/** Permission facultative, demandée à l'activation, rendue à la désactivation. */
export const ORIGINE_GRIST = "https://grist.numerique.gouv.fr/*";

/** Options → Applications Grist ; la clé n'est jamais renvoyée entière aux pages. */
export interface EtatGrist {
  actif: boolean;
  permission: boolean;
  /** Fin de la clé (« …a1b2 »), ou absente. */
  cle?: string;
  /** Adresse du document LaboMath, telle que collée. */
  adresse: string;
  /** Domaine qui reçoit les laboratoires. */
  domaineId: string;
  /** Dernier import (ISO). */
  importeLe?: string;
  /** Où s'ouvrent les adresses de Grist (champ, lien, bouton de la fiche). */
  ouvrirDans: OuvertureGrist;
}

/** « thunderbird » : un onglet de Thunderbird (par défaut) ; « navigateur » : le navigateur par défaut. */
export type OuvertureGrist = "thunderbird" | "navigateur";

/** Adresse sur grist.numerique.gouv.fr ? */
export function estAdresseGrist(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === new URL(ADRESSE_GRIST).hostname;
  } catch {
    return false;
  }
}

/** Un changement montré dans l'aperçu : champ, ancienne et nouvelle valeur (texte lisible). */
export interface ChangementImport {
  champ: string;
  avant: string;
  apres: string;
}

/** Une ligne de l'aperçu (laboratoire ou personne). */
export interface LigneImport {
  /** Clé stable : « labo:<ligne Grist> », « personne:<adresse> ». */
  cle: string;
  action: "creer" | "maj" | "inchange";
  libelle: string;
  /** Précision (établissement, fonction…). */
  detail?: string;
  changements: ChangementImport[];
  /** Laboratoire existant dont l'état Grist diffère : proposé, pas coché par défaut. */
  etat?: { avant: string; apres: string };
}

export interface ApercuGrist {
  domaine: { id: string; nom: string };
  /** Champs ajoutés au domaine à l'import (libellés). */
  champsAjoutes: string[];
  labos: LigneImport[];
  personnes: LigneImport[];
  /** Tables illisibles (droits) : l'import se fait sans elles. */
  avertissements: string[];
}

/** Ce que l'utilisateur a coché dans l'aperçu (clés des lignes). */
export interface ChoixImport {
  labos: string[];
  personnes: string[];
  /** Laboratoires existants dont l'état Grist est appliqué. */
  etats: string[];
}

export interface BilanImportGrist {
  crees: number;
  misAJour: number;
  personnesAjoutees: number;
  personnesCompletees: number;
  champsAjoutes: string[];
}

/** Identifiant du document Grist tiré de l'adresse collée (ou l'identifiant lui-même). */
export function idDocumentGrist(adresse: string): string | null {
  const a = adresse.trim();
  if (/^[A-Za-z0-9]{8,}$/.test(a)) return a;
  let u: URL;
  try {
    u = new URL(a);
  } catch {
    return null;
  }
  if (!u.hostname.endsWith("grist.numerique.gouv.fr")) return null;
  // /o/<organisation>/<document>/<nom>… ; /doc/<document> ; /<document>/<nom>…
  const m = u.pathname.match(/^\/o\/[^/]+\/([A-Za-z0-9]{8,})/) ?? u.pathname.match(/^\/doc\/([A-Za-z0-9]{8,})/) ?? u.pathname.match(/^\/([A-Za-z0-9]{8,})(?:\/|$)/);
  return m ? m[1] : null;
}
