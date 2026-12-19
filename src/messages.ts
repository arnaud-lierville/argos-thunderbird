// Protocole de messages entre les pages et le script d'arrière-plan.
// Le script d'arrière-plan est le seul à accéder au stockage.

import type { EvenementAgenda } from "./agenda-commun";
import type { BilanRegle, PropositionDeRegle, StatSuggestion } from "./apprentissage";
import type { EtatModeBase } from "./mode-base";
import type { LieuxDeplacement } from "./deplacements";
import type {
  Apparence,
  ModeOptions,
  EtatDossier,
  Regle,
  ChampPropre,
  Contact,
  Etablissement,
  Conversation,
  Domaine,
  Dossier,
  EtatRattachement,
  Rattachement,
  Role,
  RegleIntegree,
  Tache,
  Deplacement,
  EtapeFrais,
  EtapeOM,
  Profil,
} from "./types";

/**
 * Domaine tel que saisi dans le formulaire. Un champ sans id est nouveau ; un champ existant
 * garde son id (renommer son libellé ne perd pas les valeurs déjà saisies).
 */
export interface DomaineSaisi {
  nom: string;
  couleur: string;
  /** Description du domaine (affichée sur sa page). */
  description?: string;
  /** Compte habituel (id de compte) ; "" pour aucun. */
  compteHabituel?: string;
  /** Icône (clé de `ICONES_DOMAINES`) ; "" pour aucune. */
  icone?: string;
  /** Les dossiers du domaine comportent des déplacements. */
  deplacements?: boolean;
  champs: (Omit<ChampPropre, "id"> & { id?: string })[];
}

/** Déplacement tel que saisi : sans dates de création ni de modification (posées par l'arrière-plan). */
export type DeplacementSaisi = Omit<Deplacement, "id" | "creeLe" | "modifieLe"> & { id?: string };

/** Ce qu'on peut modifier sur un dossier depuis sa fiche. `valeurs` est fusionné champ par champ. */
export type ModifsDossier = Partial<Pick<Dossier, "nom" | "etat" | "notes" | "valeurs" | "champsMasques">>;

export type Requete =
  | { type: "infosMiseAJour" }
  | { type: "verifierMiseAJour" }
  | { type: "installerMiseAJour" }
  | { type: "lireInstantane"; id: string }
  | { type: "restaurerInstantane"; id: string }
  | { type: "listerDomainesEtDossiers" }
  | { type: "rattachementDuMailAffiche" }
  | { type: "rattachementDuMail"; messageId: number }
  /** `proposees` : suggestions affichées (« source>dossierId »), pour le journal des classements. */
  | { type: "rattacher"; messageId: number; dossierId: string; etat: EtatRattachement; proposees?: string[] }
  | { type: "rattacherPlusieurs"; messageIds: number[]; dossierId: string; etat: EtatRattachement }
  | { type: "prendreSelection" }
  | { type: "creerDomaine"; domaine: DomaineSaisi }
  /** Vérifie un domaine saisi sans rien enregistrer (accueil : domaine ajouté à la liste, créé plus tard). */
  | { type: "verifierDomaine"; domaine: DomaineSaisi }
  | { type: "modifierDomaine"; domaineId: string; domaine: DomaineSaisi }
  | { type: "decrireDomaine"; domaineId: string; description: string }
  | { type: "supprimerDossier"; dossierId: string }
  | { type: "supprimerDomaine"; domaineId: string }
  | { type: "exporter" }
  | { type: "lireReglages" }
  | { type: "protagonistesDuDossier"; dossierId: string }
  | { type: "annuaire" }
  | { type: "listerContacts" }
  | { type: "ficheContact"; email: string }
  | { type: "modifierContact"; email: string; modifs: ModifsContact }
  | { type: "retirerDuDossier"; dossierId: string; email: string }
  | { type: "retablirAdresses"; dossierId: string }
  | { type: "recalculerProtagonistes" }
  | { type: "ouvrirContact"; email: string }
  | { type: "listerEtablissements" }
  | { type: "mettreAJourEtablissements" }
  | { type: "ficheEtablissement"; uai: string }
  | { type: "ouvrirEtablissement"; uai: string }
  | { type: "ouvrirDansNavigateur"; url: string }
  | { type: "modifierReglages"; reglages: Partial<Reglages> }
  | { type: "importer"; contenu: unknown }
  /** Fenêtre « Classer… » / « Attribuer… » : suggestions pour une conversation suivie, dossiers récents. */
  | { type: "aideClasser"; conversationId?: string }
  /** Aperçu d'un import : différences entre les données actuelles et la sauvegarde (rien n'est écrit). */
  | { type: "comparerSauvegarde"; contenu: unknown }
  | { type: "creerDossier"; domaineId: string; nom: string; valeurs?: Record<string, string>; champsMasques?: string[] }
  | { type: "modifierDossier"; dossierId: string; modifs: ModifsDossier }
  | { type: "changerEtat"; rattachementId: string; etat: EtatRattachement }
  | { type: "ouvrirMesDossiers" }
  /** Ouvre l'onglet « Mes dossiers » sur la vue Options (entrée du gestionnaire des modules). */
  | { type: "ouvrirOptions" }
  /** « Actualiser » : oublie ce qui a été lu des mails pendant la session (en-têtes, pièces jointes, liens). */
  | { type: "viderCaches" }
  /** Comptes de Thunderbird, avec leurs réglages Argos (suivi, nom court, couleur). */
  | { type: "listerComptes" }
  | { type: "modifierCompte"; compteId: string; modifs: Partial<Pick<CompteArgos, "suivi" | "nom" | "couleur">> }
  /** « Plus tard » sur le rappel de sauvegarde (vue Aujourd'hui). */
  | { type: "reporterRappelSauvegarde" }
  | { type: "ouvrirFiche"; dossierId: string }
  | { type: "prendreFicheDemandee" }
  /** Ouvre la popup de rattachement ; `dossierId` : choix présélectionné (suggestion du bandeau). */
  | { type: "ouvrirPopupRattachement"; dossierId?: string }
  /** Popup : suggestions pour le mail affiché, dossiers récents, choix présélectionné par le bandeau. */
  | { type: "aideAuRattachement"; messageId?: number }
  /** Dossiers d'un domaine (sans domaineId : de tous les domaines), Général exclu, avec leurs compteurs. */
  | { type: "resumeDomaine"; domaineId?: string }
  | { type: "deplacer"; rattachementId: string; dossierId: string }
  | { type: "detacher"; rattachementId: string }
  /** « Détacher ce mail… » : le mail et les réponses qu'il a reçues dans le fil (rien n'est changé). */
  | { type: "preparerDetachement"; headerMessageId: string }
  /** Agendas Google en lecture seule (Options → Agendas). L'adresse ne revient jamais entière vers les pages. */
  | { type: "listerAgendas" }
  | { type: "ajouterAgenda"; nom: string; url: string; couleur: string }
  | { type: "modifierAgenda"; id: string; nom?: string; couleur?: string; masque?: boolean }
  | { type: "supprimerAgenda"; id: string }
  /** Événements des agendas visibles, de `depuis` (AAAA-MM-JJ) sur `jours` jours ; `forcer` : relire Google. */
  | { type: "vueAgenda"; depuis: string; jours: number; forcer?: boolean }
  /** Rattacher un rendez-vous (clé d'occurrence) à un dossier, lui seul ou toute sa série. */
  | { type: "rattacherRendezVous"; dossierId: string; cle: string; serie: boolean }
  | { type: "retirerRendezVous"; dossierId: string; uid: string; cle?: string }
  | { type: "rendezVousDuDossier"; dossierId: string }
  /** Encart d'Aujourd'hui : garder ces rendez-vous supprimés de l'agenda dans leur dossier, sans plus les signaler. */
  | { type: "garderRendezVousSupprimes"; rdv: { dossierId: string; uid: string; cle?: string }[] }
  /** Tâches d'un dossier. */
  | { type: "ajouterTache"; dossierId: string; texte: string; echeance?: string; mail?: Tache["mail"]; rendezVous?: Tache["rendezVous"] }
  /** `echeance: ""` retire l'échéance. */
  | { type: "modifierTache"; dossierId: string; tacheId: string; texte?: string; echeance?: string; faite?: boolean }
  | { type: "supprimerTache"; dossierId: string; tacheId: string }
  /** Messageries web (Zulip…) : réglage local, onglet ou bouton de la barre des espaces. */
  | { type: "messageries" }
  | { type: "enregistrerMessageries"; liste: import("./messageries").Messagerie[] }
  | { type: "ouvrirMessagerie"; id: string }
  /** Aujourd'hui : échéance dépassée vue (`vu: false` la fait remonter, pour « Annuler »). */
  /** Marque (ou démarque) faite l'échéance d'un champ pour cette date ; renvoie le dossier. */
  | { type: "echeanceFaite"; dossierId: string; champId: string; date: string; faite: boolean }
  /** Déplacements (Dossier.deplacements) : ceux d'un dossier (créés là ou qui le visitent), ou de tous / d'un domaine. */
  | { type: "deplacementsDuDossier"; dossierId: string }
  | { type: "listerDeplacements"; domaineId?: string }
  /** Crée (sans `id`) ou remplace un déplacement du dossier `dossierId` (celui qui l'a créé). */
  | { type: "enregistrerDeplacement"; dossierId: string; deplacement: DeplacementSaisi }
  | { type: "tracerDeplacement"; dossierId: string; deplacementId: string }
  | { type: "etapesDeplacement"; dossierId: string; deplacementId: string; om?: EtapeOM; frais?: EtapeFrais }
  | { type: "supprimerDeplacement"; dossierId: string; deplacementId: string }
  /** Domicile (sur cet ordinateur seulement) et rectorat : départs des déplacements. `null` retire. */
  | { type: "lieuxDeplacement" }
  | { type: "modifierLieuxDeplacement"; domicile: LieuxDeplacement["domicile"] | null }
  | { type: "sauvegardeAvantMaj" }
  | { type: "reglerSauvegardeAvantMaj"; actif: boolean }
  /** Sauvegarde par mail : export + ordinateur + compte par défaut (destinataire et identité). */
  | { type: "preparerSauvegardeMail" }
  /** Sauvegardes reçues par mail d'un autre ordinateur ; `chercher` : relit les mails (90 jours). */
  | { type: "sauvegardesMail"; chercher?: boolean }
  /** Texte du fichier joint (enveloppe chiffrée). */
  | { type: "lireSauvegardeMail"; headerMessageId: string }
  | { type: "marquerSauvegardeMail"; headerMessageId: string; statut: "restauree" | "ignoree" }
  /** Phrase de passe retenue sur cet ordinateur (null : aucune). `retenirPhrase` null l'oublie. */
  | { type: "phraseSauvegarde" }
  | { type: "retenirPhrase"; phrase: string | null }
  /** Réglages de cet ordinateur (agendas, Albert, résidence…), à chiffrer ; import après déchiffrement. */
  | { type: "reglagesOrdinateur" }
  | { type: "importerReglagesOrdinateur"; reglages: unknown }
  | { type: "etatIgn" }
  | { type: "reglerIgn"; actif: boolean }
  | { type: "itineraireIgn"; points: { lat: number; lon: number }[] }
  | { type: "geocoderIgn"; q: string }
  | { type: "profil" }
  | { type: "modifierProfil"; profil: Profil }
  | { type: "tachesDuDossier"; dossierId: string }
  /** Mode développement, base illisible (src/mode-base.ts) : sans attendre les données. */
  | { type: "etatModeBase" }
  | { type: "effacerBaseIllisible" }
  /** Options → Stockage : ce qu'Argos occupe ; ménage (avec confirmation côté page). */
  | { type: "etatStockage" }
  | { type: "menageStockage"; action: "cacheAgendas" | "anciennesCopies" | "ecartes" }
  /** Vue « Statistiques ». */
  | { type: "statistiques"; periode?: PeriodeStatistiques; domaineId?: string }
  /** Assistant (Albert) : Options → Assistant ; rapport d'un dossier (aperçu, puis envoi de ce texte-là). */
  | { type: "etatAssistant" }
  | { type: "reglerAssistant"; actif?: boolean; cle?: string; modele?: string; exclus?: string[] }
  | { type: "testerAssistant" }
  | { type: "preparerRapport"; dossierId: string; avecMails: boolean; avecNotes: boolean }
  | { type: "supprimerRapport"; dossierId: string; rapportId: string }
  | { type: "envoyerAssistant"; jeton: string }
  | { type: "oublierJournalAssistant" }
  /** Pendant une attente longue (Albert) : garde l'arrière-plan éveillé (Thunderbird le suspend après ~30 s sans événement). */
  | { type: "garderEveille" }
  /** Toutes les tâches des dossiers ouverts (export .ics). */
  | { type: "toutesLesTaches" }
  /** Toast « Annuler » : défait l'action dont la réponse portait ce jeton (une fois, quelques minutes). */
  | { type: "annuler"; jeton: string }
  /** Retire ces mails de leur conversation ; ils n'y reviennent pas. */
  | { type: "detacherMails"; conversationId: string; headerMessageIds: string[] }
  | { type: "filDeConversation"; conversationId: string }
  | { type: "contenuDuMail"; headerMessageId: string }
  | { type: "ouvrirMail"; headerMessageId: string }
  | { type: "vueAujourdhui" }
  /** Règles de classement, avec celles en pause (dossier supprimé ou archivé). */
  | { type: "listerRegles" }
  /** Crée (sans id) ou modifie une règle ; renvoie la liste. */
  | { type: "enregistrerRegle"; regle: Omit<Regle, "id" | "creeLe"> & { id?: string } }
  | { type: "supprimerRegle"; id: string }
  | { type: "deplacerRegle"; id: string; sens: -1 | 1 }
  /** Écarte une suggestion d'« À classer » : pour ce fil, ou pour cette source. */
  /** `refus` : source de la suggestion refusée, pour le journal (même pour « Pas pour ce fil »). */
  | { type: "ecarterSuggestion"; ecartee: Omit<SuggestionEcartee, "le">; refus?: string }
  | { type: "listerSuggestionsEcartees" }
  | { type: "retablirSuggestion"; index: number }
  /**
   * Recherche dans les données d'Argos. `complet` : relit d'abord les mails de tous les dossiers
   * (documents, liens, texte) ; sinon, seulement ce qui a déjà été lu pendant la session.
   */
  | { type: "rechercher"; texte: string; complet: boolean }
  /** Pièces jointes des conversations d'un dossier (relues dans Thunderbird). */
  | { type: "documentsDuDossier"; dossierId: string }
  /** Ouvre une pièce jointe comme Thunderbird le fait (onglet, ou application du système). */
  | { type: "ouvrirDocument"; headerMessageId: string; partName: string }
  /** Liens internet des mails des conversations d'un dossier (texte propre de chaque mail). */
  | { type: "liensDuDossier"; dossierId: string }
  /** Mails récents (réception et envoyés) hors des conversations suivies. */
  | { type: "aClasser" }
  /**
   * Repartir d'une base neuve (Options → Sauvegarde) : copie automatique, puis tout est effacé sauf les
   * établissements et les copies ; `garderReglages` : les préférences de cet ordinateur restent.
   */
  | { type: "repartirDeZero"; garderReglages: boolean }
  /** Dossiers de Thunderbird (1.6) : arborescence, aperçu, import, associations gardées (Options). */
  | { type: "arborescenceTb" }
  /** `depuis` : AAAA-MM-JJ, ou vide pour tous les mails. */
  | { type: "analyserDossiersTb"; cles: string[]; depuis: string }
  | { type: "importerDossiersTb"; choix: import("./dossiers-thunderbird").ChoixTb[]; depuis: string }
  | { type: "listerCorrespondancesTb" }
  | { type: "modifierCorrespondanceTb"; id: string; pause?: boolean; supprimer?: boolean }
  /** Rattache les conversations de ces mails à un dossier (« À classer »). */
  | { type: "classer"; headerMessageIds: string[]; dossierId: string; etat: EtatRattachement; proposees?: string[] }
  /** Plusieurs lots, chacun dans son dossier, un seul « Annuler » (« Tout classer » d'« À classer »). */
  | { type: "classerLots"; lots: LotClassement[] }
  /** Suggestions d'« À classer » par sorte, sur les 90 derniers jours (Options → Règles). */
  | { type: "statsSuggestions" }
  /** Encart d'« À classer » : « Pas maintenant » (30 jours) ou « Jamais » pour une règle proposée. */
  | { type: "repondrePropositionRegle"; cle: string; jamais: boolean }
  /** Encart d'« À classer » : passer une règle « Proposer » en « Classer automatiquement ». */
  | { type: "repondrePromotion"; regleId: string; reponse: "oui" | "plusTard" | "non" }
  /** Encart d'Aujourd'hui fermé : la règle mise en pause n'y est plus signalée. */
  | { type: "vuPauseRegle"; regleId: string }
  /** Popup : « Toujours classer ainsi… » ouvre l'onglet sur une règle pré-remplie d'après ce mail. */
  | { type: "regleDepuisMail"; messageId: number; dossierId: string; etat: EtatRattachement }
  | { type: "prendreRegleDemandee" }
  /** Écarte des mails de « À classer » (ou les y remet, avec `ecarter: false`). */
  | { type: "ecarter"; headerMessageIds: string[]; ecarter: boolean }
  | { type: "conversationsDuDossier"; dossierId: string }
  | { type: "ouvrirConversation"; conversationId: string };

export interface DomainesEtDossiers {
  domaines: Domaine[];
  dossiers: Dossier[];
  /** Conversations à attribuer (dans le Général), par id de domaine. */
  aAttribuer?: Record<string, number>;
}

export interface InfoRattachement {
  rattachements: (Rattachement & { domaine?: Domaine; dossier?: Dossier })[];
  /** Fiche de l'expéditeur dans l'annuaire, si elle est renseignée. */
  expediteur?: Contact;
  /** Établissement de l'expéditeur, si son adresse est celle d'un établissement (ce.UAI@…). */
  etablissementExpediteur?: Etablissement;
  /** Mail dans aucun dossier : dossiers proposés (bandeau). */
  suggestions?: SuggestionAffichee[];
  /** Mail suivi qui n'ouvre pas sa conversation : il peut en être détaché (bandeau). */
  detachable?: { headerMessageId: string };
  /** Le mail affiché (bandeau : « Tâche… »). */
  mail?: { headerMessageId: string; sujet: string };
}

/** Ce que « Détacher ce mail… » retirerait de la conversation (confirmation). */
export interface Detachement {
  conversationId: string;
  sujet: string;
  /** Le mail choisi, puis les réponses qu'il a reçues dans le fil, du plus ancien au plus récent. */
  mails: { headerMessageId: string; auteur: string; date: string; sujet: string; deMoi: boolean }[];
  /** Le détachement emporterait tous les mails du fil : retirer plutôt la conversation (×). */
  toutLeFil: boolean;
}

/** Résultat d'un détachement. */
export interface BilanDetachement {
  mails: number;
  /** Rattachements dont l'état d'avant ces mails a été rendu, et cet état (le premier). */
  etatsRendus: number;
  etatRendu?: EtatRattachement;
  annulation?: string;
}

/** Une suggestion prête à afficher hors d'« À classer » (bandeau, popup). */
export interface SuggestionAffichee extends SuggestionClassement {
  /** Nom du dossier ; pour un dossier Général, celui du domaine (jamais « Général »). */
  nom: string;
  domaine: Domaine;
  /** Dossier Général du domaine : « à attribuer plus tard ». */
  general: boolean;
}

/** Ce que la popup affiche avant toute recherche. */
export interface AideRattachement {
  suggestions: SuggestionAffichee[];
  /** Dossiers ouverts où un rattachement a changé en dernier (ids), 5 au plus. */
  recents: string[];
  /** Dossier choisi dans le bandeau, à présélectionner. */
  preselection?: string;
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
  /** Mail du fil auquel celui-ci répond (headerMessageId), s'il est présent dans le fil. */
  parent?: string;
  /** Compte Thunderbird du mail (id). */
  compte?: string;
}

/** Contenu complet d'un mail, en texte, pour la lecture dans l'onglet Argos. */
export interface ContenuMail {
  de: string;
  a: string[];
  cc: string[];
  date: string;
  /** Texte propre au mail (signature comprise). */
  texte: string;
  /** Messages cités à la suite (réponses précédentes), ou "". */
  cite: string;
  piecesJointes: { nom: string; taille: number }[];
  /** Images présentes dans la version HTML, non affichées en mode texte. */
  images: number;
}

/** Réglages modifiables dans la page Options. */
export interface Reglages {
  delaiRelanceJours: number;
  /** Une date « échéance » remonte dans Aujourd'hui ce nombre de jours avant (et reste autant après). */
  delaiEcheanceJours: number;
  /** Au-delà de ce nombre de destinataires, les destinataires d'un mail ne sont pas collectés. */
  seuilDiffusion: number;
  apparence: Apparence;
  /** « À classer » : mails reçus ou envoyés depuis ce nombre de jours. */
  joursAClasser: number;
  /** « À classer » : rien d'antérieur à cette date (AAAA-MM-JJ, à 0 h), ou "" (pas de limite). */
  debutAClasser: string;
  /** Rappel d'exporter une sauvegarde après ce nombre de jours sans export (0 : jamais). */
  rappelSauvegardeJours: number;
  /** Date du dernier export (ISO), ou "" s'il n'y en a jamais eu. Lecture seule. */
  derniereSauvegarde: string;
  /** Règles intégrées actives (toutes par défaut). Modifiable en partie : fusionné clé par clé. */
  reglesIntegrees: Record<RegleIntegree, boolean>;
  /** Niveau de détail d'Options : simple pour une installation neuve, expert sinon (réglage absent). */
  modeOptions: ModeOptions;
}

export type ModifsContact = Partial<Pick<Contact, "nom" | "prenom" | "telephone" | "roles" | "ignore">>;

/** Un protagoniste d'un dossier : la fiche de la personne et son activité dans le dossier. */
export interface Protagoniste {
  contact: Contact;
  mails: number;
  dernier: string;
}

export interface ProtagonistesDuDossier {
  protagonistes: Protagoniste[];
  /** Adresses d'établissement (ce.UAI@…) : montrées à part, pas comme des personnes. */
  etablissements: (Protagoniste & { uai: string })[];
  /** Nombre d'adresses retirées à la main de ce dossier. */
  retirees: number;
}

/** Une ligne de l'annuaire : la personne, ses dossiers, son activité. */
export interface LigneAnnuaire extends Protagoniste {
  /** Dossiers où la personne apparaît (hors dossiers Général). */
  dossiers: { id: string; nom: string; domaineId: string }[];
  /** Domaines où la personne apparaît, conversations à attribuer comprises. */
  domaineIds: string[];
}

export interface FicheContact extends LigneAnnuaire {
  /** Fonctions et lieux déjà saisis dans l'annuaire, pour les suggestions. */
  suggestions: { fonctions: string[]; lieux: string[] };
}

export type { Role };

export interface ListeEtablissements {
  etablissements: Etablissement[];
  /** Date du dernier téléchargement, ou null si jamais téléchargés. */
  majLe: string | null;
}

export interface FicheEtablissement {
  etablissement: Etablissement;
  /** Personnes dont un rôle est dans cet établissement, ou dont l'adresse est celle de l'établissement. */
  contacts: Contact[];
  /** Dossiers dont un champ « Établissement » désigne cet établissement. */
  dossiers: { id: string; nom: string; domaineId: string }[];
}

/** Résultat d'une modification de domaine (avec la conversion texte → établissement, s'il y en a eu une). */
export interface DomaineModifie {
  domaine: Domaine;
  conversion?: { champ: string; reconnus: number; aRevoir: number };
}

/** Fichier de sauvegarde Argos (export / import JSON). */
export interface Sauvegarde {
  format: "argos";
  /** Format des données (voir migrations.ts) ; une sauvegarde ancienne est migrée à l'import. */
  version: number;
  exporteLe: string;
  donnees: {
    domaines: unknown[];
    dossiers: unknown[];
    conversations: unknown[];
    rattachements: unknown[];
    reglages: unknown[];
    /** Absent des sauvegardes antérieures à l'annuaire. */
    contacts?: unknown[];
  };
}

/** Sauvegarde reçue par mail (en-tête X-Argos-Sync), d'un autre ordinateur. */
export interface InfoSauvegardeMail {
  headerMessageId: string;
  exporteLe: string;
  schema: number;
  machine: { id: string; nom: string };
  /** Date du mail. */
  recueLe: string;
  /** Restaurée ici, ou « Ignorer » (l'encart d'Aujourd'hui ne la montre plus). */
  statut?: "restauree" | "ignoree";
}

/** Fichier « réglages de cet ordinateur » (avant chiffrement). */
export interface ReglagesOrdinateur {
  format: "argos-reglages-ordinateur";
  version: 1;
  exporteLe: string;
  reglages: { cle: string; valeur: unknown }[];
  machine: { id: string; nom: string };
}

export interface BilanReglagesOrdinateur {
  /** Clés écrites. */
  remplaces: string[];
  /** Autorisations facultatives à redemander (au clic) pour que ces réglages servent. */
  aAutoriser: ("agendas" | "albert" | "ign" | "telechargements")[];
}

export interface PreparationSauvegardeMail {
  sauvegarde: Sauvegarde;
  machine: { id: string; nom: string };
  /** Compte par défaut de Thunderbird : null s'il n'y en a pas (ou sans adresse). */
  destinataire: { identityId: string; email: string } | null;
}

export interface EtatSauvegardesMail {
  machine: { id: string; nom: string };
  /** Des autres ordinateurs, la plus récente d'abord. */
  recues: InfoSauvegardeMail[];
}

/** Une copie automatique des données (sans les données elles-mêmes). */
export interface ResumeInstantane {
  id: string;
  le: string;
  raison: string;
  versionArgos: string;
}

/** Ce que la page Options montre des mises à jour. */
export interface InfosMiseAJour {
  version: string;
  /** Dernière mise à jour installée. */
  derniere: { de: string; vers: string; le: string } | null;
  /** Version téléchargée par Thunderbird, qui s'installera au prochain démarrage. */
  enAttente: string | null;
  instantanes: ResumeInstantane[];
}

/** Résultat de « Vérifier maintenant ». */
export interface VerificationMiseAJour {
  installee: string;
  /** Plus récente version publiée compatible, ou null si Argos est à jour. */
  disponible: string | null;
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
  /** Dernière activité (ISO) : changement d'état d'une conversation, sinon modification du dossier. */
  activite: string;
}

export interface FilConversation {
  mails: MailDuFil[];
  /** Message-ID connus mais introuvables (souvent des brouillons cités dans References ; diagnostic seulement). */
  introuvables: number;
}

export interface VueAujourdhui {
  aTraiter: LigneConversation[];
  /** « En attente » sans réponse depuis plus de `delaiJours`. */
  relances: LigneConversation[];
  delaiJours: number;
  /** Dates « échéance » des dossiers ni clos ni archivés, de `delaiEcheanceJours` avant jusqu'à « Faite » (30 jours au plus une fois dépassées). */
  echeances: LigneEcheance[];
  delaiEcheanceJours: number;
  /** Aucune sauvegarde exportée depuis le délai réglé (et il y a des données à perdre). */
  rappelSauvegarde?: { derniere: string };
  /** Sauvegarde reçue par mail d'un autre ordinateur, plus récente que tout ce qui a été restauré ou ignoré ici. */
  sauvegardeRecue?: InfoSauvegardeMail;
  /** Conversations classées automatiquement par une règle aujourd'hui. */
  classeesParRegle: { conversationId: string; sujet: string; dossierId: string; regle: string }[];
  /** Règles mises en pause par Argos après des corrections (encart pas encore fermé). */
  reglesEnPause: { id: string; nom: string; corrections: number; le: string }[];
  /** Rendez-vous de dossiers supprimés de l'agenda (à venir ou des 7 derniers jours), pas encore vus. */
  rendezVousSupprimes: RendezVousSupprime[];
  /** Tâches à faire dont l'échéance est aujourd'hui ou passée. */
  taches: TacheAffichee[];
  /** Lignes de chiffres d'Aujourd'hui : conversations en attente (dossiers ouverts), semaine en cours (depuis lundi). */
  chiffres: {
    enAttente: number;
    semaine: { classees: number; faites: number; tachesFaites: number; deplacements: number; km: number };
  };
}

/** Une tâche avec son dossier (Aujourd'hui, calendrier, export). */
export interface TacheAffichee {
  tache: Tache;
  dossierId: string;
  dossier: string;
  domaine: Domaine;
}

/** Un compte de Thunderbird vu par Argos. */
export interface CompteArgos {
  /** Clé du compte : son adresse (l'id Thunderbird « account1 » change d'un ordinateur à l'autre). */
  id: string;
  /** Nom du compte dans Thunderbird (souvent l'adresse). */
  nomThunderbird: string;
  /** Adresses de ses identités. */
  adresses: string[];
  /** Ses mails apparaissent dans « À classer » (les conversations suivies le sont sur tous les comptes). */
  suivi: boolean;
  /** Nom court affiché sur les pastilles (« Académie »). */
  nom: string;
  couleur: string;
  /** Compte par défaut de Thunderbird. */
  parDefaut: boolean;
}

/** Un résultat de recherche : de quoi l'afficher et y aller. `extrait` : le passage trouvé. */
export interface ResultatsRecherche {
  dossiers: { id: string; nom: string; domaineId: string; etat: EtatDossier; extrait: string }[];
  domaines: { id: string; nom: string; extrait: string }[];
  /** `dossierId` : où l'ouvrir (le dossier Général désigne la page du domaine). */
  conversations: { id: string; sujet: string; dossierId: string; extrait: string }[];
  personnes: { email: string; nom: string; extrait: string }[];
  etablissements: { uai: string; nom: string; commune: string }[];
  documents: { nom: string; taille: number; genre: GenreDocument; headerMessageId: string; partName: string; dossierId: string; sujet: string }[];
  liens: { url: string; texte: string; domaine: string; headerMessageId: string; dossierId: string; sujet: string }[];
  /** Documents, liens et texte des mails : seulement ce qui a été lu pendant la session. */
  partiel: boolean;
}

/** Une règle, pourquoi elle est en pause s'il y a lieu, et son bilan (90 derniers jours). */
export type RegleAffichee = Regle & { pause?: string; bilan?: BilanRegle; inutilisee?: boolean };

export type { BilanRegle, StatSuggestion, PropositionDeRegle, EtatModeBase };

/** Famille d'un document, pour l'icône et le filtre. */
export type GenreDocument = "pdf" | "image" | "texte" | "tableur" | "presentation" | "archive" | "autre";

/** Une pièce jointe d'un dossier (les exemplaires identiques, même nom et même taille, regroupés). */
export interface DocumentDossier {
  nom: string;
  taille: number;
  contentType: string;
  genre: GenreDocument;
  /** Premier exemplaire (le plus ancien) : c'est lui qu'on ouvre. */
  headerMessageId: string;
  partName: string;
  /** Id Thunderbird du mail, valable pendant la session (miniature des images). */
  messageId: number;
  date: string;
  auteur: string;
  deMoi: boolean;
  /** Objet de la conversation d'origine. */
  sujet: string;
  /** Nombre d'exemplaires dans le dossier (renvoyé dans les réponses, transféré…). */
  exemplaires: number;
  /** Image de signature ou logo, invitation, carte de visite… : masqué par défaut. */
  masque: boolean;
}

/** Famille d'un lien, déduite de son domaine (filtres). */
export type CategorieLien = "visio" | "partage" | "formulaire" | "autre";

/** Un lien internet trouvé dans les mails d'un dossier (une même adresse regroupée). */
export interface LienDossier {
  url: string;
  /** Texte du lien dans le mail, ou "" s'il n'en a pas (adresse écrite telle quelle). */
  texte: string;
  domaine: string;
  categorie: CategorieLien;
  /** Premier mail (le plus ancien) où il apparaît. */
  headerMessageId: string;
  date: string;
  auteur: string;
  deMoi: boolean;
  sujet: string;
  /** Nombre de mails du dossier où il apparaît. */
  exemplaires: number;
  /** Lien de signature (envoyé par la même personne dans au moins 3 mails du dossier) : masqué par défaut. */
  masque: boolean;
}

/** Un mail de « À classer ». */
export interface MailAClasser {
  headerMessageId: string;
  auteur: string;
  /** À et Cc. */
  destinataires: string[];
  date: string;
  sujet: string;
  /** Envoyé depuis une des identités de l'utilisateur. */
  deMoi: boolean;
  /** Compte Thunderbird du mail (id), s'il est connu. */
  compte?: string;
  /** Reçu et pas encore lu dans Thunderbird. */
  nonLu?: boolean;
}

/** Dossier proposé pour un fil de « À classer », avec la raison en clair. */
/**
 * Personne présente dans au moins ce nombre de dossiers ouverts (secrétariat, IA-IPR…) : elle
 * apporte des points, mais ne rend pas à elle seule une suggestion sûre (14/12/2026).
 */
export const PERSONNE_TRANSVERSALE_DOSSIERS = 4;

export interface SuggestionClassement {
  dossierId: string;
  raison: string;
  /** « sure » : règle, établissement, rôle, personne très présente ; sinon « probable ». */
  force: "sure" | "probable";
  /**
   * D'où vient la suggestion, pour l'écarter : « personne:adresse », « uai:UAI », « regle:id »,
   * « compte:clé ». `nom` : à afficher (« Vincent Pantaloni »).
   */
  source: { cle: string; nom: string };
  /** Points du calcul (absent pour une règle « proposer ») : sert à repérer un choix ambigu. */
  score?: number;
  /** Deux dossiers aussi plausibles l'un que l'autre : aucun n'est sûr (« 2 dossiers possibles »). */
  ambigue?: true;
}

/** Une suggestion écartée (« Pas pour ce fil » : `fil` ; sinon : `source` → `dossierId`). */
export interface SuggestionEcartee {
  dossierId: string;
  fil?: string;
  source?: string;
  /** Libellé lisible de la source (Options). */
  nom?: string;
  le: string;
}

/** Un fil de « À classer » : des mails liés par leurs références, hors conversations suivies. */
export interface GroupeAClasser {
  /** Message-ID du plus ancien mail du fil (stable d'un affichage à l'autre). */
  cle: string;
  sujet: string;
  /** Du plus ancien au plus récent. */
  mails: MailAClasser[];
  dernier: string;
  /** Liste de diffusion, envoi en masse ou adresse automatique, sans réponse de l'utilisateur. */
  diffusion: boolean;
  /** Pourquoi le fil est une diffusion (« Liste de diffusion », « Automatique », « 42 destinataires »). */
  raisonDiffusion?: string;
  /** Tous les mails du fil ont été écartés. */
  ecarte: boolean;
  /** Détaché de sa conversation (« à classer plus tard ») : montré quelle que soit sa date. */
  detache?: boolean;
  suggestions: SuggestionClassement[];
}

export interface VueAClasser {
  groupes: GroupeAClasser[];
  jours: number;
  /** Date de début réglée, ramenée à JOURS_A_CLASSER_MAX jours au plus (AAAA-MM-JJ), sinon "" (période de `jours` jours). */
  debutEffectif: string;
  /** Date de début réglée (AAAA-MM-JJ), ou "" : la période est alors celle des `jours` derniers jours. */
  debut: string;
  /** Seuil de diffusion large (réglage de l'annuaire), rappelé dans la vue. */
  seuilDiffusion: number;
  /** Encart d'amélioration : règles à créer d'après vos classements, règles à passer en automatique. */
  apprentissage: {
    propositions: (PropositionDeRegle & { nom: string })[];
    promotions: { regleId: string; nom: string; dossierId: string; acceptee: number }[];
  };
  /** Dossiers Thunderbird associés (0 : l'encart « Reprendre vos dossiers Thunderbird » s'affiche). */
  associationsTb: number;
}

/** Un lot de mails à classer dans un dossier (requête `classerLots`). */
export interface LotClassement {
  headerMessageIds: string[];
  dossierId: string;
  etat: EtatRattachement;
  /** Suggestions affichées, « source>dossierId » (journal des classements). */
  proposees?: string[];
}

/** Résultat d'un classement : nombre de conversations rattachées, mails en erreur. */
export interface BilanClassement {
  conversations: number;
  erreurs: number;
  /** Dossiers qui ont reçu au moins une conversation. */
  dossiers?: number;
  /** Jeton pour « Annuler » (requête `annuler`). */
  annulation?: string;
}

/** Un agenda tel que les pages le voient : jamais l'adresse secrète entière. */
export interface AgendaAffiche {
  id: string;
  nom: string;
  couleur: string;
  masque: boolean;
  /** « …/basic.ics » : la fin de l'adresse, pour la reconnaître. */
  adresseCourte: string;
  /** Adresse secrète (« private-… ») ou publique. */
  secret: boolean;
  /** Dernière lecture réussie. */
  lu?: string;
  /** Dernière erreur de lecture, en clair. */
  erreur?: string;
}

export interface VueAgenda {
  agendas: AgendaAffiche[];
  evenements: EvenementAgenda[];
  /** Clé d'un événement → dossiers où il est rattaché (lui seul ou sa série). */
  liens: Record<string, LienRendezVous[]>;
  /** Clé d'un événement rattaché nulle part → dossiers proposés (2 au plus). */
  suggestions: Record<string, SuggestionAffichee[]>;
  /** Tâches (faites ou non) dont l'échéance tombe dans la période. */
  taches: TacheAffichee[];
}

export interface LienRendezVous {
  dossierId: string;
  nom: string;
  domaine: Domaine;
  /** Rattaché par sa série (sinon cette occurrence seule). */
  serie: boolean;
}

/** Un rendez-vous dans la fiche d'un dossier. */
export interface RendezVousDuDossier {
  evenement: EvenementAgenda;
  /** Rattaché par sa série ; `occurrences` : combien l'agenda en donne. */
  serie: boolean;
  occurrences?: number;
  agenda?: { nom: string; couleur: string };
  /**
   * agenda : lu dans l'agenda ; sinon copie gardée au rattachement, parce qu'il a été supprimé ou annulé
   * chez Google (supprime), qu'il est hors de la période lue (hors-periode), ou que son agenda n'est
   * plus lu (agenda-absent : retiré ; agenda-masque : « Affiché » décoché dans Options).
   */
  statut: StatutRendezVous;
}

export type StatutRendezVous = "agenda" | "supprime" | "hors-periode" | "agenda-absent" | "agenda-masque";

/** Rendez-vous d'un dossier supprimé de l'agenda : encart d'Aujourd'hui (jusqu'à « Garder » ou « × »). */
export interface RendezVousSupprime {
  dossierId: string;
  dossier: string;
  uid: string;
  cle?: string;
  titre: string;
  debut: string;
  journee: boolean;
}

/** Réponse de changerEtat, deplacer, detacher : de quoi annuler, et la conversation concernée. */
export interface ActionAnnulable {
  annulation?: string;
}

export interface ResultatAnnulation {
  ok: boolean;
  message: string;
}

export interface LigneEcheance {
  dossier: Dossier;
  domaine: Domaine;
  champ: string;
  champId: string;
  /** AAAA-MM-JJ */
  date: string;
  /** Jours restants (0 = aujourd'hui, négatif = dépassée). */
  jours: number;
}

/**
 * Messages envoyés par l'arrière-plan ou la popup aux pages, sans réponse attendue :
 * - à l'onglet « Mes dossiers » : une fiche a été demandée (bandeau) ;
 * - au bandeau d'un mail (via tabs.sendMessage) : ses rattachements ont changé.
 */
export type Avis =
  | { type: "avis:ficheDemandee" }
  /** `classe` : la popup vient d'y classer le mail ; le bandeau l'annonce (« Ouvrir », « Annuler »). */
  | { type: "avis:rafraichirBandeau"; classe?: { message: string; dossierId: string; annulation?: string } }
  /** À l'onglet : classements automatiques (règles, dossiers Thunderbird associés) à annoncer. */
  | { type: "avis:classementsAuto"; parDossier: { dossierId: string; conversations: number }[] }
  /** À l'onglet « Mes dossiers » : des mails viennent d'arriver ou d'être envoyés (suivi fait). */
  | { type: "avis:mailsArrives" }
  /** À l'onglet : une règle (ou une règle intégrée, une suggestion écartée) a changé ; recalculer « À classer ». */
  | { type: "avis:reglesModifiees" }
  /** À l'onglet : une règle pré-remplie attend d'être ouverte (« Toujours classer ainsi… » de la popup). */
  | { type: "avis:regleDemandee" }
  /** Tâche créée ailleurs que dans l'onglet (bandeau) : relire les dossiers. */
  | { type: "avis:tachesModifiees" }
  /** Import depuis les dossiers Thunderbird : avancement (mails lus ou rattachés). */
  | ({ type: "avis:progressionTb" } & import("./dossiers-thunderbird").ProgressionTb);

/** Envoie une requête au script d'arrière-plan. */
export function envoyer<T = unknown>(req: Requete): Promise<T> {
  return messenger.runtime.sendMessage(req);
}

/** Options → Stockage. Tailles en octets, approchées (données en JSON). */
export interface EtatStockage {
  stores: { nom: string; libelle: string; nombre: number; taille: number }[];
  /** Réglages les plus lourds (journaux, copie des agendas…). */
  reglages: { cle: string; libelle: string; taille: number }[];
  copies: { id: string; le: string; raison: string; versionArgos: string; taille: number }[];
  etablissementsMajLe: string | null;
  derniereSauvegarde: string | null;
  schema: number;
  installeLe: string | null;
  /** Ce que le ménage peut retirer. */
  menage: { cacheAgendas: number; anciennesCopies: number; ecartes: number };
}

/** Vue « Statistiques » (tout est calculé sur cet ordinateur). */
/** 4 ou 12 dernières semaines (par semaine), ou depuis la rentrée (par mois). */
export type PeriodeStatistiques = "4s" | "12s" | "annee";

export interface Statistiques {
  periode: PeriodeStatistiques;
  /** Domaine choisi ("" : tous). */
  domaineId: string;
  /** Pour le choix du domaine. */
  tousDomaines: Domaine[];
  /** Premier jour de la période (AAAA-MM-JJ). */
  debut: string;
  /** Le journal des classements ne remonte pas avant ce jour. */
  journalDepuis: string;
  pas: "semaine" | "mois";
  dossiers: Record<"actif" | "veille" | "clos" | "archive", number>;
  /** Rattachements des dossiers non archivés, par état. */
  conversations: Record<EtatRattachement, number>;
  conversationsSuivies: number;
  taches: { aFaire: number; enRetard: number; faites: number };
  /** Échéances des champs (dossiers ni clos ni archivés) : à venir dans le délai, dépassées non faites, faites dans la période. */
  echeances: { aVenir: number; depassees: number; faites: number; delai: number };
  rendezVous: number;
  contacts: number;
  domaines: { domaine: Domaine; dossiers: number; aTraiter: number; enAttente: number; taches: number }[];
  /** 12 dernières semaines, de la plus ancienne à la plus récente (lundi). */
  /** Tranches de la période, de la plus ancienne à la plus récente (lundi, ou le 1er du mois). */
  tranches: { debut: string; classees: number; faites: number; tachesFaites: number; echeancesFaites: number; deplacements: number; km: number }[];
  /** Déplacements de la période (null : aucun domaine ne les active). */
  deplacements: { nombre: number; km: number } | null;
  classement: {
    aLaMain: number;
    parRegle: number;
    corrections: number;
    suggestions: StatSuggestion[];
    regles: { total: number; actives: number; automatiques: number; enPause: number };
  };
  delais: {
    /** Jours entre « En attente » et la réponse reçue (suivi automatique), en moyenne. */
    reponseMoyenne: number | null;
    reponseMediane: number | null;
    echantillon: number;
    attentes: { conversationId: string; sujet: string; dossierId: string; dossier: string; domaine: Domaine; depuis: string }[];
  };
}
