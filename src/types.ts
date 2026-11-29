// Modèle de données d'Argos (voir la spec, section « Modèle de données »).

export type EtatDossier = "actif" | "veille" | "clos";
export type EtatRattachement = "a_traiter" | "en_attente" | "pour_info" | "fait";

export const ETATS_RATTACHEMENT: { id: EtatRattachement; label: string }[] = [
  { id: "a_traiter", label: "À traiter" },
  { id: "en_attente", label: "En attente" },
  { id: "pour_info", label: "Pour info" },
  { id: "fait", label: "Fait" },
];

/** Définition d'un champ propre à un domaine (affiché en tête de la fiche dossier). */
export interface ChampPropre {
  id: string;
  label: string;
  type: "texte" | "date" | "choix";
  options?: string[];
}

export interface Domaine {
  id: string;
  nom: string;
  couleur: string;
  champs: ChampPropre[];
  ordre: number;
}

export interface Dossier {
  id: string;
  domaineId: string;
  nom: string;
  etat: EtatDossier;
  valeurs: Record<string, string>;
  notes: string;
  creeLe: string;
  modifieLe: string;
}

/** Une conversation = un fil de mails, repéré par ses Message-ID. */
export interface Conversation {
  id: string;
  messageIdRacine: string;
  messageIds: string[];
  sujet: string;
  participants: string[];
  dernierMail: string;
}

/** Lien entre une conversation et un dossier (ou un domaine seul). */
export interface Rattachement {
  id: string;
  conversationId: string;
  dossierId?: string;
  domaineId: string;
  etat: EtatRattachement;
  etatDepuis: string;
}

/** Délai, en jours, au-delà duquel une conversation « En attente » remonte dans Aujourd'hui. */
export const DELAI_RELANCE_JOURS_DEFAUT = 7;
