// Applications Grist (lecture seule) : ce que l'arrière-plan et les pages partagent.
//
// Décidé le 07/12/2026 (1.6) : Argos lit les tables d'un document Grist de l'utilisateur
// (grist.numerique.gouv.fr) avec sa clé d'API, et n'y écrit jamais. Désactivé par défaut ; clé gardée
// sur cet ordinateur (hors sauvegardes).
// Décidé le 11/12/2026 (1.7) : plus d'import en dossiers. Une vue « Applications Grist » montre les
// lignes d'une table (tuiles, liste), avec une copie relue si elle a plus de 30 minutes ; une ligne peut
// être reliée à un dossier d'Argos (`Dossier.source`). Générique : chaque application est décrite par
// un réglage (`AppGrist`) ; LaboMath est un modèle qui le pré-remplit.

export const ADRESSE_GRIST = "https://grist.numerique.gouv.fr";
/** Permission facultative, demandée à l'activation, rendue à la désactivation. */
export const ORIGINE_GRIST = "https://grist.numerique.gouv.fr/*";

/** Copie relue à l'ouverture de la vue au-delà de ce délai. */
export const FRAICHEUR_GRIST_MS = 30 * 60 * 1000;

/** « thunderbird » : un onglet de Thunderbird (par défaut) ; « navigateur » : le navigateur par défaut. */
export type OuvertureGrist = "thunderbird" | "navigateur";

/** Options → Applications Grist ; la clé n'est jamais renvoyée entière aux pages. */
export interface EtatGrist {
  actif: boolean;
  permission: boolean;
  /** Fin de la clé (« …a1b2 »), ou absente. */
  cle?: string;
  /** Où s'ouvrent les adresses de Grist (champ, lien, bouton). */
  ouvrirDans: OuvertureGrist;
  apps: AppGrist[];
}

/** Une colonne d'une table Grist (d'après l'API `/columns`). */
export interface ColonneGrist {
  id: string;
  libelle: string;
  /** Type Grist : Text, Choice, ChoiceList, Date, DateTime:…, Bool, Int, Numeric, Ref:T, RefList:T, Attachments, Any. */
  type: string;
  /** Table visée par une référence (Ref ou RefList). */
  ref?: string;
  /** Numéro interne de la colonne (`colRef`) et de la colonne affichée d'une référence (`visibleCol`). */
  colRef?: number;
  visible?: number;
  /** Choix proposés (Choice, ChoiceList), dans l'ordre de Grist. */
  choix?: string[];
}

export interface TableGrist {
  id: string;
  colonnes: ColonneGrist[];
}

/** Une application Grist suivie par Argos (réglage de cet ordinateur). Les colonnes sont désignées par leur id. */
export interface AppGrist {
  id: string;
  nom: string;
  /** Modèle d'origine (« labomath ») : simple mémo, le réglage peut être modifié ensuite. */
  modele?: string;
  /** Adresse du document, telle que collée. */
  adresse: string;
  /** Table principale : une tuile par ligne. */
  table: string;
  titre: string;
  /** Colonnes d'appoint montrées sur la tuile (3 au plus). */
  appoint: string[];
  /** Colonne d'état (pastille, filtre). */
  etat?: string;
  /** Références vers une table de personnes (avec une colonne e-mail) : annuaire, suggestions de classement. */
  personnes: string[];
  /** Référence vers une table d'établissements (colonne UAI) ou texte contenant l'UAI. */
  etablissement?: string;
  /** Colonne d'adresse propre à chaque ligne (sinon : l'adresse du document). */
  lien?: string;
  /** Tables liées montrées dans le détail (elles ont une référence vers la table principale). */
  liees: string[];
  /** Colonnes montrées par table liée ; absentes : les 3 premières. */
  colonnesLiees?: Record<string, string[]>;
  /** « Table.Colonne » jamais gardées ni montrées. */
  jamais: string[];
  /** Titre = « Nom (Commune) » de l'établissement (annuaire d'Argos), à défaut la colonne titre. */
  titreEtablissement?: boolean;
  /** Domaine proposé pour créer un dossier relié. */
  domaineId?: string;
}

/** Une personne d'une ligne (référence vers une table avec une colonne e-mail, ou adresse écrite). */
export interface PersonneGrist {
  email: string;
  /** Nom affiché (colonne affichée de la référence, sinon l'adresse). */
  nom: string;
  prenom?: string;
  nomFamille?: string;
  /** Libellé de la colonne (« Coordonnateur·trices »). */
  libelle: string;
  /** Rôle proposé pour l'annuaire : libellé de la colonne au singulier. */
  fonction: string;
  /** Établissement de la personne (sa propre référence), sinon celui de la ligne. */
  uai?: string;
}

/** Une colonne d'une ligne : texte lisible, et les établissements ou personnes qu'elle désigne. */
export interface ValeurGrist {
  libelle: string;
  valeur: string;
  etabs?: { uai: string; nom: string }[];
  gens?: PersonneGrist[];
}

/** Une ligne de la table principale, mise en forme (textes lisibles, rien d'autre n'est gardé). */
export interface FicheGrist {
  ligne: number;
  titre: string;
  etat?: string;
  appoint: { libelle: string; valeur: string }[];
  /** Personnes des colonnes « personnes » de l'application (annuaire, interlocuteurs, suggestions). */
  personnes: PersonneGrist[];
  uai?: string;
  /** Département et position de l'établissement de la ligne (annuaire d'Argos). */
  departement?: string;
  position?: { lat: number; lon: number };
  lien?: string;
  /** Toutes les colonnes montrées (hors « jamais »), dans l'ordre de Grist. */
  champs: ValeurGrist[];
  liees: { table: string; colonnes: string[]; lignes: string[][] }[];
}

/** Copie gardée sur cet ordinateur (réglage `gristCopies`, hors sauvegardes). */
export interface CopieGrist {
  luLe?: string;
  erreur?: string;
  fiches: FicheGrist[];
  /** Libellé de la colonne d'état et ses valeurs, dans l'ordre de Grist. */
  etat?: { libelle: string; valeurs: string[] };
  /** Ce qui n'a pas pu être lu (table refusée, colonne e-mail masquée par une règle d'accès…). */
  avertissements?: string[];
}

/** Une ligne Grist qui désigne un établissement (fiche de l'établissement). */
export interface LigneGristEtablissement {
  appId: string;
  appNom: string;
  ligne: number;
  titre: string;
}

/** Dossier d'Argos relié à une ligne. */
export interface LienDossierGrist {
  dossierId: string;
  nom: string;
  domaineId: string;
  aTraiter: number;
}

export interface AppVueGrist {
  app: AppGrist;
  copie: CopieGrist;
  /** Numéro de ligne → dossier relié. */
  liens: Record<number, LienDossierGrist>;
}

export interface VueGrist {
  actif: boolean;
  permission: boolean;
  cle: boolean;
  ouvrirDans: OuvertureGrist;
  apps: AppVueGrist[];
}

/** Bloc « Grist » de la fiche d'un dossier relié. */
export interface GristDuDossier {
  app: AppGrist;
  fiche?: FicheGrist;
  luLe?: string;
  erreur?: string;
}

/** Modèles : réglage pré-rempli (les colonnes absentes du document sont ignorées). */
export const MODELES_GRIST: Record<string, { libelle: string; app: Omit<AppGrist, "id" | "adresse" | "domaineId"> }> = {
  labomath: {
    libelle: "LaboMath",
    app: {
      nom: "LaboMath",
      modele: "labomath",
      table: "Laboratoires",
      titre: "Libelle",
      appoint: ["Ville", "Thematique", "Date_creation"],
      etat: "Etat",
      personnes: ["Coordonnateurs"],
      etablissement: "Etablissement",
      liees: ["Rapports"],
      colonnesLiees: { Rapports: ["Annee", "Statut", "Date_depot"] },
      // Rémunération et commentaire : chiffrés dans LaboMath ; position : inutile ici.
      jamais: ["Rapports.Remuneration", "Rapports.Commentaire", "Laboratoires.Lat", "Laboratoires.Lon"],
      titreEtablissement: true,
    },
  },
};

/** Adresse sur grist.numerique.gouv.fr ? */
export function estAdresseGrist(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === new URL(ADRESSE_GRIST).hostname;
  } catch {
    return false;
  }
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
