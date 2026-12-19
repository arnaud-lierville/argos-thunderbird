// Modèle de données d'Argos (voir la spec, section « Modèle de données »).

/** Apparence de l'interface (réglage « Apparence » de la page Options). */
export type Apparence = "native" | "dsfr" | "moderne" | "croquis";
/** Options : « simple » masque les réglages avancés (ils restent appliqués), « expert » montre tout. */
export type ModeOptions = "simple" | "expert";
export const APPARENCES: { id: Apparence; label: string; aide: string }[] = [
  { id: "native", label: "Native Thunderbird", aide: "Sobre et dense, dans le style de Thunderbird. Suit le mode sombre du système." },
  { id: "dsfr", label: "Inspirée du DSFR", aide: "Couleurs et composants du Système de design de l'État (sans Marianne ni bloc-marque)." },
  { id: "moderne", label: "Application moderne", aide: "Plus aérée : cartes, pastilles colorées, police Inter." },
  { id: "croquis", label: "Croquis", aide: "L'application moderne, avec quelques traits dessinés à la main : compteurs entourés, échéances surlignées." },
];
export const APPARENCE_DEFAUT: Apparence = "native";

/** « archive » : rangé ; plus affiché ni suivi, retrouvé par la recherche et la page du domaine. */
export type EtatDossier = "actif" | "veille" | "clos" | "archive";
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
  /**
   * Toutes les valeurs sont des chaînes (Dossier.valeurs) :
   * - « etablissement » : l'UAI d'un établissement de l'annuaire de l'éducation ;
   * - « personne » : une adresse e-mail (fiche de l'annuaire si elle existe) ;
   * - « personnes » : liste de participants, en JSON : [{"email":"…","role":"…"}] ;
   *   ses `options` sont des rôles suggérés (le rôle reste libre) ;
   * - « choix_multiple » : les options cochées, une par ligne ;
   * - « ouinon » : « oui » ou rien ; « date » : AAAA-MM-JJ ; « lien » : une adresse web.
   */
  type: TypeChamp;
  /** Options d'une liste (« choix », « choix_multiple ») ; rôles suggérés (« personnes »). */
  options?: string[];
  /** Champ date : remonte dans la vue Aujourd'hui à l'approche de la date (modifiable après création). */
  echeance?: boolean;
  /**
   * Échéance : ce qu'Argos propose une fois marquée faite. « suivante » : demander la date suivante
   * (visite, séance…) ; « clore » : proposer de clore le dossier (rendez-vous unique). Absent : rien.
   */
  apresEcheance?: "suivante" | "clore";
  /** Champ retiré par l'utilisateur : plus affiché, mais ses valeurs restent dans les dossiers. */
  masque?: boolean;
}

export interface Domaine {
  id: string;
  nom: string;
  couleur: string;
  champs: ChampPropre[];
  ordre: number;
  /**
   * Dossier « Général » du domaine : reçoit les conversations du domaine pas encore attribuées
   * à un dossier. Jamais affiché comme un dossier : c'est la page du domaine qui le présente.
   */
  dossierGeneralId?: string;
  /** Présentation libre du domaine (objet, interlocuteurs, liens…), affichée sur sa page. */
  description?: string;
  /**
   * Compte Thunderbird habituel du domaine (clé du compte : son adresse) : favorise ses dossiers
   * dans les suggestions d'« À classer » ; sa pastille n'est pas affichée sur les conversations.
   */
  compteHabituel?: string;
  /** Icône du domaine (clé de `ICONES_DOMAINES`, icones-domaines.ts), facultative. */
  icone?: string;
  /** Les dossiers du domaine comportent des déplacements (section de la fiche, synthèse). */
  deplacements?: boolean;
}

export interface Dossier {
  id: string;
  domaineId: string;
  nom: string;
  etat: EtatDossier;
  valeurs: Record<string, string>;
  notes: string;
  /** État avant l'archivage, rendu par « Désarchiver ». */
  etatAvantArchive?: Exclude<EtatDossier, "archive">;
  /** Champs du domaine cachés dans ce dossier (identifiants) ; leurs valeurs sont gardées. */
  champsMasques?: string[];
  /**
   * Ancien « Vu » des échéances dépassées (jusqu'à la 1.6.0-rc.11) : identifiant du champ → date vue.
   * Lu comme « faite » (echeanceFaite) ; retiré quand l'échéance du champ est marquée ou démarquée.
   */
  echeancesVues?: Record<string, string>;
  /**
   * Échéances marquées faites : identifiant du champ → date validée et jour de la validation
   * (AAAA-MM-JJ). Une autre date dans le champ est de nouveau à faire.
   */
  echeancesFaites?: Record<string, { date: string; faiteLe: string }>;
  /** Adresses retirées de la liste des protagonistes de ce dossier (minuscules). */
  adressesRetirees?: string[];
  /** Rendez-vous des agendas Google rattachés à ce dossier (lecture seule : rien n'est écrit chez Google). */
  rendezVous?: RendezVousLie[];
  /** Tâches du dossier (gardées dans Argos). */
  taches?: Tache[];
  /** Déplacements créés dans ce dossier (ceux d'autres dossiers qui le visitent : `Deplacement.aussi`). */
  deplacements?: Deplacement[];
  /** Rapports d'activité rédigés par l'assistant (Albert), du plus récent au plus ancien. */
  rapports?: RapportIA[];
  /** Import Grist de la 1.6.0-rc.1 (retiré) : gardé tel quel dans les données, sans usage. */
  source?: SourceGrist;
  creeLe: string;
  modifieLe: string;
}

/** Origine d'un dossier ou d'une fiche importés d'une application Grist (lecture seule). */
export interface SourceGrist {
  /** Identifiant du document Grist. */
  doc: string;
  table: string;
  /** Numéro de ligne dans la table. */
  ligne: number;
}

/** Un rapport d'activité rédigé par l'assistant (Albert), enregistré dans le dossier. */
export interface RapportIA {
  id: string;
  /** Date (ISO) de réception. */
  le: string;
  modele: string;
  /** Ce qui avait été envoyé : texte des mails, notes. */
  mails: boolean;
  notes: boolean;
  /** Markdown. */
  texte: string;
  /** Temps de réponse d'Albert (ms), taille envoyée, jetons comptés par Albert (absents avant le 06/12/2026 au soir). */
  dureeMs?: number;
  caracteres?: number;
  jetons?: { envoyes: number; recus: number };
}

/** Une tâche d'un dossier : un texte, une échéance facultative, faite ou non. */
/** Ordre de mission d'un déplacement : il peut ne pas y en avoir. */
export type EtapeOM = "sans" | "permanent" | "a_demander" | "demande" | "valide" | "recu";
/** Remboursement des frais (en km seulement : pas de montants dans Argos). */
export type EtapeFrais = "sans" | "a_saisir" | "saisi" | "rembourse";

/**
 * Un lieu d'un parcours : un établissement de l'annuaire (UAI, position connue), sinon un libellé
 * (adresse, commune) avec une position facultative (commune choisie dans la liste, plus tard géocodage).
 */
export interface LieuDeplacement {
  uai?: string;
  /** Copie lisible : « Collège Victor Hugo, Orléans », « Salle des fêtes, Vierzon ». */
  libelle: string;
  lat?: number;
  lon?: number;
  /** Position trouvée par le géocodage de l'IGN (adresse précise), pas le centre d'une commune. */
  ign?: boolean;
}

/** Départ d'un parcours : domicile ou rectorat (Options), ou un lieu saisi pour ce déplacement. */
/** Départ : résidence personnelle (`domicile`), administrative (`rectorat`, celle d'un rôle du profil ; absent : rôle principal), ou un autre lieu. */
export type DepartDeplacement = { type: "domicile" } | { type: "rectorat"; roleId?: string } | { type: "autre"; lieu: LieuDeplacement };

/** Un rôle de l'utilisateur (Mon profil) : fonction, lieu, résidence administrative, domaines couverts. */
export interface RoleProfil {
  id: string;
  /** « IA-IPR de mathématiques », « Chargé de mission RPDM2 ». */
  fonction: string;
  /** Où s'exerce le rôle (établissement de l'annuaire, commune ou texte). */
  lieu?: LieuDeplacement;
  /** Résidence administrative, si elle diffère du lieu du rôle. */
  residence?: LieuDeplacement;
  /** Domaines couverts : leurs déplacements partent de cette résidence administrative. */
  domaines: string[];
  /** Rôle principal : utilisé quand un domaine n'est couvert par aucun rôle. Un seul. */
  principal: boolean;
}

/** Mon profil (réglage `profil`, dans les sauvegardes). La résidence personnelle est à part, sur l'ordinateur. */
export interface Profil {
  prenom: string;
  nom: string;
  telephone?: string;
  roles: RoleProfil[];
}

/**
 * Un déplacement : un parcours (départ, étapes, retour au départ) à une date, avec ses km et
 * le suivi de l'ordre de mission et du remboursement. Gardé dans le dossier qui l'a créé
 * (`Dossier.deplacements`) ; `aussi` : autres dossiers visités (il y apparaît, compté une fois).
 */
export interface Deplacement {
  id: string;
  /** AAAA-MM-JJ */
  date: string;
  /** AAAA-MM-JJ, si le déplacement dure plusieurs jours. */
  dateRetour?: string;
  objet: string;
  depart: DepartDeplacement;
  etapes: LieuDeplacement[];
  /** Retour au point de départ (par défaut). */
  retour: boolean;
  /** Km du parcours (saisis, ou estimation acceptée : `kmEstimes`). */
  km?: number;
  kmEstimes?: boolean;
  /** Km calculés par la route (itinéraire IGN, au clic). */
  kmIgn?: boolean;
  /** Tracé de l'itinéraire IGN (polyline encodée, précision 5) : pour la carte, sans rappeler l'IGN. */
  trace?: string;
  om: EtapeOM;
  omNumero?: string;
  frais: EtapeFrais;
  note?: string;
  aussi?: string[];
  /** Créé depuis un rendez-vous rattaché. */
  rendezVous?: { uid: string; cle?: string; titre: string };
  creeLe: string;
  modifieLe: string;
}

export interface Tache {
  id: string;
  texte: string;
  /** AAAA-MM-JJ */
  echeance?: string;
  /** Date (ISO) où elle a été cochée ; absente : à faire. */
  faiteLe?: string;
  creeLe: string;
  /** Créée depuis un mail (bandeau) : de quoi le rouvrir. */
  mail?: { headerMessageId: string; sujet: string };
  /** Créée depuis un rendez-vous rattaché (« Préparer… »). */
  rendezVous?: { uid: string; cle?: string; titre: string };
}

/**
 * Un rendez-vous d'agenda rattaché à un dossier : une occurrence (`cle`) ou toute la série (`cle` absent).
 * Le titre et les dates sont une copie, pour l'afficher encore quand l'agenda ne le donne plus
 * (période passée, agenda retiré, autre ordinateur).
 */
export interface RendezVousLie {
  uid: string;
  cle?: string;
  titre: string;
  debut: string;
  fin: string;
  journee: boolean;
  lieu?: string;
  /** Agenda d'où il vient (absent avant le 06/12/2026 : retrouvé par son nom). */
  agendaId?: string;
  agendaNom: string;
  ajouteLe: string;
  /** Supprimé de l'agenda, signalé dans Aujourd'hui, et l'encart a été fermé (« Garder »). */
  suppressionVue?: boolean;
}

/** Une conversation = un fil de mails, repéré par ses Message-ID. */
export interface Conversation {
  id: string;
  messageIdRacine: string;
  messageIds: string[];
  sujet: string;
  participants: string[];
  dernierMail: string;
  /** Comptes Thunderbird où sont ses mails (clés : adresse du compte) ; absent : pas encore relevé. */
  comptes?: string[];
  /** Protagonistes repérés dans les mails de la conversation (hors diffusions larges). */
  contacts?: ContactConversation[];
  /**
   * Message-ID dont les adresses ont déjà été comptées. Absent : conversation antérieure
   * à l'annuaire, ses adresses seront collectées à la première consultation.
   */
  contactsVus?: string[];
  /**
   * Message-ID détachés de cette conversation (« Détacher ce mail… ») : ils n'y reviennent pas,
   * et une réponse à l'un d'eux ne la rejoint pas (le fil est coupé à cet endroit).
   */
  detaches?: string[];
}

/** Une adresse vue dans une conversation : combien de mails, et le dernier. */
export interface ContactConversation {
  email: string;
  mails: number;
  dernier: string;
}

/** Un rôle d'une personne : une fonction exercée dans un lieu. */
export interface Role {
  fonction: string;
  lieu: string;
  /** UAI de l'établissement, si le lieu a été choisi dans l'annuaire des établissements. */
  uai?: string;
}

/** Fiche de l'annuaire Argos : une par adresse e-mail, valable dans tous les dossiers. */
export interface Contact {
  /** Adresse en minuscules (clé). */
  email: string;
  /** Nom tel qu'il apparaît dans les mails (« Marie DUPONT »). */
  nomAffiche: string;
  nom: string;
  prenom: string;
  telephone: string;
  roles: Role[];
  /** « Toujours ignorer » : n'apparaît plus dans les dossiers ni dans l'annuaire. */
  ignore?: boolean;
  /** Import Grist de la 1.6.0-rc.1 (retiré) : gardé tel quel dans les données, sans usage. */
  source?: SourceGrist;
  creeLe: string;
  modifieLe: string;
}

/**
 * Établissement de l'académie (Annuaire de l'éducation, data.education.gouv.fr, Licence Ouverte).
 * Données publiques téléchargées et gardées en local ; pas dans les sauvegardes (on les retélécharge).
 */
export interface Etablissement {
  /** Identifiant (UAI), ex. « 0450049X ». */
  uai: string;
  nom: string;
  /** Collège, Lycée, EREA, Service Administratif, Information et orientation. */
  type: string;
  /** Nature détaillée (« LYCEE POLYVALENT », « SECTION ENSEIGNT GEN. ET PROF. ADAPTE »…). */
  nature: string;
  /** Section rattachée à un collège ou un lycée (SEGPA, SEP, SGT) : masquée par défaut. */
  section: boolean;
  statut: string;
  adresse: string;
  codePostal: string;
  commune: string;
  departement: string;
  telephone: string;
  mail: string;
  web: string;
  lat?: number;
  lon?: number;
  /** « REP », « REP+ » ou "". */
  educationPrioritaire: string;
  /** Caractéristiques lisibles : « ULIS », « SEGPA », « Voie générale », « Internat »… */
  caracteristiques: string[];
  bassin: string;
  onisep: string;
}

/** Au-delà de ce nombre de destinataires (À + Cc), un mail est une diffusion large. */
export const SEUIL_DIFFUSION_DEFAUT = 15;

/** Conditions d'une règle de classement : toutes celles renseignées doivent être vraies. */
export interface ConditionsRegle {
  /** Adresse exacte, ou « @domaine.fr » pour tout un domaine. */
  expediteur?: string;
  /** Un destinataire (À ou Cc) : adresse exacte ou « @domaine.fr ». */
  destinataire?: string;
  /** L'objet contient ce texte (sans tenir compte des accents ni des majuscules). */
  objet?: string;
  /** Compte de réception (clé du compte : son adresse). */
  compte?: string;
  /** L'en-tête List-Id contient ce texte. */
  liste?: string;
}

/**
 * Règle de classement (réglage « regles », dans l'ordre : la première qui correspond l'emporte).
 * « proposer » : en tête des suggestions d'« À classer » ; « classer » : rattachée dès l'arrivée.
 */
export interface Regle {
  id: string;
  nom: string;
  active: boolean;
  conditions: ConditionsRegle;
  /** Dossier visé (le dossier Général d'un domaine = « à attribuer plus tard »). */
  dossierId: string;
  etat: EtatRattachement;
  action: "proposer" | "classer";
  creeLe: string;
  /** Dernière modification : le bilan (apprentissage.ts) ne compte qu'à partir de là. */
  modifieLe?: string;
  /** Mise en pause par Argos après des corrections (`vu` : l'encart d'Aujourd'hui a été fermé). */
  pauseAuto?: { le: string; corrections: number; vu?: boolean };
  /** « Non, garder Proposer » : plus de proposition de passer en « Classer automatiquement ». */
  promotionRefusee?: boolean;
  /** « Pas maintenant » : la proposition revient 30 jours plus tard. */
  promotionReporteeLe?: string;
}

/** Règles intégrées (suggestions et repli des diffusions), chacune désactivable dans Options. */
export type RegleIntegree = "uai" | "role" | "personne" | "compte" | "diffusion";
export const REGLES_INTEGREES: { id: RegleIntegree; libelle: string; aide: string }[] = [
  { id: "uai", libelle: "Adresse d'un établissement", aide: "Un mail de ce.UAI@… propose le dossier dont le champ Établissement désigne cet établissement (suggestion sûre)." },
  { id: "role", libelle: "Rôle dans un établissement", aide: "Une personne dont un rôle, dans l'annuaire, est dans un établissement propose le dossier de cet établissement (sûre)." },
  { id: "personne", libelle: "Personne déjà dans un dossier", aide: "Une personne présente dans les conversations d'un dossier propose ce dossier (sûre si elle y est souvent, sinon probable)." },
  { id: "compte", libelle: "Compte habituel du domaine", aide: "À défaut d'autre suggestion, un mail reçu sur le compte habituel d'un domaine propose ce domaine, « à attribuer plus tard » (probable)." },
  { id: "diffusion", libelle: "Repli des diffusions", aide: "Listes de diffusion, envois automatiques et mails à beaucoup de destinataires sont repliés à part dans « À classer », sans suggestion d'après les personnes." },
];

/** Lien entre une conversation et un dossier. Toujours un dossier : pas de rattachement au domaine seul. */
export interface Rattachement {
  id: string;
  conversationId: string;
  dossierId: string;
  /** Domaine du dossier (copie, pour filtrer sans relire le dossier). */
  domaineId: string;
  etat: EtatRattachement;
  etatDepuis: string;
  /**
   * Changements d'état faits par le suivi automatique, du plus ancien au plus récent (10 au plus) :
   * l'état remplacé et le mail qui l'a changé. Détacher ce mail rend l'état d'avant.
   */
  suiviAuto?: ChangementSuivi[];
}

/** Un changement d'état fait par le suivi automatique à l'arrivée d'un mail. */
export interface ChangementSuivi {
  /** Mail qui a changé l'état (headerMessageId). */
  messageId: string;
  /** État remplacé, et depuis quand il l'était. */
  etat: EtatRattachement;
  etatDepuis: string;
  /** `etatDepuis` posé par ce changement : s'il a changé depuis, l'état a été choisi à la main. */
  depuis: string;
  /** Envoi dans une conversation déjà En attente (relance) : l'attente repart, l'état ne change pas. */
  relance?: true;
}

/** Délai, en jours, au-delà duquel une conversation « En attente » remonte dans Aujourd'hui. */
export const DELAI_RELANCE_JOURS_DEFAUT = 7;
export const DELAI_ECHEANCE_JOURS_DEFAUT = 7;
/** Rappel d'exporter une sauvegarde au-delà de ce nombre de jours sans export (0 : jamais). */
export const RAPPEL_SAUVEGARDE_JOURS_DEFAUT = 14;
/** « Plus tard » sur le rappel de sauvegarde : il revient après ce nombre de jours. */
export const REPORT_RAPPEL_SAUVEGARDE_JOURS = 3;
/** « À classer » : période relue dans Thunderbird, en jours. */
export const JOURS_A_CLASSER_DEFAUT = 14;
export const JOURS_A_CLASSER_MAX = 60;

export const TYPES_CHAMP = [
  "texte",
  "texte_long",
  "date",
  "choix",
  "choix_multiple",
  "ouinon",
  "lien",
  "etablissement",
  "personne",
  "personnes",
] as const;

/** Une ligne d'un champ « Liste de personnes ». */
export interface Participant {
  email: string;
  role: string;
}
export type TypeChamp = (typeof TYPES_CHAMP)[number];
