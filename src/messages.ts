// Protocole de messages entre les pages et le script d'arrière-plan.
// Le script d'arrière-plan est le seul à accéder au stockage.

import type { ChampPropre, Conversation, Domaine, Dossier, EtatRattachement, Rattachement } from "./types";

/**
 * Domaine tel que saisi dans le formulaire. Un champ sans id est nouveau ; un champ existant
 * garde son id (renommer son libellé ne perd pas les valeurs déjà saisies).
 */
export interface DomaineSaisi {
  nom: string;
  couleur: string;
  champs: (Omit<ChampPropre, "id"> & { id?: string })[];
}

/** Ce qu'on peut modifier sur un dossier depuis sa fiche. `valeurs` est fusionné champ par champ. */
export type ModifsDossier = Partial<Pick<Dossier, "nom" | "etat" | "notes" | "valeurs">>;

export type Requete =
  | { type: "listerDomainesEtDossiers" }
  | { type: "rattachementDuMailAffiche" }
  | { type: "rattachementDuMail"; messageId: number }
  | { type: "rattacher"; messageId: number; dossierId: string; etat: EtatRattachement }
  | { type: "rattacherPlusieurs"; messageIds: number[]; dossierId: string; etat: EtatRattachement }
  | { type: "prendreSelection" }
  | { type: "creerDomaine"; domaine: DomaineSaisi }
  | { type: "modifierDomaine"; domaineId: string; domaine: DomaineSaisi }
  | { type: "decrireDomaine"; domaineId: string; description: string }
  | { type: "supprimerDossier"; dossierId: string }
  | { type: "supprimerDomaine"; domaineId: string }
  | { type: "exporter" }
  | { type: "lireReglages" }
  | { type: "modifierReglages"; reglages: Partial<Reglages> }
  | { type: "importer"; contenu: unknown }
  | { type: "creerDossier"; domaineId: string; nom: string; valeurs?: Record<string, string> }
  | { type: "modifierDossier"; dossierId: string; modifs: ModifsDossier }
  | { type: "changerEtat"; rattachementId: string; etat: EtatRattachement }
  | { type: "ouvrirMesDossiers" }
  | { type: "ouvrirFiche"; dossierId: string }
  | { type: "prendreFicheDemandee" }
  | { type: "ouvrirPopupRattachement" }
  | { type: "resumeDomaine"; domaineId: string }
  | { type: "deplacer"; rattachementId: string; dossierId: string }
  | { type: "detacher"; rattachementId: string }
  | { type: "filDeConversation"; conversationId: string }
  | { type: "ouvrirMail"; headerMessageId: string }
  | { type: "vueAujourdhui" }
  | { type: "conversationsDuDossier"; dossierId: string }
  | { type: "ouvrirConversation"; conversationId: string };

export interface DomainesEtDossiers {
  domaines: Domaine[];
  dossiers: Dossier[];
}

export interface InfoRattachement {
  rattachements: (Rattachement & { domaine?: Domaine; dossier?: Dossier })[];
}

/** Un rattachement avec tout ce qu'il faut pour l'afficher (vue Aujourd'hui, fiche). */
export type LigneConversation = Rattachement & {
  conversation: Conversation;
  domaine?: Domaine;
  dossier?: Dossier;
};

/** Un mail du fil d'une conversation, tel que trouvé dans Thunderbird. */
export interface MailDuFil {
  headerMessageId: string;
  auteur: string;
  date: string;
  sujet: string;
  /** Envoyé depuis une des identités de l'utilisateur. */
  deMoi: boolean;
  /** Début du texte propre au mail (sans les citations), ou "" si illisible. */
  apercu: string;
}

/** Réglages modifiables dans la page Options. */
export interface Reglages {
  delaiRelanceJours: number;
}

/** Fichier de sauvegarde Argos (export / import JSON). */
export interface Sauvegarde {
  format: "argos";
  version: 1;
  exporteLe: string;
  donnees: {
    domaines: unknown[];
    dossiers: unknown[];
    conversations: unknown[];
    rattachements: unknown[];
    reglages: unknown[];
  };
}

export interface BilanImport {
  domaines: number;
  dossiers: number;
  conversations: number;
  rattachements: number;
}

/** Bilan d'une suppression (pour le message de confirmation). */
export interface BilanSuppression {
  dossiers: number;
  rattachements: number;
  /** Conversations qui ne sont plus dans aucun dossier, donc plus suivies. */
  conversationsOubliees: number;
}

/** Une ligne de la vue d'ensemble d'un domaine. */
export interface ResumeDossier {
  dossier: Dossier;
  aTraiter: number;
  enAttente: number;
  total: number;
}

export interface FilConversation {
  mails: MailDuFil[];
  /** Message-ID connus mais introuvables (mail supprimé, ou cité sans jamais avoir été reçu). */
  introuvables: number;
}

export interface VueAujourdhui {
  aTraiter: LigneConversation[];
  /** « En attente » sans réponse depuis plus de `delaiJours`. */
  relances: LigneConversation[];
  delaiJours: number;
}

/**
 * Messages envoyés par l'arrière-plan ou la popup aux pages, sans réponse attendue :
 * - à l'onglet « Mes dossiers » : une fiche a été demandée (bandeau) ;
 * - au bandeau d'un mail (via tabs.sendMessage) : ses rattachements ont changé.
 */
export type Avis = { type: "avis:ficheDemandee" } | { type: "avis:rafraichirBandeau" };

/** Envoie une requête au script d'arrière-plan. */
export function envoyer<T = unknown>(req: Requete): Promise<T> {
  return messenger.runtime.sendMessage(req);
}
