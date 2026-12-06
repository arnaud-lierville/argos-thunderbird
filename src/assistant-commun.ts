// Assistant (Albert, l'IA de l'État) : ce que l'arrière-plan et les pages partagent.
//
// Exception à « rien ne part » décidée le 06/12/2026 : désactivé par défaut ; quand l'utilisateur le
// demande, et seulement alors, Argos envoie à Albert le texte qu'il a vu avant l'envoi (aperçu).
// Domaines exclus (PPCR par défaut). La clé reste sur cet ordinateur (hors sauvegardes).

import type { RapportIA } from "./types";

/** Page de création des clés d'API (connexion AgentConnect). */
export const PAGE_CLES_ALBERT = "https://albert.playground.etalab.gouv.fr/keys";

/** API d'Albert (compatible OpenAI) : https://albert.api.etalab.gouv.fr/swagger */
export const ADRESSE_ALBERT = "https://albert.api.etalab.gouv.fr";
/** Permission facultative, demandée à l'activation, rendue à la désactivation. */
export const ORIGINE_ALBERT = "https://albert.api.etalab.gouv.fr/*";

export interface ModeleAssistant {
  id: string;
  /** Contexte maximal (jetons), si Albert le donne. */
  contexte?: number;
}

/** Une ligne du journal « Ce qui est parti » (jamais le texte lui-même). */
export interface EnvoiAssistant {
  le: string;
  objet: string;
  caracteres: number;
  modele: string;
  ok: boolean;
  erreur?: string;
}

/** Options → Assistant ; la clé n'est jamais renvoyée entière aux pages. */
export interface EtatAssistant {
  actif: boolean;
  /** Fin de la clé (« …a1b2 »), ou absente. */
  cle?: string;
  modele: string;
  modeles: ModeleAssistant[];
  /** Domaines exclus (identifiants). */
  exclus: string[];
  permission: boolean;
  journal: EnvoiAssistant[];
}

/** Ce qui sera envoyé, montré avant l'envoi ; `jeton` sert à envoyer exactement ce texte. */
export interface EnvoiPrepare {
  jeton: string;
  objet: string;
  /** Consigne + données, tels qu'ils partiront. */
  texte: string;
  caracteres: number;
  mails: number;
  /** Texte des mails coupé pour tenir dans la limite. */
  tronque: boolean;
}

export interface ReponseAssistant {
  texte: string;
  modele: string;
  /** Rapport enregistré dans le dossier (rapport d'activité). */
  rapport?: RapportIA;
}
