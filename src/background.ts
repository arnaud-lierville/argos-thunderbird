// Script d'arrière-plan d'Argos : seul accès au stockage, points d'entrée de l'UI,
// suivi automatique des conversations.

import {
  ajouterInstantane,
  findConversationByMessageId,
  get,
  getAll,
  getByIndex,
  newId,
  put,
  remplacerStore,
  remove,
  toutLire,
  toutRemplacer,
  type Donnees,
  type Instantane,
  type StoreName,
} from "./db";
import { effacerBaseIllisible, estDeveloppement, etatMode, preparerBase } from "./mode-base";
import { CONTACT } from "./retours";
import type {
  Avis,
  ContenuMail,
  BilanImport,
  BilanSuppression,
  DomaineModifie,
  DomaineSaisi,
  DomainesEtDossiers,
  FicheEtablissement,
  ListeEtablissements,
  FicheContact,
  LigneAnnuaire,
  Protagoniste,
  ProtagonistesDuDossier,
  FilConversation,
  InfosMiseAJour,
  VerificationMiseAJour,
  Reglages,
  ResumeDossier,
  Sauvegarde,
  InfoSauvegardeMail,
  PreparationSauvegardeMail,
  EtatSauvegardesMail,
  ReglagesOrdinateur,
  BilanReglagesOrdinateur,
  InfoRattachement,
  LigneConversation,
  Requete,
  VueAujourdhui,
  LigneEcheance,
  BilanClassement,
  LotClassement,
  ActionAnnulable,
  AgendaAffiche,
  VueAgenda,
  RendezVousDuDossier,
  RendezVousSupprime,
  TacheAffichee,
  EtatStockage,
  Statistiques,
  PeriodeStatistiques,
  StatutRendezVous,
  BilanDetachement,
  ResultatAnnulation,
  Detachement,
  GroupeAClasser,
  MailAClasser,
  SuggestionClassement,
  VueAClasser,
  CompteArgos,
  DocumentDossier,
  GenreDocument,
  CategorieLien,
  LienDossier,
  ResultatsRecherche,
  RegleAffichee,
  SuggestionEcartee,
  SuggestionAffichee,
  AideRattachement,
} from "./messages";
import { PERSONNE_TRANSVERSALE_DOSSIERS } from "./messages";
import { chiffrerSauvegarde } from "./chiffrement";
import { CLE_SCHEMA, SCHEMA_DONNEES, comparerVersions, migrerDonnees } from "./migrations";
import { comparerDonnees, type Comparaison } from "./comparaison";
import { assurerDossierGeneral, preparerDonnees } from "./seed";
import { ICONES_DOMAINES } from "./icones-domaines";
import {
  APPARENCE_DEFAUT,
  APPARENCES,
  DELAI_ECHEANCE_JOURS_DEFAUT,
  DELAI_RELANCE_JOURS_DEFAUT,
  JOURS_A_CLASSER_DEFAUT,
  RAPPEL_SAUVEGARDE_JOURS_DEFAUT,
  REPORT_RAPPEL_SAUVEGARDE_JOURS,
  JOURS_A_CLASSER_MAX,
  SEUIL_DIFFUSION_DEFAUT,
  ETATS_RATTACHEMENT,
  REGLES_INTEGREES,
  TYPES_CHAMP,
} from "./types";
import type { RapportIA } from "./types";
import type { Apparence, ChampPropre, ConditionsRegle, Contact, Conversation, Domaine, Dossier, Etablissement, EtatDossier, EtatRattachement, Rattachement, Regle, RegleIntegree, RendezVousLie, Tache } from "./types";
import {
  bilanRegle,
  elaguer,
  idDeListe,
  inutilisee,
  marquerCorrection,
  demarquerCorrection,
  promotionsAProposer,
  propositionsDeRegles,
  reglesAPauser,
  statsSuggestions,
  JOURS_JOURNAL,
  type EntreeJournal,
  type ReponseProposition,
} from "./apprentissage";
import { conversationDesParents, etatApresDetachement, parentsProches } from "./detachement";
import { MOTIF_ADRESSE_AGENDA, ORIGINE_GOOGLE_AGENDA, lireAgenda, type EvenementAgenda } from "./agenda";
import { trierTaches } from "./taches";
import { MAX_POINTS_IGN, ORIGINE_IGN, pointsPositionnes, type AdresseIgn, type LieuxDeplacement, type LigneDeplacement, type ResultatItineraire } from "./deplacements";
import type { Deplacement, LieuDeplacement, Profil, RoleProfil } from "./types";
import { completer, modelesAlbert, type MessageAssistant } from "./assistant";
import {
  cleDossierTb,
  etatImport,
  proposerCible,
  type AnalyseTb,
  type BilanImportTb,
  type ChoixTb,
  type CompteTb,
  type ContexteProposition,
  type CorrespondanceAffichee,
  type CorrespondanceTb,
  type DossierTb,
  type LigneAnalyseTb,
  type NoeudTb,
  type ProgressionTb,
} from "./dossiers-thunderbird";
import {
  ICONE_MESSAGERIE_DEFAUT,
  ICONES_MESSAGERIES,
  PREFIXE_ESPACE_MESSAGERIE,
  cheminIconeBarre,
  nomEspaceMessagerie,
  verifierAdresseMessagerie,
  type Messagerie,
} from "./messageries";
import { ORIGINE_ALBERT, type EnvoiAssistant, type EnvoiPrepare, type EtatAssistant, type ModeleAssistant, type ReponseAssistant } from "./assistant-commun";
import { echeanceFaite } from "./echeances";

// Nom d'espace : lettres, chiffres et « _ » uniquement (sinon spaces.create échoue).
const SPACE_NAME = "argos_dossiers";
const MENU_RATTACHER = "argos-rattacher";

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------

/**
 * Données prêtes : migrées au format actuel puis complétées (domaines initiaux, dossiers Général).
 * Les requêtes des pages et le suivi des mails attendent cette promesse.
 */
const modePret: Promise<void> = preparerBase();

const donneesPretes: Promise<void> = modePret
  .then(() => {
    if (etatMode.illisible) throw new Error(`Base illisible : ${etatMode.illisible}`);
  })
  .then(migrerSiBesoin)
  .then(oublierGrist)
  .then(preparerDonnees)
  .then(reconnaitreEtablissements)
  .catch((e) => console.error("Argos : préparation des données", e));

/**
 * Applications Grist retirées (12/12/2026, mises de côté sur la branche archive/grist) : le réglage
 * de la 1.6.0-rc.1 (clé d'API comprise) est effacé ; les dossiers et fiches importés restent.
 */
async function oublierGrist(): Promise<void> {
  if (await get("reglages", "grist")) await remove("reglages", "grist");
}

async function demarrer(): Promise<void> {
  await donneesPretes;
  await creerEspace();
  await synchroniserEspacesMessageries();
  await enregistrerBandeau();
  // Établissements : premier téléchargement, puis une fois par mois (sans bloquer le démarrage).
  void etablissementsAJour().catch((e) => console.warn("Argos : établissements non mis à jour", e));
  await nettoyerContactsEtablissements();
  // Sauvegardes arrivées par mail pendant que Thunderbird était fermé.
  void chercherSauvegardesMail(30).catch((e) => console.warn("Argos : recherche des sauvegardes reçues", e));
}

/** Bouton « Dossiers » dans la barre d'espaces, qui ouvre l'onglet « Mes dossiers ». */
async function creerEspace(): Promise<void> {
  try {
    if (await notreEspace()) return; // déjà créé pendant cette session
    await messenger.spaces.create(SPACE_NAME, messenger.runtime.getURL("dossiers.html"), {
      // Version de développement (autre module) : icône rouge, pour ne pas la confondre.
      title: estDeveloppement() ? "Dossiers (développement)" : "Dossiers",
      defaultIcons: estDeveloppement() ? "icons/argos-dev.svg" : "icons/argos.svg",
    });
  } catch (e) {
    console.error("Argos : impossible de créer l'espace « Dossiers »", e);
  }
}

// ---------------------------------------------------------------------------
// Messageries web (Zulip…) : un onglet de Thunderbird sur le site, ouvert depuis l'arbre ou par un
// bouton de la barre des espaces. Argos n'envoie rien : l'onglet charge le site comme un navigateur
// (liens vers un autre site : navigateur habituel). Réglage local, hors sauvegardes.
// ---------------------------------------------------------------------------

const CLE_MESSAGERIES = "messageries";

async function lireMessageries(): Promise<Messagerie[]> {
  const v = await reglage(CLE_MESSAGERIES);
  return Array.isArray(v) ? (v as Messagerie[]) : [];
}

async function enregistrerMessageries(liste: Messagerie[]): Promise<Messagerie[]> {
  const propres: Messagerie[] = [];
  for (const m of liste) {
    const nom = m.nom.trim();
    if (!nom) throw new Error("Chaque messagerie a besoin d'un nom.");
    const a = verifierAdresseMessagerie(m.url);
    if ("erreur" in a) throw new Error(`${nom} : ${a.erreur}`);
    propres.push({ id: m.id || newId(), nom, url: a.url, icone: m.icone in ICONES_MESSAGERIES ? m.icone : ICONE_MESSAGERIE_DEFAUT, barre: !!m.barre });
  }
  await put("reglages", { cle: CLE_MESSAGERIES, valeur: propres });
  await synchroniserEspacesMessageries();
  return propres;
}

/** Boutons de la barre des espaces : un par messagerie qui le demande ; les autres sont retirés (avec leur onglet). */
async function synchroniserEspacesMessageries(): Promise<void> {
  try {
    const voulues = new Map((await lireMessageries()).filter((m) => m.barre).map((m) => [nomEspaceMessagerie(m.id), m]));
    const existants: { id: number; name: string }[] = await messenger.spaces.query({ isSelfOwned: true });
    for (const e of existants) {
      if (e.name.startsWith(PREFIXE_ESPACE_MESSAGERIE) && !voulues.has(e.name)) await messenger.spaces.remove(e.id);
    }
    for (const [nom, m] of voulues) {
      const bouton = {
        title: m.nom,
        defaultIcons: cheminIconeBarre(m.icone, "fonce"),
        themeIcons: [16, 32].map((size) => ({ size, dark: cheminIconeBarre(m.icone, "fonce"), light: cheminIconeBarre(m.icone, "clair") })),
      };
      const e = existants.find((x) => x.name === nom);
      if (e) await messenger.spaces.update(e.id, m.url, bouton);
      else await messenger.spaces.create(nom, m.url, bouton);
    }
  } catch (e) {
    console.error("Argos : boutons des messageries web", e);
  }
}

/** Onglets ouverts depuis l'arbre (messageries sans bouton), pour y revenir au lieu d'en ouvrir un autre. */
const ongletsMessageries = new Map<string, number>();

async function ouvrirMessagerie(id: string): Promise<void> {
  const m = (await lireMessageries()).find((x) => x.id === id);
  if (!m) throw new Error("Messagerie introuvable");
  if (m.barre) {
    const [e] = await messenger.spaces.query({ name: nomEspaceMessagerie(m.id), isSelfOwned: true });
    if (e) return void (await messenger.spaces.open(e.id));
  }
  const tabId = ongletsMessageries.get(m.id);
  if (tabId !== undefined) {
    const ok = await messenger.tabs.update(tabId, { active: true }).then(() => true, () => false);
    if (ok) return;
  }
  const tab = await messenger.tabs.create({ url: m.url });
  ongletsMessageries.set(m.id, tab.id);
}

messenger.tabs.onRemoved.addListener((tabId: number) => {
  for (const [id, t] of ongletsMessageries) if (t === tabId) ongletsMessageries.delete(id);
});

/** L'espace « Dossiers » de l'extension, s'il existe. */
async function notreEspace(): Promise<{ id: number } | undefined> {
  const espaces: { id: number }[] = await messenger.spaces.query({ name: SPACE_NAME, isSelfOwned: true });
  return espaces[0];
}

/** Injecte le bandeau en haut de chaque mail affiché. */
async function enregistrerBandeau(): Promise<void> {
  const script = { id: "argos-bandeau", js: ["banner.js"] };
  try {
    const existants = await messenger.scripting.messageDisplay.getRegisteredScripts();
    if (!existants.some((s: { id: string }) => s.id === script.id)) {
      await messenger.scripting.messageDisplay.registerScripts([script]);
    }
  } catch (e) {
    console.error("Argos : impossible d'enregistrer le bandeau", e);
  }
}

messenger.runtime.onInstalled.addListener((details: { reason: string; previousVersion?: string }) => {
  messenger.menus.create({
    id: MENU_RATTACHER,
    title: "Rattacher à un dossier…",
    contexts: ["message_list"],
  });
  // Installation neuve : l'onglet s'ouvre sur l'accueil (aucun domaine n'existe encore).
  if (details.reason === "install") {
    // Options en mode simple pour une installation neuve (réglage absent = expert : installations existantes).
    void demarrage
      .then(() => put("reglages", { cle: "modeOptions", valeur: "simple" }))
      .then(ouvrirOnglet).catch((e) => console.error("Argos : ouverture de l'accueil", e));
  }
  if (details.reason === "update" && details.previousVersion) {
    void noterMiseAJour(details.previousVersion).catch((e) => console.error("Argos : mise à jour", e));
  }
});

// Thunderbird a téléchargé une nouvelle version d'Argos. Sans réponse de notre part, il l'installe
// en rechargeant l'extension, ce qui fermerait les onglets d'Argos en cours d'usage : on la garde
// pour le prochain démarrage de Thunderbird (ou « Installer maintenant » dans Options),
// après une copie des données.
messenger.runtime.onUpdateAvailable.addListener((details: { version: string }) => {
  void preparerMiseAJour(details.version).catch((e) => console.error("Argos : mise à jour disponible", e));
});

/** Mails sélectionnés au clic droit, en attendant que la fenêtre de rattachement les lise. */
let selectionEnAttente: number[] = [];

// Clic droit dans la liste des mails : rattacher toute la sélection.
// La popup du bouton ne s'ouvre que sur un mail affiché : on ouvre la même page dans une
// petite fenêtre, en mode « sélection ».
messenger.menus.onClicked.addListener(async (info: { menuItemId: string; selectedMessages?: unknown }) => {
  if (info.menuItemId !== MENU_RATTACHER) return;
  const ids: number[] = [];
  await pourChaqueMessage<{ id: number }>(info.selectedMessages, async (m) => {
    ids.push(m.id);
  });
  if (!ids.length) return;
  selectionEnAttente = ids;
  await messenger.windows.create({
    url: messenger.runtime.getURL("popup.html?selection=1"),
    type: "popup",
    width: 420,
    height: 540,
  });
});

const demarrage = demarrer();

// ---------------------------------------------------------------------------
// Mails et conversations
// ---------------------------------------------------------------------------

/** Les fonctions de liste renvoient un tableau (MV2) ou un objet { messages } (MV3). */
function enTableau<T>(res: T[] | { messages: T[] } | null | undefined): T[] {
  if (!res) return [];
  return Array.isArray(res) ? res : res.messages ?? [];
}

function nettoyerId(id: string): string {
  return id.trim().replace(/^<|>$/g, "");
}

/** Message-ID cités par un mail déjà lu en entier. */
function idsDe(full: { headers?: Record<string, string[]> }): string[] {
  const h = full.headers ?? {};
  const brut = [...(h["references"] ?? []), ...(h["in-reply-to"] ?? [])].join(" ");
  return (brut.match(/<[^>]+>/g) ?? []).map(nettoyerId);
}

/** Mails détachés de leur conversation : Message-ID → id de la conversation quittée. */
async function mailsDetaches(): Promise<Map<string, string>> {
  const res = new Map<string, string>();
  for (const c of await getAll("conversations")) for (const id of c.detaches ?? []) res.set(id, c.id);
  return res;
}

/** Retrouve la conversation d'un mail : par son propre Message-ID, puis par son parent le plus proche. */
async function conversationDuMail(messageId: number, full?: { headers?: Record<string, string[]> }): Promise<Conversation | undefined> {
  const header = await messenger.messages.get(messageId);
  const propre = await findConversationByMessageId(header.headerMessageId);
  if (propre) return propre;
  const detaches = await mailsDetaches();
  const parents = parentsProches(full ?? (await messenger.messages.getFull(messageId)));
  // Lues une à une, dans l'ordre : on s'arrête au premier parent connu (ou détaché).
  const convs = new Map<string, Conversation | undefined>();
  for (const ref of parents) {
    const c = await findConversationByMessageId(ref);
    convs.set(ref, c);
    if (c || detaches.has(ref)) break;
  }
  return conversationDesParents(header.headerMessageId, parents, (id) => convs.get(id), detaches);
}

async function creerOuCompleterConversation(messageId: number): Promise<Conversation> {
  const header: EnteteMail = await messenger.messages.get(messageId);
  const full = await messenger.messages.getFull(messageId);
  const existante = await conversationDuMail(messageId, full);
  const detaches = await mailsDetaches();
  // Références gardées : pas celles d'une autre conversation (un fil coupé par un détachement) ni
  // un mail détaché resté hors dossier.
  const refs: string[] = [];
  for (const ref of idsDe(full)) {
    if (ref === header.headerMessageId || refs.includes(ref)) continue;
    const autre = await findConversationByMessageId(ref);
    if (autre ? autre.id === existante?.id : !detaches.has(ref)) refs.push(ref);
  }
  const date = new Date(header.date).toISOString();

  const compte = await cleDuCompte(header.folder?.accountId);
  if (existante) {
    if (compte && existante.comptes && !existante.comptes.includes(compte)) existante.comptes.push(compte);
    const ids = new Set([...existante.messageIds, header.headerMessageId, ...refs]);
    existante.messageIds = [...ids];
    if (date > existante.dernierMail) existante.dernierMail = date;
    // Conversation antérieure à l'annuaire : ses autres mails seront collectés à la consultation.
    if (existante.contactsVus) await collecterContacts(existante, header, full);
    await put("conversations", existante);
    return existante;
  }

  const conv: Conversation = {
    id: newId(),
    messageIdRacine: refs[0] ?? header.headerMessageId,
    messageIds: [...new Set([header.headerMessageId, ...refs])],
    sujet: header.subject,
    participants: [header.author, ...(header.recipients ?? [])],
    dernierMail: date,
    comptes: compte ? [compte] : [],
    contacts: [],
    // Vide (et non absent) : les mails déjà présents du fil seront collectés à la consultation.
    contactsVus: [],
  };
  await collecterContacts(conv, header, full);
  await put("conversations", conv);
  // Un mail détaché classé ailleurs : les réponses qu'il avait reçues le suivent.
  const quittee = detaches.get(header.headerMessageId);
  if (quittee) return (await rattraperDetaches(conv.id, quittee)) ?? conv;
  return conv;
}

/**
 * Après le classement ailleurs d'un mail détaché : les autres mails détachés de la même conversation
 * dont le parent le plus proche est maintenant dans `conversationId` la rejoignent.
 */
async function rattraperDetaches(conversationId: string, quitteeId: string): Promise<Conversation | undefined> {
  const quittee = await get("conversations", quitteeId);
  const mails = (await chercherMails(quittee?.detaches ?? []))
    .filter((m) => m !== undefined)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  for (const m of mails) {
    if (await findConversationByMessageId(m.headerMessageId)) continue;
    if ((await conversationDuMail(m.id))?.id === conversationId) await creerOuCompleterConversation(m.id);
  }
  return get("conversations", conversationId);
}

async function infoRattachement(messageId: number): Promise<InfoRattachement> {
  const conv = await conversationDuMail(messageId);
  if (!conv) return { rattachements: [] };
  const ratts = await getByIndex("rattachements", "conversationId", conv.id);
  const { headerMessageId } = await messenger.messages.get(messageId);
  // Détachable : un mail du fil (pas seulement cité), qui n'est pas celui qui l'ouvre.
  const detachable = ratts.length > 0 && conv.messageIds.includes(headerMessageId) && conv.messageIdRacine !== headerMessageId;
  return {
    ...(detachable ? { detachable: { headerMessageId } } : {}),
    rattachements: await Promise.all(
      ratts.map(async (r) => ({
        ...r,
        domaine: await get("domaines", r.domaineId),
        dossier: await get("dossiers", r.dossierId),
      })),
    ),
  };
}

/** Mail affiché dans un onglet donné (le premier, s'il y en a plusieurs). */
async function mailAffiche(tabId: number): Promise<number | undefined> {
  const res = await messenger.messageDisplay.getDisplayedMessages(tabId);
  return enTableau<{ id: number }>(res)[0]?.id;
}

// ---------------------------------------------------------------------------
// Vues de l'onglet
// ---------------------------------------------------------------------------

const JOUR_MS = 24 * 60 * 60 * 1000;

/** Complète des rattachements avec leur conversation, leur domaine et leur dossier. */
async function lignes(ratts: Rattachement[]): Promise<LigneConversation[]> {
  const res: LigneConversation[] = [];
  for (const r of ratts) {
    const lue = await get("conversations", r.conversationId);
    if (!lue) continue;
    const conversation = await assurerComptes(lue);
    res.push({
      ...r,
      conversation,
      domaine: await get("domaines", r.domaineId),
      dossier: await get("dossiers", r.dossierId),
    });
  }
  // Les plus récentes d'abord.
  return res.sort((a, b) => b.conversation.dernierMail.localeCompare(a.conversation.dernierMail));
}

/**
 * Conversation antérieure au suivi des comptes : ses comptes sont relevés une fois
 * (recherche de ses mails dans Thunderbird), puis enregistrés.
 */
async function assurerComptes(conv: Conversation): Promise<Conversation> {
  if (conv.comptes) return conv;
  const comptes = new Set<string>();
  for (const m of await chercherMails(conv.messageIds)) {
    const cle = await cleDuCompte(m?.folder?.accountId);
    if (cle) comptes.add(cle);
  }
  // Relue juste avant d'écrire : un mail a pu la compléter pendant la recherche.
  const aJour = (await get("conversations", conv.id)) ?? conv;
  aJour.comptes ??= [...comptes];
  await put("conversations", aJour);
  return aJour;
}

async function vueAujourdhui(): Promise<VueAujourdhui> {
  const reglages = await lireReglages();
  const delaiJours = reglages.delaiRelanceJours;
  const limite = new Date(Date.now() - delaiJours * JOUR_MS).toISOString();
  const tous = await getAll("rattachements");
  const tousDossiers = await getAll("dossiers");
  // Un rattachement à un dossier clos ne remonte plus.
  const dossiersClos = new Set(tousDossiers.filter((d) => d.etat === "clos" || d.etat === "archive").map((d) => d.id));
  const ouverts = tous.filter((r) => !dossiersClos.has(r.dossierId));
  const reglesEnPause = (await lireRegles())
    .filter((r) => !r.active && r.pauseAuto && !r.pauseAuto.vu)
    .map((r) => ({ id: r.id, nom: r.nom || "sans nom", corrections: r.pauseAuto!.corrections, le: r.pauseAuto!.le }));
  return {
    reglesEnPause,
    aTraiter: await lignes(ouverts.filter((r) => r.etat === "a_traiter")),
    // etatDepuis est remis à zéro quand une réponse arrive (elle repasse « À traiter ») et à chaque
    // envoi (relance), donc « en attente depuis plus de N jours » = « sans réponse ni relance depuis N jours ».
    relances: await lignes(ouverts.filter((r) => r.etat === "en_attente" && r.etatDepuis < limite)),
    delaiJours,
    echeances: await echeances(reglages.delaiEcheanceJours),
    delaiEcheanceJours: reglages.delaiEcheanceJours,
    rappelSauvegarde: (await rappelSauvegarde(reglages, tous.length)) ?? undefined,
    sauvegardeRecue: await sauvegardeAProposer().catch(() => undefined),
    classeesParRegle: await classeesAujourdhui(),
    rendezVousSupprimes: await rendezVousSupprimes().catch(() => []),
    // Jusqu'à demain compris (comme l'agenda) ; « Maintenant » ne compte que le jour et le retard.
    taches: (await tachesDesDossiers()).filter((t) => !t.tache.faiteLe && t.tache.echeance && t.tache.echeance <= jourLocalIso(new Date(Date.now() + JOUR_MS))),
    chiffres: await chiffresAujourdhui(ouverts, tous, tousDossiers),
  };
}

/** Chiffres d'Aujourd'hui : en attente, et la semaine en cours (mêmes sources que les Statistiques). */
async function chiffresAujourdhui(ouverts: Rattachement[], tous: Rattachement[], dossiers: Dossier[]): Promise<VueAujourdhui["chiffres"]> {
  const lundi = lundiDe(new Date());
  const cetteSemaine = (iso: string | undefined) => !!iso && lundiDe(new Date(iso.length === 10 ? `${iso}T12:00` : iso)) === lundi;
  const semaine = { classees: 0, faites: 0, tachesFaites: 0, deplacements: 0, km: 0 };
  for (const e of await lireJournal()) if (e.type === "classement" && cetteSemaine(e.le)) semaine.classees++;
  for (const r of tous) if (r.etat === "fait" && cetteSemaine(r.etatDepuis)) semaine.faites++;
  for (const d of dossiers) {
    for (const t of d.taches ?? []) if (cetteSemaine(t.faiteLe)) semaine.tachesFaites++;
    for (const dep of d.deplacements ?? []) {
      if (!cetteSemaine(dep.date)) continue;
      semaine.deplacements++;
      semaine.km += dep.km ?? 0;
    }
  }
  return { enAttente: ouverts.filter((r) => r.etat === "en_attente").length, semaine };
}

/**
 * Rappel d'exporter une sauvegarde : une désinstallation d'Argos efface sa base (et les copies
 * automatiques, qui y sont). Rien à rappeler sans rattachement, ni pendant un report (« Plus tard »).
 */
async function rappelSauvegarde(reglages: Reglages, rattachements: number): Promise<{ derniere: string } | null> {
  if (!reglages.rappelSauvegardeJours || !rattachements) return null;
  const reporte = await reglage("rappelSauvegardeReporte");
  if (typeof reporte === "string" && reporte > new Date().toISOString()) return null;
  const derniere = reglages.derniereSauvegarde;
  const limite = new Date(Date.now() - reglages.rappelSauvegardeJours * JOUR_MS).toISOString();
  return !derniere || derniere < limite ? { derniere } : null;
}

/**
 * Dates des champs « échéance » des dossiers non clos, de `delai` jours avant à `delai` jours
 * après (dépassées) : une date n'a pas d'état « fait », elle sort donc d'elle-même de la vue.
 */
/** Une échéance dépassée reste dans Aujourd'hui au plus ce nombre de jours (ou le délai réglé, s'il est plus long). */
const ECHEANCE_DEPASSEE_MAX_JOURS = 30;

async function echeances(delai: number): Promise<LigneEcheance[]> {
  const domaines = new Map((await getAll("domaines")).map((d) => [d.id, d]));
  const maintenant = new Date();
  const aujourdhui = Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  const res: LigneEcheance[] = [];
  for (const dossier of await getAll("dossiers")) {
    const domaine = domaines.get(dossier.domaineId);
    if (!domaine || dossier.etat === "clos" || dossier.etat === "archive") continue;
    for (const c of domaine.champs.filter((x) => x.type === "date" && x.echeance && !x.masque)) {
      // Champ caché dans ce dossier : sa date y serait introuvable.
      if (dossier.champsMasques?.includes(c.id)) continue;
      const date = dossier.valeurs[c.id] ?? "";
      const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) continue;
      const jours = Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - aujourdhui) / JOUR_MS);
      // À venir : dans le délai. Dépassée : jusqu'à « Faite » (ou la clôture du dossier), au plus
      // ECHEANCE_DEPASSEE_MAX_JOURS (les très anciennes ne reviennent pas toutes d'un coup).
      if (jours > delai || jours < -Math.max(delai, ECHEANCE_DEPASSEE_MAX_JOURS) || echeanceFaite(dossier, c.id, date) !== null) continue;
      res.push({ dossier, domaine, champ: c.label, champId: c.id, date, jours });
    }
  }
  return res.sort((a, b) => a.date.localeCompare(b.date) || a.dossier.nom.localeCompare(b.dossier.nom, "fr"));
}

/**
 * Ouvre dans un onglet le mail le plus récent d'une conversation.
 * Les mails sont retrouvés par leur Message-ID (l'id numérique ne vaut que pour la session).
 * Renvoie false si aucun mail de la conversation n'est trouvé (supprimé, compte retiré…).
 */
async function ouvrirConversation(conversationId: string): Promise<boolean> {
  const conv = await get("conversations", conversationId);
  if (!conv) return false;
  const trouves = (await chercherMails(conv.messageIds)).filter((m) => m !== undefined);
  if (!trouves.length) return false;
  const recent = trouves.reduce((a, b) => (new Date(b.date) > new Date(a.date) ? b : a));
  await messenger.messageDisplay.open({ messageId: recent.id, location: "tab", active: true });
  return true;
}

interface EnteteMail {
  id: number;
  headerMessageId: string;
  /** Dossier du mail (présent avec la permission accountsRead). */
  folder?: { accountId?: string; path?: string; specialUse?: string[] };
  /** Lu dans Thunderbird. */
  read?: boolean;
  author: string;
  date: string | number;
  subject: string;
  recipients?: string[];
  ccList?: string[];
}

/**
 * Retrouve des mails dans Thunderbird par leur Message-ID (recherches en parallèle).
 * undefined pour un Message-ID introuvable. Si un mail existe en plusieurs exemplaires
 * (copie dans deux dossiers), le premier trouvé suffit.
 */
async function chercherMails(headerMessageIds: string[]): Promise<(EnteteMail | undefined)[]> {
  return Promise.all(
    headerMessageIds.map(async (headerMessageId) => {
      try {
        return enTableau<EnteteMail>(await messenger.messages.query({ headerMessageId }))[0];
      } catch (e) {
        console.debug("Argos : recherche du mail impossible", headerMessageId, e);
        return undefined;
      }
    }),
  );
}

/**
 * Le mail du fil auquel celui-ci répond : In-Reply-To s'il est dans le fil, sinon l'identifiant de
 * References le plus proche (de la fin vers le début) qui est dans le fil. Le webmail académique
 * place souvent un brouillon dans In-Reply-To : d'où le repli sur References.
 */
async function parentDansLeFil(m: EnteteMail, ids: Set<string>): Promise<string | undefined> {
  try {
    const h = (await messenger.messages.getFull(m.id)).headers ?? {};
    const extraire = (v?: string[]) => (v ?? []).join(" ").match(/<[^>]+>/g)?.map(nettoyerId) ?? [];
    const candidats = [...extraire(h["in-reply-to"]), ...extraire(h["references"]).reverse()];
    return candidats.find((id) => id !== m.headerMessageId && ids.has(id));
  } catch (e) {
    console.warn("Argos : en-têtes illisibles", m.headerMessageId, e);
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Annuler (toasts de l'onglet) : photo des conversations touchées avant et après une action ;
// « Annuler » remet la photo d'avant, seulement si rien n'a changé depuis (nouveau mail, autre action).
// Gardé en mémoire quelques minutes : l'arrière-plan peut être déchargé, l'annulation est alors refusée.
// ---------------------------------------------------------------------------

interface PhotoConversation {
  conv?: Conversation;
  ratts: Rattachement[];
}
type Photo = Map<string, PhotoConversation>;

async function photographier(conversationIds: Iterable<string>): Promise<Photo> {
  const photo: Photo = new Map();
  for (const id of new Set(conversationIds)) {
    photo.set(id, { conv: await get("conversations", id), ratts: await getByIndex("rattachements", "conversationId", id) });
  }
  return photo;
}

/** Ce qui compte pour savoir si « rien n'a changé » (pas les interlocuteurs, recomptés à la consultation). */
function signaturePhoto(photo: Photo): string {
  return JSON.stringify(
    [...photo.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, { conv, ratts }]) => [
        id,
        conv ? [conv.messageIds, conv.detaches ?? []] : null,
        ratts.map((r) => [r.id, r.dossierId, r.etat, r.etatDepuis]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      ]),
  );
}

async function remettrePhoto(photo: Photo): Promise<void> {
  for (const [id, { conv, ratts }] of photo) {
    for (const r of await getByIndex("rattachements", "conversationId", id)) {
      if (!ratts.some((x) => x.id === r.id)) await remove("rattachements", r.id);
    }
    if (conv) await put("conversations", conv);
    else await remove("conversations", id);
    for (const r of ratts) await put("rattachements", r);
  }
}

interface SuitesAnnulation {
  /** Corrections notées (apprentissage) à oublier. */
  corrections?: { conversationId: string; dossierId: string }[];
  /** Règles mises en pause par l'action, à réactiver. */
  reglesPausees?: string[];
  /** Classements notés au journal depuis cette date, pour ces conversations, à retirer. */
  classementsDepuis?: string;
  /** Mails détachés à classer : à remettre tels quels (valeur) ou à retirer (null). */
  detachesAClasser?: Record<string, DetachesAClasser[string] | null>;
  /** Dossiers créés par l'action : supprimés s'ils sont restés vides. */
  dossiersCrees?: string[];
  /** Associations des dossiers Thunderbird à remettre telles quelles. */
  correspondancesTb?: CorrespondanceTb[];
}

const DUREE_ANNULATION_MS = 5 * 60 * 1000;
const annulations = new Map<string, { expire: number; annuler: () => Promise<ResultatAnnulation> }>();

/** Enregistre de quoi défaire une action ; renvoie le jeton que la page passera à « annuler ». */
function annulable(avant: Photo, apres: Photo, suites: SuitesAnnulation = {}): string {
  const maintenant = Date.now();
  for (const [j, a] of annulations) if (a.expire < maintenant) annulations.delete(j);
  const jeton = newId();
  const attendu = signaturePhoto(apres);
  annulations.set(jeton, {
    expire: maintenant + DUREE_ANNULATION_MS,
    annuler: async () => {
      if (signaturePhoto(await photographier(apres.keys())) !== attendu) {
        return { ok: false, message: "Rien n'a été annulé : ces conversations ont changé depuis (nouveau mail ou autre action)." };
      }
      await remettrePhoto(avant);
      const ids = new Set(avant.keys());
      if (suites.corrections?.length || suites.classementsDepuis) {
        await modifierJournal((j) => {
          for (const c of suites.corrections ?? []) demarquerCorrection(j, c.conversationId, c.dossierId);
          if (suites.classementsDepuis) {
            const depuis = suites.classementsDepuis;
            for (let i = j.length - 1; i >= 0; i--) {
              const e = j[i];
              if (e.type === "classement" && e.le >= depuis && e.conversationId && ids.has(e.conversationId)) j.splice(i, 1);
            }
          }
        }).catch(console.warn);
      }
      if (suites.reglesPausees?.length) {
        const regles = await lireRegles();
        for (const r of regles) {
          if (!suites.reglesPausees.includes(r.id)) continue;
          r.active = true;
          delete r.pauseAuto;
        }
        await ecrireRegles(regles);
        reglesModifiees();
      }
      if (suites.detachesAClasser) {
        const d = await lireDetachesAClasser();
        for (const [id, v] of Object.entries(suites.detachesAClasser)) {
          if (v) d[id] = v;
          else delete d[id];
        }
        await ecrireDetachesAClasser(d);
      }
      if (suites.correspondancesTb) await ecrireCorrespondancesTb(suites.correspondancesTb);
      for (const id of suites.dossiersCrees ?? []) {
        const d = await get("dossiers", id);
        if (!d || (await getByIndex("rattachements", "dossierId", id)).length || d.notes || d.taches?.length) continue;
        await remove("dossiers", id);
      }
      annoncerMailsArrives();
      rafraichirBandeaux();
      return { ok: true, message: "C'est annulé." };
    },
  });
  return jeton;
}

// ---------------------------------------------------------------------------
// Détacher un mail de sa conversation (quelqu'un a répondu à un vieux mail pour parler d'autre chose)
// ---------------------------------------------------------------------------

/** Le mail et les réponses qu'il a reçues dans le fil (de parent en parent), sans rien changer. */
async function preparerDetachement(headerMessageId: string): Promise<Detachement | null> {
  const conv = await findConversationByMessageId(headerMessageId);
  if (!conv) return null;
  const presents = (await chercherMails(conv.messageIds)).filter((m) => m !== undefined);
  const ids = new Set(presents.map((m) => m.headerMessageId));
  if (!ids.has(headerMessageId)) return null;
  const parents = await Promise.all(presents.map((m) => parentDansLeFil(m, ids)));
  const enfants = new Map<string, string[]>();
  presents.forEach((m, i) => {
    const p = parents[i];
    if (p) enfants.set(p, [...(enfants.get(p) ?? []), m.headerMessageId]);
  });
  const choisis = new Set([headerMessageId]);
  const pile = [headerMessageId];
  while (pile.length) {
    for (const e of enfants.get(pile.pop()!) ?? []) {
      if (choisis.has(e)) continue;
      choisis.add(e);
      pile.push(e);
    }
  }
  const moi = await adressesUtilisateur();
  const mails = presents
    .filter((m) => choisis.has(m.headerMessageId))
    .map((m) => ({
      headerMessageId: m.headerMessageId,
      auteur: m.author,
      date: new Date(m.date).toISOString(),
      sujet: m.subject,
      deMoi: moi.has(adresseDe(m.author)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { conversationId: conv.id, sujet: conv.sujet, mails, toutLeFil: mails.length >= presents.length };
}

/**
 * Retire ces mails de la conversation et les retient comme détachés : ni eux ni leurs réponses n'y
 * reviennent. L'état que l'un d'eux avait changé (suivi automatique) est rendu, sauf s'il a été
 * choisi à la main depuis. Les interlocuteurs sont recomptés à la prochaine consultation.
 */
async function detacherMails(conversationId: string, headerMessageIds: string[]): Promise<BilanDetachement> {
  const conv = await get("conversations", conversationId);
  if (!conv) throw new Error("Conversation introuvable.");
  const partants = new Set(headerMessageIds.filter((id) => conv.messageIds.includes(id)));
  if (!partants.size) return { mails: 0, etatsRendus: 0 };
  const restants = conv.messageIds.filter((id) => !partants.has(id));
  const presents = (await chercherMails(restants)).filter((m) => m !== undefined);
  if (!presents.length) throw new Error("Ce sont tous les mails de la conversation : retirez-la plutôt de son dossier (×).");

  conv.messageIds = restants;
  conv.detaches = [...new Set([...(conv.detaches ?? []), ...partants])];
  if (partants.has(conv.messageIdRacine)) conv.messageIdRacine = presents[0].headerMessageId;
  conv.dernierMail = presents.map((m) => new Date(m.date).toISOString()).sort().at(-1)!;
  const comptes = await Promise.all(presents.map((m) => cleDuCompte(m.folder?.accountId)));
  conv.comptes = [...new Set(comptes.filter((c): c is string => !!c))];
  conv.contacts = [];
  conv.contactsVus = [];
  await put("conversations", conv);
  // Dans « À classer » tant qu'ils ne sont pas classés (même anciens, même hors réception).
  const aClasser = await lireDetachesAClasser();
  const le = new Date().toISOString();
  for (const id of partants) aClasser[id] = { le };
  await ecrireDetachesAClasser(aClasser);

  let etatsRendus = 0;
  let etatRendu: Rattachement["etat"] | undefined;
  for (const r of await getByIndex("rattachements", "conversationId", conv.id)) {
    const apres = etatApresDetachement(r, partants);
    if (!apres.change) continue;
    r.etat = apres.etat;
    r.etatDepuis = apres.etatDepuis;
    if (apres.suiviAuto.length) r.suiviAuto = apres.suiviAuto;
    else delete r.suiviAuto;
    await put("rattachements", r);
    if (apres.rendu) {
      etatsRendus++;
      etatRendu ??= apres.etat;
    }
  }
  console.info(`Argos : ${partants.size} mail(s) détaché(s) de « ${conv.sujet} »`);
  return { mails: partants.size, etatsRendus, ...(etatRendu ? { etatRendu } : {}) };
}

/** Les mails d'une conversation, du plus ancien au plus récent. */
async function filDeConversation(conversationId: string): Promise<FilConversation> {
  const conv = await get("conversations", conversationId);
  if (!conv) return { mails: [], introuvables: 0 };
  const trouves = await chercherMails(conv.messageIds);
  const moi = await adressesUtilisateur();
  const presents = trouves.filter((m) => m !== undefined);
  const apercus = await Promise.all(presents.map(apercuDuMail));
  const ids = new Set(presents.map((m) => m.headerMessageId));
  const parents = await Promise.all(presents.map((m) => parentDansLeFil(m, ids)));
  const comptes = await Promise.all(presents.map((m) => cleDuCompte(m.folder?.accountId)));
  const mails = presents
    .map((m, i) => ({
      headerMessageId: m.headerMessageId,
      auteur: m.author,
      date: new Date(m.date).toISOString(),
      sujet: m.subject,
      deMoi: moi.has(adresseDe(m.author)),
      apercu: apercus[i],
      parent: parents[i],
      ...(comptes[i] ? { compte: comptes[i] } : {}),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { mails, introuvables: trouves.length - mails.length };
}

// ---------------------------------------------------------------------------
// Aperçu du texte d'un mail (lecture seule)
// ---------------------------------------------------------------------------

const LONGUEUR_APERCU = 220;
/** Aperçus déjà calculés pendant la session, par Message-ID (un mail ne change pas). */
const apercus = new Map<string, string>();

async function apercuDuMail(m: EnteteMail): Promise<string> {
  const connu = apercus.get(m.headerMessageId);
  if (connu !== undefined) return connu;
  let texte = "";
  try {
    const parts: { contentType: string; content: string }[] = await messenger.messages.listInlineTextParts(m.id);
    const brut = parts.find((p) => p.contentType === "text/plain");
    const html = parts.find((p) => p.contentType === "text/html");
    texte = brut ? brut.content : html ? texteDuHtml(html.content) : "";
  } catch (e) {
    console.debug("Argos : aperçu impossible", m.headerMessageId, e);
  }
  const apercu = resumer(sansCitations(texte));
  apercus.set(m.headerMessageId, apercu);
  return apercu;
}

/**
 * HTML → texte, sans rien exécuter ni charger : DOMParser crée un document inerte.
 * (messengerUtilities.convertToPlainText n'existe qu'à partir de TB 137.)
 */
function texteDuHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  // Les blocs cités (réponses précédentes) et les éléments non textuels ne font pas partie de l'aperçu.
  doc.querySelectorAll("blockquote, style, script, head, title").forEach((e) => e.remove());
  doc.querySelectorAll("br, p, div, li, tr, h1, h2, h3").forEach((e) => e.append("\n"));
  return doc.body?.textContent ?? "";
}

/** Garde le texte propre au mail : s'arrête à la citation du message précédent ou à la signature. */
function sansCitations(texte: string): string {
  const garde: string[] = [];
  for (const ligne of texte.split(/\r?\n/)) {
    const l = ligne.trim();
    if (l.startsWith(">")) continue;
    if (l === "--" || l === "-- ") break; // signature
    if (/^(le|on)\s.+(a écrit|wrote)\s*:?$/i.test(l)) break;
    if (/^-{2,}\s*(original message|message d'origine|message original|forwarded message|message transféré)/i.test(l)) {
      // Un transfert sans commentaire : on montre le début du message transféré.
      if (garde.join("").trim()) break;
      continue;
    }
    // En-tête de citation à la Outlook (« De : … ») après un texte propre.
    if (/^(de|from)\s*:/i.test(l) && garde.join("").trim()) break;
    garde.push(l);
  }
  return garde.join(" ");
}

function resumer(texte: string): string {
  const t = texte.replace(/\s+/g, " ").trim();
  return t.length > LONGUEUR_APERCU ? `${t.slice(0, LONGUEUR_APERCU).trimEnd()}…` : t;
}

/** HTML → texte en gardant les citations, marquées « > » comme dans un mail en texte brut. */
function texteCompletDuHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style, script, head, title").forEach((e) => e.remove());
  doc.querySelectorAll("br, p, div, li, tr, h1, h2, h3, h4").forEach((e) => e.append("\n"));
  const lignes = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? "";
    if (!(n instanceof Element)) return "";
    if (n.tagName === "BLOCKQUOTE") {
      const dedans = [...n.childNodes].map((c) => lignes(c)).join("");
      return "\n" + dedans.split("\n").map((l) => "> " + l).join("\n") + "\n";
    }
    return [...n.childNodes].map((c) => lignes(c)).join("");
  };
  return doc.body ? lignes(doc.body) : "";
}

/** Sépare le texte propre au mail des messages cités qui suivent. */
function separerCitation(texte: string): { texte: string; cite: string } {
  const toutes = texte.replace(/\r\n?/g, "\n").split("\n");
  let propre = 0;
  const coupe = toutes.findIndex((ligne, i) => {
    const l = ligne.trim();
    if (l && !l.startsWith(">")) propre++;
    if (l.startsWith(">")) return true;
    if (/^(le|on)\s.+(a écrit|wrote)\s*:?$/i.test(l)) return true;
    if (/^-{2,}\s*(original message|message d'origine|message original|forwarded message|message transféré)/i.test(l))
      return i > 0;
    return /^(de|from)\s*:/i.test(l) && propre > 1;
  });
  const nettoyer = (ls: string[]) => ls.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (coupe < 0) return { texte: nettoyer(toutes), cite: "" };
  return { texte: nettoyer(toutes.slice(0, coupe)), cite: nettoyer(toutes.slice(coupe)) };
}

/** Le mail complet, en texte, sans rien charger depuis l'extérieur (DOMParser : document inerte). */
async function contenuDuMail(headerMessageId: string): Promise<ContenuMail | null> {
  const [m] = await chercherMails([headerMessageId]);
  if (!m) return null;
  let brut = "";
  let images = 0;
  try {
    const parts: { contentType: string; content: string }[] = await messenger.messages.listInlineTextParts(m.id);
    const texte = parts.find((p) => p.contentType === "text/plain");
    const html = parts.find((p) => p.contentType === "text/html");
    if (html) images = (html.content.match(/<img\b/gi) ?? []).length;
    brut = texte ? texte.content : html ? texteCompletDuHtml(html.content) : "";
  } catch (e) {
    console.warn("Argos : contenu illisible", headerMessageId, e);
  }
  let piecesJointes: ContenuMail["piecesJointes"] = [];
  try {
    const pj: { name: string; size: number }[] = await messenger.messages.listAttachments(m.id);
    piecesJointes = pj.map((p) => ({ nom: p.name, taille: p.size }));
  } catch (e) {
    console.debug("Argos : pièces jointes illisibles", headerMessageId, e);
  }
  const { texte, cite } = separerCitation(brut);
  return {
    de: m.author,
    a: m.recipients ?? [],
    cc: m.ccList ?? [],
    date: new Date(m.date).toISOString(),
    texte,
    cite,
    piecesJointes,
    images,
  };
}

async function ouvrirMail(headerMessageId: string): Promise<boolean> {
  const [m] = await chercherMails([headerMessageId]);
  if (!m) return false;
  await messenger.messageDisplay.open({ messageId: m.id, location: "tab", active: true });
  return true;
}

// ---------------------------------------------------------------------------
// Suivi automatique des conversations
//
// - Mail reçu dans une conversation suivie : il la rejoint, et la conversation
//   repasse « À traiter », quel que soit son état (même « Fait » : un mail de plus
//   mérite d'être regardé).
// - Mail envoyé par l'utilisateur dans une conversation suivie : il la rejoint, et
//   « À traiter » / « Pour info » passent « En attente » (la relance démarre).
//   « Fait » reste « Fait » (un « merci » ne rouvre pas le dossier).
// Les envois sont repérés dans les dossiers « Envoyés » (folders.onFolderInfoChanged),
// sans la permission « compose ».
// ---------------------------------------------------------------------------

/** Adresses de l'utilisateur (toutes ses identités), relues à chaque démarrage. */
let mesAdresses: Promise<Set<string>> | null = null;

function adressesUtilisateur(): Promise<Set<string>> {
  mesAdresses ??= messenger.identities
    .list()
    .then((ids: { email?: string }[]) => new Set(ids.flatMap((i) => (i.email ? [i.email.toLowerCase()] : []))));
  return mesAdresses!;
}

/** « Nom <adresse> » → « adresse », en minuscules. */
function adresseDe(auteur: string): string {
  const m = auteur.match(/<([^>]+)>/);
  return (m ? m[1] : auteur).trim().toLowerCase();
}

/**
 * Fait suivre un mail à sa conversation (s'il en a une) et met à jour l'état des rattachements.
 * Rejouer sur le même mail ne change rien : un état choisi après la date du mail est respecté.
 */
async function suivreMail(messageId: number, envoyeParMoi: boolean): Promise<boolean> {
  const conv = await conversationDuMail(messageId);
  if (!conv) return false;
  // Seulement dans des dossiers archivés : plus suivie (une relance arrive dans « À classer »).
  const archives = await dossiersArchives();
  if ((await getByIndex("rattachements", "conversationId", conv.id)).every((r) => archives.has(r.dossierId))) return false;
  await creerOuCompleterConversation(messageId);
  const header = await messenger.messages.get(messageId);
  const dateMail = new Date(header.date).toISOString();
  // Daté du mail (jamais dans le futur), pas de maintenant : en rattrapant un mail reçu puis la
  // réponse envoyée, la réponse doit encore compter.
  const maintenant = new Date().toISOString();
  const depuis = dateMail < maintenant ? dateMail : maintenant;

  for (const r of await getByIndex("rattachements", "conversationId", conv.id)) {
    if (r.etatDepuis >= dateMail || archives.has(r.dossierId)) continue;
    let nouvel = r.etat;
    if (!envoyeParMoi) nouvel = "a_traiter";
    else if (r.etat === "a_traiter" || r.etat === "pour_info") nouvel = "en_attente";
    // Un envoi dans une conversation déjà En attente (une relance) : l'attente repart de cet envoi.
    const relance = envoyeParMoi && r.etat === "en_attente";
    if (nouvel === r.etat && !relance) continue;
    // Retenu pour « Détacher ce mail… », qui rend l'état d'avant.
    r.suiviAuto = [
      ...(r.suiviAuto ?? []),
      { messageId: header.headerMessageId, etat: r.etat, etatDepuis: r.etatDepuis, depuis, ...(relance ? { relance: true as const } : {}) },
    ].slice(-10);
    r.etat = nouvel;
    r.etatDepuis = depuis;
    await put("rattachements", r);
  }
  return true;
}

/** Dossiers archivés : ni affichés, ni suivis, ni proposés. */
async function dossiersArchives(): Promise<Set<string>> {
  return new Set((await getAll("dossiers")).filter((d) => d.etat === "archive").map((d) => d.id));
}

/** Parcourt une liste de messages (MV3 : pages successives). */
async function pourChaqueMessage<T>(liste: unknown, action: (m: T) => Promise<void>): Promise<void> {
  let page: any = liste;
  while (page) {
    for (const m of enTableau<T>(page)) {
      try {
        await action(m);
      } catch (e) {
        console.error("Argos : suivi d'un mail", e);
      }
    }
    page = page.id ? await messenger.messages.continueList(page.id) : null;
  }
}

// Mails reçus (boîtes de réception et dossiers normaux).
messenger.messages.onNewMailReceived.addListener(async (_folder: unknown, liste: unknown) => {
  await donneesPretes;
  const moi = await adressesUtilisateur();
  const sauvegardes: EnteteMail[] = [];
  await pourChaqueMessage<EnteteMail>(liste, async (m) => {
    // Sauvegarde envoyée par mail : ni suivie, ni classée (proposée dans Aujourd'hui si elle vient d'ailleurs).
    if (estMailSauvegarde(m)) {
      sauvegardes.push(m);
      return;
    }
    // Un mail de soi-même arrivé en réception (copie, liste de diffusion) compte comme un envoi.
    if (await suivreMail(m.id, moi.has(adresseDe(m.author)))) {
      // Arrivé dans un dossier Thunderbird associé : aussi dans son dossier d'Argos.
      await suivreDossierTb(m);
      return;
    }
    if (await suivreDossierTb(m)) return;
    // Pas d'une conversation suivie : une règle « classer » peut le rattacher.
    await appliquerRegles(m);
  });
  if (sauvegardes.length) await sauvegardesArrivees(sauvegardes).catch((e) => console.error("Argos : sauvegarde reçue", e));
  annoncerMailsArrives();
});

// Un mail lu ou remis non lu dans Thunderbird : « À classer » met en avant les non lus.
let minuteurLu: ReturnType<typeof setTimeout> | undefined;
messenger.messages.onUpdated.addListener((_m: unknown, change: { read?: boolean }) => {
  if (change?.read === undefined) return;
  clearTimeout(minuteurLu);
  minuteurLu = setTimeout(annoncerMailsArrives, 2000);
});

/**
 * Classements automatiques (règle « classer », dossier Thunderbird associé), annoncés à l'onglet
 * (toast) s'il est ouvert : regroupés sur un court délai, un seul toast par arrivée de mails.
 * Pas pendant un import depuis les dossiers Thunderbird (il a son propre bilan).
 */
const classementsAuto = new Map<string, Set<string>>(); // dossier → conversations
let minuteurClassementsAuto: ReturnType<typeof setTimeout> | undefined;

function annoncerClassementAuto(dossierId: string, conversationId: string): void {
  if (importTbEnCours) return;
  classementsAuto.set(dossierId, (classementsAuto.get(dossierId) ?? new Set()).add(conversationId));
  clearTimeout(minuteurClassementsAuto);
  minuteurClassementsAuto = setTimeout(() => {
    const parDossier = [...classementsAuto].map(([id, convs]) => ({ dossierId: id, conversations: convs.size }));
    classementsAuto.clear();
    void messenger.runtime.sendMessage({ type: "avis:classementsAuto", parDossier } satisfies Avis).catch(() => {});
  }, 1500);
}

/** Prévient l'onglet « Mes dossiers » (s'il est ouvert) que des mails sont arrivés ou partis. */
function annoncerMailsArrives(): void {
  void messenger.runtime.sendMessage({ type: "avis:mailsArrives" } satisfies Avis).catch(() => {});
}

// Mails envoyés : on regarde les nouveaux messages des dossiers « Envoyés ».
const DEMARRAGE = Date.now();
/** Par dossier Envoyés : date à partir de laquelle chercher les nouveaux messages. */
const envoyesDepuis = new Map<string, number>();
/** Message-ID déjà traités pendant cette session. */
const envoyesTraites = new Set<string>();

async function verifierEnvoyes(folderId: string): Promise<void> {
  const debut = Date.now();
  // Marge de quelques minutes : la date d'un mail est celle de sa rédaction/envoi.
  const depuis = envoyesDepuis.get(folderId) ?? DEMARRAGE - 10 * 60 * 1000;
  envoyesDepuis.set(folderId, debut - 2 * 60 * 1000);
  const liste = await messenger.messages.query({ folderId, fromDate: new Date(depuis) });
  let nouveaux = 0;
  await pourChaqueMessage<{ id: number; headerMessageId: string; subject?: string }>(liste, async (m) => {
    if (envoyesTraites.has(m.headerMessageId) || estMailSauvegarde(m)) return;
    envoyesTraites.add(m.headerMessageId);
    nouveaux++;
    // Un envoi hors des conversations suivies : une règle « classer » peut le rattacher.
    if (!(await suivreMail(m.id, true))) await appliquerRegles(m as unknown as EnteteMail);
  });
  if (nouveaux) annoncerMailsArrives();
}

messenger.folders.onFolderInfoChanged.addListener((folder: { id: string; specialUse?: string[] }) => {
  if (!folder.specialUse?.includes("sent")) return;
  donneesPretes
    .then(() => verifierEnvoyes(folder.id)).catch((e) => console.error("Argos : suivi des envois", e));
});

// ---------------------------------------------------------------------------
// Comptes de Thunderbird : suivi dans « À classer », nom court et couleur des pastilles
// (réglage « comptes » : id de compte → réglages ; un compte absent a les valeurs par défaut)
// ---------------------------------------------------------------------------

const CLE_COMPTES = "comptes";

interface ReglageCompte {
  suivi?: boolean;
  nom?: string;
  couleur?: string;
}

/** Couleurs par défaut des comptes, dans l'ordre de Thunderbird (données, comme les couleurs des domaines). */
const COULEURS_COMPTES = ["#0250bb", "#8a4b00", "#1a7f37", "#6b3fa0", "#b2001f", "#00707a"];

/** Nom court proposé : « Académie », « Université », sinon le nom du compte dans Thunderbird. */
function nomCourtParDefaut(nom: string, adresses: string[]): string {
  const a = adresses[0] ?? nom;
  if (/@ac-[a-z-]+\.fr$/i.test(a)) return "Académie";
  if (/@(etu\.)?univ-[a-z-]+\.fr$/i.test(a)) return "Université";
  return nom;
}

interface CompteThunderbird {
  id: string;
  name: string;
  type: string;
  identities?: { email?: string }[];
}

async function comptesThunderbird(): Promise<CompteThunderbird[]> {
  const liste: CompteThunderbird[] = await messenger.accounts.list(false);
  // Dossiers locaux, flux RSS, groupes de discussion : pas des boîtes aux lettres.
  return liste.filter((c) => !["none", "local", "rss", "nntp", "im"].includes(c.type));
}

/**
 * Clé d'un compte dans les données d'Argos : l'adresse de sa première identité, pas son id
 * Thunderbird (« account1 »), qui désigne un autre compte sur un autre ordinateur (export / import).
 */
function cleCompte(c: CompteThunderbird): string {
  return c.identities?.find((x) => x.email)?.email?.toLowerCase() ?? c.name.toLowerCase();
}

/** Id Thunderbird → clé du compte, relu si les comptes changent. */
let clesLues: Promise<Map<string, string>> | null = null;
function clesDesComptes(): Promise<Map<string, string>> {
  clesLues ??= comptesThunderbird().then((l) => new Map(l.map((c) => [c.id, cleCompte(c)])));
  clesLues.catch(() => (clesLues = null));
  return clesLues;
}
for (const ev of ["onCreated", "onUpdated", "onDeleted"]) {
  messenger.accounts[ev].addListener(() => {
    clesLues = null;
    mesAdresses = null;
  });
}

async function cleDuCompte(accountId: string | undefined): Promise<string | undefined> {
  return accountId ? (await clesDesComptes()).get(accountId) : undefined;
}

async function listerComptes(): Promise<CompteArgos[]> {
  const reglages = ((await reglage(CLE_COMPTES)) ?? {}) as Record<string, ReglageCompte>;
  const defaut = await messenger.accounts.getDefault(false).catch(() => undefined);
  const comptes = await comptesThunderbird();
  return comptes.map((c, i) => {
    const r = reglages[cleCompte(c)] ?? {};
    const adresses = (c.identities ?? []).flatMap((x) => (x.email ? [x.email.toLowerCase()] : []));
    return {
      id: cleCompte(c),
      nomThunderbird: c.name,
      adresses,
      suivi: r.suivi ?? true,
      nom: r.nom || nomCourtParDefaut(c.name, adresses),
      couleur: r.couleur ?? COULEURS_COMPTES[i % COULEURS_COMPTES.length],
      parDefaut: defaut?.id === c.id,
    };
  });
}

// ---------------------------------------------------------------------------
// Documents d'un dossier : les pièces jointes des mails de ses conversations
//
// Relues dans Thunderbird (rien n'est stocké) ; la liste d'un mail est gardée en mémoire pour la
// session. Les exemplaires identiques (même nom, même taille) sont regroupés sur le plus ancien.
// ---------------------------------------------------------------------------

interface PieceJointe {
  name: string;
  size: number;
  contentType: string;
  partName: string;
  /** Thunderbird 128 et plus : présent pour une image insérée dans le texte du mail. */
  contentId?: string;
  /** Thunderbird 135 et plus : « inline » pour une pièce insérée dans le texte. */
  contentDisposition?: string;
}

const piecesLues = new Map<string, PieceJointe[]>();

function genreDocument(nom: string, type: string): GenreDocument {
  const ext = nom.toLowerCase().split(".").pop() ?? "";
  const t = type.toLowerCase();
  if (ext === "pdf" || t === "application/pdf") return "pdf";
  if (t.startsWith("image/")) return "image";
  if (["xls", "xlsx", "xlsm", "ods", "csv"].includes(ext) || /spreadsheet|excel/.test(t)) return "tableur";
  if (["ppt", "pptx", "odp", "key"].includes(ext) || /presentation|powerpoint/.test(t)) return "presentation";
  if (["doc", "docx", "odt", "rtf", "txt", "md"].includes(ext) || /wordprocessing|msword|opendocument\.text|text\/plain/.test(t)) return "texte";
  if (["zip", "7z", "rar", "gz", "tgz", "tar"].includes(ext) || /zip|compressed|x-tar|x-7z|rar/.test(t)) return "archive";
  return "autre";
}

/** Ce qui n'est pas un document : image insérée dans le texte (logo, signature), invitation, carte de visite… */
function estAccessoire(p: PieceJointe): boolean {
  const nom = p.name.toLowerCase();
  const type = p.contentType.toLowerCase();
  if (type.startsWith("image/") && (p.contentId || p.contentDisposition === "inline")) return true;
  return (
    /\.(ics|vcs|vcf)$/.test(nom) ||
    nom === "winmail.dat" ||
    ["text/calendar", "text/vcard", "text/x-vcard", "application/ms-tnef"].includes(type)
  );
}

async function documentsDuDossier(dossierId: string): Promise<DocumentDossier[]> {
  const moi = await adressesUtilisateur();
  const parCle = new Map<string, DocumentDossier>();
  for (const r of await getByIndex("rattachements", "dossierId", dossierId)) {
    const conv = await get("conversations", r.conversationId);
    if (!conv) continue;
    for (const m of await chercherMails(conv.messageIds)) {
      if (!m) continue;
      let pieces = piecesLues.get(m.headerMessageId);
      if (!pieces) {
        try {
          pieces = (await messenger.messages.listAttachments(m.id)) as PieceJointe[];
        } catch (e) {
          console.debug("Argos : pièces jointes illisibles", m.headerMessageId, e);
          continue;
        }
        piecesLues.set(m.headerMessageId, pieces);
      }
      const date = new Date(m.date).toISOString();
      for (const p of pieces) {
        // Pièce supprimée du mail (remplacée par un avis de Thunderbird).
        if (p.contentType === "text/x-moz-deleted") continue;
        const cle = `${p.name.toLowerCase()}|${p.size}`;
        const deja = parCle.get(cle);
        if (deja) {
          deja.exemplaires++;
          if (date >= deja.date) continue;
        }
        parCle.set(cle, {
          nom: p.name,
          taille: p.size,
          contentType: p.contentType,
          genre: genreDocument(p.name, p.contentType),
          headerMessageId: m.headerMessageId,
          partName: p.partName,
          messageId: m.id,
          date,
          auteur: m.author,
          deMoi: moi.has(adresseDe(m.author)),
          sujet: conv.sujet,
          exemplaires: deja ? deja.exemplaires : 1,
          masque: estAccessoire(p),
        });
      }
    }
  }
  return [...parCle.values()].sort((a, b) => b.date.localeCompare(a.date));
}

// ---------------------------------------------------------------------------
// Liens d'un dossier : les liens internet du texte propre de chaque mail (sans les messages cités)
//
// Relus dans Thunderbird (rien n'est stocké), mémorisés par mail pour la session. Une même adresse
// est regroupée. Lien de signature : la même personne l'envoie dans au moins 3 mails du dossier.
// ---------------------------------------------------------------------------

/** Liens d'un mail : adresse → texte du lien ("" si l'adresse est écrite telle quelle). */
const liensLus = new Map<string, Map<string, string>>();

/** Au moins autant de mails d'une même personne contenant le lien : c'est sa signature. */
const SEUIL_SIGNATURE = 3;

const CATEGORIES_LIENS: { categorie: CategorieLien; motif: RegExp }[] = [
  {
    categorie: "visio",
    motif: /(^|\.)(visio-agents\.education\.fr|visio\.education\.fr|webconf\.numerique\.gouv\.fr|rendez-vous\.renater\.fr|zoom\.us|teams\.microsoft\.com|teams\.live\.com|meet\.google\.com|webex\.com|meet\.jit\.si)$|bbb|jitsi|visio/i,
  },
  {
    categorie: "formulaire",
    motif: /(^|\.)(framaforms\.org|evento\.renater\.fr|forms\.office\.com|forms\.gle|limesurvey\.\w+)$|sondage|survey|(^|\.)forms?\./i,
  },
  {
    categorie: "partage",
    motif: /(^|\.)(apps\.education\.fr|drive\.google\.com|docs\.google\.com|onedrive\.live\.com|1drv\.ms|sharepoint\.com|dropbox\.com|filesender\.renater\.fr|tribu\.phm\.education\.gouv\.fr)$|nextcloud|nuage|cloud|pad\./i,
  },
];

function categorieLien(domaine: string): CategorieLien {
  return CATEGORIES_LIENS.find((c) => c.motif.test(domaine))?.categorie ?? "autre";
}

/** Adresse réelle d'un lien « protégé » (Outlook Safe Links), sinon l'adresse telle quelle. */
function adresseReelle(url: string): string {
  try {
    const u = new URL(url);
    if (/safelinks\.protection\.outlook\.com$/i.test(u.hostname)) return u.searchParams.get("url") ?? url;
  } catch {
    // adresse mal formée : gardée telle quelle, écartée ensuite
  }
  return url;
}

/** Liens à ne pas montrer : désinscription, préférences d'abonnement. */
const LIEN_PARASITE = /unsubscribe|d[ée]sinscri|d[ée]sabonn|opt-?out|preferences?-?center/i;

function ajouterLien(liens: Map<string, string>, brut: string, texte: string): void {
  const url = adresseReelle(brut.trim());
  if (!/^https?:\/\//i.test(url) || LIEN_PARASITE.test(url) || LIEN_PARASITE.test(texte)) return;
  let propre: string;
  try {
    // Avec son « # » : certains sites y mettent la page ou la clé (CryptPad, visio…).
    propre = new URL(url).href;
  } catch {
    return;
  }
  const t = texte.replace(/\s+/g, " ").trim();
  // Texte = l'adresse elle-même : pas de texte.
  const utile = t && !/^(https?:\/\/|www\.)/i.test(t) ? t : "";
  if (!liens.has(propre) || (utile && !liens.get(propre))) liens.set(propre, utile);
}

/** Début d'une citation dans un texte (« Le … a écrit : », « -----Message d'origine----- », « De : »). */
const DEBUT_CITATION =
  /^\s*((le|on)\s.+(a écrit|wrote)\s*:?|-{2,}\s*(original message|message d'origine|message original|forwarded message|message transféré).*)$/im;

/** Liens du texte propre d'un mail HTML : on s'arrête au premier bloc cité. */
function liensDuHtml(html: string): Map<string, string> {
  const liens = new Map<string, string>();
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style, script, head, title").forEach((e) => e.remove());
  if (!doc.body) return liens;
  const parcours = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let propre = "";
  for (let n = parcours.nextNode(); n; n = parcours.nextNode()) {
    if (n instanceof Element) {
      // Blocs cités : Thunderbird, webmails, Gmail, Outlook.
      if (n.matches("blockquote, .gmail_quote, .moz-cite-prefix, #divRplyFwdMsg, #appendonsend, .OutlookMessageHeader")) break;
      if (n instanceof HTMLAnchorElement && n.getAttribute("href")) ajouterLien(liens, n.getAttribute("href")!, n.textContent ?? "");
      continue;
    }
    const t = n.textContent ?? "";
    if (DEBUT_CITATION.test(t) || (/^\s*(de|from)\s*:/i.test(t) && propre.trim().length > 0)) break;
    propre += t;
    // Adresses écrites en clair (hors liens, déjà comptés).
    if (!n.parentElement?.closest("a")) for (const m of t.matchAll(/https?:\/\/[^\s<>"']+/gi)) ajouterLien(liens, m[0].replace(/[.,;:!?)\]]+$/, ""), "");
  }
  return liens;
}

/** Liens du texte propre d'un mail en texte brut. */
function liensDuTexte(texte: string): Map<string, string> {
  const liens = new Map<string, string>();
  for (const m of separerCitation(texte).texte.matchAll(/https?:\/\/[^\s<>"']+/gi)) ajouterLien(liens, m[0].replace(/[.,;:!?)\]]+$/, ""), "");
  return liens;
}

async function liensDuMail(m: EnteteMail): Promise<Map<string, string>> {
  const connus = liensLus.get(m.headerMessageId);
  if (connus) return connus;
  let liens = new Map<string, string>();
  try {
    const parts: { contentType: string; content: string }[] = await messenger.messages.listInlineTextParts(m.id);
    const html = parts.find((p) => p.contentType === "text/html");
    const brut = parts.find((p) => p.contentType === "text/plain");
    liens = html ? liensDuHtml(html.content) : brut ? liensDuTexte(brut.content) : liens;
  } catch (e) {
    console.debug("Argos : liens illisibles", m.headerMessageId, e);
  }
  liensLus.set(m.headerMessageId, liens);
  return liens;
}

async function liensDuDossier(dossierId: string): Promise<LienDossier[]> {
  const moi = await adressesUtilisateur();
  const parUrl = new Map<string, LienDossier>();
  /** adresse du lien → expéditeur → nombre de mails. */
  const parExpediteur = new Map<string, Map<string, number>>();
  for (const r of await getByIndex("rattachements", "dossierId", dossierId)) {
    const conv = await get("conversations", r.conversationId);
    if (!conv) continue;
    for (const m of await chercherMails(conv.messageIds)) {
      if (!m) continue;
      const date = new Date(m.date).toISOString();
      const expediteur = adresseDe(m.author);
      for (const [url, texte] of await liensDuMail(m)) {
        const e = parExpediteur.get(url) ?? new Map<string, number>();
        e.set(expediteur, (e.get(expediteur) ?? 0) + 1);
        parExpediteur.set(url, e);
        const deja = parUrl.get(url);
        if (deja) {
          deja.exemplaires++;
          if (!deja.texte && texte) deja.texte = texte;
          if (date >= deja.date) continue;
        }
        const domaine = new URL(url).hostname.replace(/^www\./, "");
        parUrl.set(url, {
          url,
          texte: texte || deja?.texte || "",
          domaine,
          categorie: categorieLien(domaine),
          headerMessageId: m.headerMessageId,
          date,
          auteur: m.author,
          deMoi: moi.has(expediteur),
          sujet: conv.sujet,
          exemplaires: deja ? deja.exemplaires : 1,
          masque: false,
        });
      }
    }
  }
  for (const l of parUrl.values()) {
    l.masque = [...(parExpediteur.get(l.url)?.values() ?? [])].some((n) => n >= SEUIL_SIGNATURE);
  }
  return [...parUrl.values()].sort((a, b) => b.date.localeCompare(a.date));
}

// ---------------------------------------------------------------------------
// Règles de classement (réglage « regles », dans l'ordre ; la première qui correspond l'emporte)
// « proposer » : en tête des suggestions d'« À classer » ; « classer » : rattachée dès l'arrivée
// (ou au prochain calcul d'« À classer » pour un mail arrivé Thunderbird fermé).
// Journal des classements automatiques (réglage « journalRegles », 7 jours) : encart d'Aujourd'hui.
// ---------------------------------------------------------------------------

const CLE_REGLES = "regles";
/** Suggestions écartées : « Pas pour ce fil » (oublié après 90 jours) et sources écartées (gardées). */
const CLE_SUGGESTIONS_ECARTEES = "suggestionsEcartees";

async function lireSuggestionsEcartees(): Promise<SuggestionEcartee[]> {
  const v = await reglage(CLE_SUGGESTIONS_ECARTEES);
  return Array.isArray(v) ? (v as SuggestionEcartee[]) : [];
}

async function ecrireSuggestionsEcartees(liste: SuggestionEcartee[]): Promise<void> {
  const limite = new Date(Date.now() - 90 * JOUR_MS).toISOString();
  await put("reglages", { cle: CLE_SUGGESTIONS_ECARTEES, valeur: liste.filter((e) => !e.fil || e.le > limite) });
}
const CLE_JOURNAL_REGLES = "journalRegles";

async function lireRegles(): Promise<Regle[]> {
  const v = await reglage(CLE_REGLES);
  return Array.isArray(v) ? (v as Regle[]) : [];
}

async function ecrireRegles(regles: Regle[]): Promise<void> {
  await put("reglages", { cle: CLE_REGLES, valeur: regles });
}

/** Pourquoi une règle ne s'applique pas (dossier supprimé ou archivé), ou undefined. */
async function pauseDe(r: Regle): Promise<string | undefined> {
  const d = await get("dossiers", r.dossierId);
  if (!d) return "le dossier visé n'existe plus";
  if (d.etat === "archive") return "le dossier visé est archivé";
  return undefined;
}

async function listerRegles(): Promise<RegleAffichee[]> {
  const journal = await lireJournal();
  return Promise.all(
    (await lireRegles()).map(async (r) => {
      const bilan = bilanRegle(r, journal);
      return { ...r, pause: await pauseDe(r), bilan, inutilisee: inutilisee(r, bilan) };
    }),
  );
}

/** Règles actives dont le dossier existe et n'est pas archivé. */
async function reglesValides(): Promise<Regle[]> {
  const res: Regle[] = [];
  for (const r of await lireRegles()) if (r.active && !(await pauseDe(r))) res.push(r);
  return res;
}

function nettoyerConditions(c: ConditionsRegle): ConditionsRegle {
  const res: ConditionsRegle = {};
  for (const k of ["expediteur", "destinataire", "objet", "compte", "liste"] as const) {
    const v = c[k]?.trim();
    if (v) res[k] = k === "expediteur" || k === "destinataire" || k === "compte" ? v.toLowerCase() : v;
  }
  return res;
}

async function enregistrerRegle(saisie: Omit<Regle, "id" | "creeLe"> & { id?: string }): Promise<void> {
  const conditions = nettoyerConditions(saisie.conditions ?? {});
  if (!Object.keys(conditions).length) throw new Error("Une règle a besoin d'au moins une condition.");
  for (const k of ["expediteur", "destinataire"] as const) {
    const v = conditions[k];
    if (v && !/^[^@\s]*@[^@\s]+$/.test(v)) throw new Error(`${k === "expediteur" ? "Expéditeur" : "Destinataire"} : une adresse, ou « @domaine.fr ».`);
  }
  if (!(await get("dossiers", saisie.dossierId))) throw new Error("Dossier introuvable.");
  if (!ETATS_RATTACHEMENT.some((e) => e.id === saisie.etat)) throw new Error("État inconnu.");
  if (saisie.action !== "proposer" && saisie.action !== "classer") throw new Error("Action inconnue.");
  const liste = await lireRegles();
  const ancienne = saisie.id ? liste.find((r) => r.id === saisie.id) : undefined;
  const regle: Regle = {
    id: ancienne?.id ?? newId(),
    nom: saisie.nom.trim(),
    active: saisie.active !== false,
    conditions,
    dossierId: saisie.dossierId,
    etat: saisie.etat,
    action: saisie.action,
    creeLe: ancienne?.creeLe ?? new Date().toISOString(),
    // Une règle revue repart de zéro pour son bilan (corrections, acceptations).
    modifieLe: new Date().toISOString(),
    ...(ancienne?.promotionRefusee ? { promotionRefusee: true } : {}),
    ...(ancienne?.promotionReporteeLe ? { promotionReporteeLe: ancienne.promotionReporteeLe } : {}),
  };
  // Réactivée : la pause automatique est levée ; encore inactive : on la garde (Options l'explique).
  if (ancienne?.pauseAuto && !regle.active) regle.pauseAuto = ancienne.pauseAuto;
  await ecrireRegles(ancienne ? liste.map((r) => (r.id === regle.id ? regle : r)) : [...liste, regle]);
}

/** « m.dupont@ac-x.fr » correspond à « m.dupont@ac-x.fr » et à « @ac-x.fr ». */
function adresseCorrespond(adresse: string, motif: string): boolean {
  return motif.startsWith("@") ? adresse.endsWith(motif) : adresse === motif;
}

/** Toutes les conditions de la règle sont-elles vraies pour ce mail ? `listId` : son en-tête List-Id. */
function conditionsVraies(r: Regle, m: EnteteMail, cles: Map<string, string>, listId: string): boolean {
  const c = r.conditions;
  if (c.expediteur && !adresseCorrespond(adresseDe(m.author), c.expediteur)) return false;
  if (c.destinataire && ![...(m.recipients ?? []), ...(m.ccList ?? [])].some((d) => adresseCorrespond(adresseDe(d), c.destinataire!))) return false;
  if (c.objet && !normaliser(m.subject ?? "").includes(normaliser(c.objet))) return false;
  if (c.compte && cles.get(m.folder?.accountId ?? "") !== c.compte) return false;
  if (c.liste && !normaliser(listId).includes(normaliser(c.liste))) return false;
  return true;
}

async function regleCorrespond(r: Regle, m: EnteteMail, cles: Map<string, string>): Promise<boolean> {
  // List-Id n'est que dans les en-têtes complets : lus seulement si la règle en a besoin.
  return conditionsVraies(r, m, cles, r.conditions.liste ? (await entetesDe(m)).listId : "");
}

/** Première règle « classer » qui correspond : le fil est rattaché et noté au journal. */
async function appliquerRegles(m: EnteteMail, regles?: Regle[]): Promise<boolean> {
  const cles = await clesDesComptes();
  for (const r of regles ?? (await reglesValides())) {
    if (r.action !== "classer" || !(await regleCorrespond(r, m, cles))) continue;
    const d = await get("dossiers", r.dossierId);
    if (!d) return false;
    const ratt = await rattacherMail(m.id, d, r.etat);
    await noterClassements(new Map([[ratt.conversationId, [m]]]), d.id, { par: `regle:${r.id}` });
    annoncerClassementAuto(d.id, ratt.conversationId);
    const journal = (((await reglage(CLE_JOURNAL_REGLES)) ?? []) as { conversationId: string; dossierId: string; regleId: string; le: string }[])
      .filter((x) => x.le > new Date(Date.now() - 7 * JOUR_MS).toISOString() && x.conversationId !== ratt.conversationId);
    journal.push({ conversationId: ratt.conversationId, dossierId: d.id, regleId: r.id, le: new Date().toISOString() });
    await put("reglages", { cle: CLE_JOURNAL_REGLES, valeur: journal });
    return true;
  }
  return false;
}

/** Suggestions d'« À classer » : les règles « proposer » qui correspondent passent devant. */
function avecRegles(
  suggestions: SuggestionClassement[],
  mails: EnteteMail[],
  regles: Regle[],
  cles: Map<string, string>,
): SuggestionClassement[] {
  // Synchrone : les en-têtes des mails d'« À classer » sont déjà lus (entetesDe).
  const res: SuggestionClassement[] = [];
  for (const r of regles) {
    if (r.action !== "proposer" || res.some((x) => x.dossierId === r.dossierId)) continue;
    const ok = mails.some((m) => conditionsVraies(r, m, cles, entetesLus.get(m.headerMessageId)?.listId ?? ""));
    if (ok) res.push({ dossierId: r.dossierId, raison: `règle « ${r.nom || "sans nom"} »`, force: "sure", source: { cle: `regle:${r.id}`, nom: r.nom || "sans nom" } });
  }
  return [...res, ...suggestions.filter((s) => !res.some((x) => x.dossierId === s.dossierId))].slice(0, 3);
}

async function classeesAujourdhui(): Promise<VueAujourdhui["classeesParRegle"]> {
  const debut = new Date();
  debut.setHours(0, 0, 0, 0);
  const regles = new Map((await lireRegles()).map((r) => [r.id, r]));
  const journal = ((await reglage(CLE_JOURNAL_REGLES)) ?? []) as { conversationId: string; dossierId: string; regleId: string; le: string }[];
  const res: VueAujourdhui["classeesParRegle"] = [];
  for (const x of journal.filter((j) => j.le >= debut.toISOString())) {
    const conv = await get("conversations", x.conversationId);
    if (conv) res.push({ conversationId: conv.id, sujet: conv.sujet, dossierId: x.dossierId, regle: regles.get(x.regleId)?.nom || "sans nom" });
  }
  return res;
}

// ---------------------------------------------------------------------------
// Apprentissage (1.2) : journal des classements, bilan des règles, propositions, mise en pause.
// Calculs dans apprentissage.ts ; ici, la lecture et l'écriture des réglages.
// ---------------------------------------------------------------------------

const CLE_JOURNAL_CLASSEMENT = "journalClassement";
/** Réponses aux propositions de règles (« Pas maintenant », « Jamais »), par clé de proposition. */
const CLE_PROPOSITIONS_REGLES = "propositionsRegles";

/** Prévient l'onglet que les règles ont changé : « À classer » est recalculé (suggestions, règles). */
function reglesModifiees(): void {
  void messenger.runtime.sendMessage({ type: "avis:reglesModifiees" } satisfies Avis).catch(() => {});
  // Les bandeaux affichés aussi : leurs suggestions dépendent des règles.
  rafraichirBandeaux();
}

/** Redessine le bandeau des mails affichés (un onglet sans bandeau ne répond pas). */
function rafraichirBandeaux(): void {
  void messenger.tabs
    .query({})
    .then((tabs: { id: number; type?: string }[]) =>
      Promise.all(
        tabs
          .filter((t) => t.type === "mail" || t.type === "messageDisplay")
          .map((t) => messenger.tabs.sendMessage(t.id, { type: "avis:rafraichirBandeau" } satisfies Avis).catch(() => {})),
      ),
    )
    .catch(() => {});
}

async function lireJournal(): Promise<EntreeJournal[]> {
  const v = await reglage(CLE_JOURNAL_CLASSEMENT);
  return Array.isArray(v) ? (v as EntreeJournal[]) : [];
}

/** Écritures du journal l'une après l'autre (des classements simultanés ne s'écrasent pas). */
let fileJournal: Promise<unknown> = Promise.resolve();

function modifierJournal(f: (journal: EntreeJournal[]) => void): Promise<void> {
  const p = fileJournal.then(async () => {
    const journal = await lireJournal();
    f(journal);
    await put("reglages", { cle: CLE_JOURNAL_CLASSEMENT, valeur: elaguer(journal) });
  });
  fileJournal = p.catch(() => {});
  return p;
}

/** Correspondant principal d'un fil : le dernier expéditeur qui n'est pas moi, et son List-Id. */
async function correspondantDe(mails: EnteteMail[]): Promise<Pick<EntreeJournal, "expediteur" | "liste">> {
  const moi = await adressesUtilisateur();
  const recu = [...mails].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).find((m) => !moi.has(adresseDe(m.author)));
  if (!recu) return {}; // fil de mes seuls envois : pas de règle d'après l'expéditeur
  const res: Pick<EntreeJournal, "expediteur" | "liste"> = { expediteur: adresseDe(recu.author) };
  const listId = await entetesDe(recu).then((e) => e.listId, () => "");
  if (listId) res.liste = idDeListe(listId);
  return res;
}

/**
 * Note des classements au journal (une entrée par conversation). `par` : « regle:<id> » pour un
 * classement automatique ; `proposees` : suggestions affichées (« source>dossierId »). Sans effet
 * sur le classement lui-même si l'écriture échoue.
 */
async function noterClassements(
  parConversation: Map<string, EnteteMail[]>,
  dossierId: string,
  opts: { par?: string; proposees?: string[] } = {},
): Promise<void> {
  try {
    const le = new Date().toISOString();
    const entrees: EntreeJournal[] = [];
    for (const [conversationId, mails] of parConversation) {
      entrees.push({
        le,
        type: "classement",
        dossierId,
        conversationId,
        ...(opts.par ? { par: opts.par } : {}),
        ...(opts.proposees?.length ? { proposees: opts.proposees } : {}),
        ...(await correspondantDe(mails)),
      });
    }
    await modifierJournal((j) => j.push(...entrees));
  } catch (e) {
    console.warn("Argos : journal des classements", e);
  }
}

/**
 * Un rattachement retiré ou déplacé : si la conversation y avait été classée il y a moins de
 * 7 jours, c'est une correction. Sortir du dossier Général n'en est pas une (c'est l'attribuer).
 * Une règle « classer » qui s'est trompée SEUIL_PAUSE fois est mise en pause.
 */
/** Renvoie ce qu'une annulation devra défaire : la correction notée, les règles mises en pause. */
async function noterCorrection(r: Rattachement): Promise<{ marquee: boolean; pausees: string[] }> {
  try {
    const dom = await get("domaines", r.domaineId);
    if (dom?.dossierGeneralId === r.dossierId) return { marquee: false, pausees: [] };
    let marquee = false;
    await modifierJournal((j) => (marquee = !!marquerCorrection(j, r.conversationId, r.dossierId)));
    return { marquee, pausees: marquee ? await verifierPauses() : [] };
  } catch (e) {
    console.warn("Argos : correction au journal", e);
    return { marquee: false, pausees: [] };
  }
}

/** Met en pause les règles qui se sont trop trompées ; renvoie leurs identifiants. */
async function verifierPauses(): Promise<string[]> {
  const regles = await lireRegles();
  const aPauser = reglesAPauser(regles, await lireJournal());
  if (!aPauser.length) return [];
  const le = new Date().toISOString();
  for (const { regle, corrections } of aPauser) {
    regle.active = false;
    regle.pauseAuto = { le, corrections };
    console.info(`Argos : règle « ${regle.nom || regle.id} » mise en pause (${corrections} corrections)`);
  }
  await ecrireRegles(regles);
  reglesModifiees();
  return aPauser.map((x) => x.regle.id);
}

async function lireReponsesPropositions(): Promise<Record<string, ReponseProposition>> {
  const v = await reglage(CLE_PROPOSITIONS_REGLES);
  return v && typeof v === "object" ? (v as Record<string, ReponseProposition>) : {};
}

/** Encart d'« À classer » : règles à créer d'après vos classements, règles à passer en automatique. */
async function apprentissageAClasser(ctx: ContexteSuggestions): Promise<VueAClasser["apprentissage"]> {
  const [journal, regles, reponses] = await Promise.all([lireJournal(), lireRegles(), lireReponsesPropositions()]);
  const dossiers = new Map((await getAll("dossiers")).map((d) => [d.id, d]));
  const ouvert = (id: string) => {
    const d = dossiers.get(id);
    return !!d && d.etat !== "archive" && d.etat !== "clos";
  };
  return {
    propositions: propositionsDeRegles(journal, regles, reponses)
      .filter((p) => ouvert(p.dossierId))
      .map((p) => ({ ...p, nom: p.type === "liste" ? p.valeur : nomDeContact(p.valeur, ctx) })),
    promotions: promotionsAProposer(regles, journal)
      .filter((x) => ouvert(x.regle.dossierId))
      .map(({ regle, acceptee }) => ({ regleId: regle.id, nom: regle.nom || "sans nom", dossierId: regle.dossierId, acceptee })),
  };
}

// ---------------------------------------------------------------------------
// Recherche (barre de l'onglet) : dans les données d'Argos, et dans ce qui a été lu des mails
// pendant la session (texte propre, pièces jointes, liens). Rien ne sort de l'ordinateur.
// ---------------------------------------------------------------------------

/** Texte propre de chaque mail (sans les citations), lu pour la recherche complète. */
const textesLus = new Map<string, string>();

function normaliser(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Tous les mots présents dans l'un des textes ? Renvoie le passage du premier mot trouvé, sinon null. */
function correspond(mots: string[], textes: string[]): string | null {
  const ensemble = normaliser(textes.join(" \u2028 "));
  if (!mots.every((m) => ensemble.includes(m))) return null;
  for (const t of textes) {
    const n = normaliser(t);
    const i = n.indexOf(mots[0]);
    if (i < 0) continue;
    const debut = Math.max(0, i - 40);
    const extrait = t.slice(debut, i + mots[0].length + 60).replace(/\s+/g, " ").trim();
    return (debut ? "…" : "") + extrait + (i + mots[0].length + 60 < t.length ? "…" : "");
  }
  return "";
}

async function texteDuMail(m: EnteteMail): Promise<string> {
  let t = textesLus.get(m.headerMessageId);
  if (t === undefined) {
    try {
      const parts: { contentType: string; content: string }[] = await messenger.messages.listInlineTextParts(m.id);
      const brut = parts.find((p) => p.contentType === "text/plain");
      const html = parts.find((p) => p.contentType === "text/html");
      t = sansCitations(brut ? brut.content : html ? texteDuHtml(html.content) : "");
    } catch {
      t = "";
    }
    textesLus.set(m.headerMessageId, t);
  }
  return t;
}

async function rechercher(texte: string, complet: boolean): Promise<ResultatsRecherche> {
  const mots = normaliser(texte).split(/\s+/).filter((m) => m.length > 0);
  const res: ResultatsRecherche = {
    dossiers: [], domaines: [], conversations: [], personnes: [], etablissements: [], documents: [], liens: [], partiel: !complet,
  };
  if (!mots.length || mots.join("").length < 2) return res;
  const [domaines, dossiers, conversations, rattachements, contacts] = await Promise.all([
    getAll("domaines"), getAll("dossiers"), getAll("conversations"), getAll("rattachements"), getAll("contacts"),
  ]);
  const etabs = new Map((await getAll("etablissements")).map((e) => [e.uai, e]));
  const parEmail = new Map(contacts.map((c) => [c.email, c]));
  const generaux = new Set(domaines.map((d) => d.dossierGeneralId));
  const nomPersonne = (email: string) => {
    const c = parEmail.get(email.toLowerCase());
    return c ? `${c.prenom} ${c.nom}`.trim() || c.nomAffiche || email : email;
  };

  for (const dom of domaines) {
    const e = correspond(mots, [dom.nom, dom.description ?? ""]);
    if (e !== null) res.domaines.push({ id: dom.id, nom: dom.nom, extrait: e });
  }
  const domParId = new Map(domaines.map((d) => [d.id, d]));
  for (const d of dossiers) {
    if (generaux.has(d.id)) continue;
    const textes = [d.nom, d.notes, ...(d.rapports ?? []).map((r) => r.texte)];
    // Déplacements : objet, lieux, n° d'OM, note (le dossier qui les garde).
    for (const dep of d.deplacements ?? []) {
      textes.push(dep.objet, ...dep.etapes.map((l) => l.libelle), dep.omNumero ?? "", dep.note ?? "");
      if (dep.depart.type === "autre") textes.push(dep.depart.lieu.libelle);
    }
    for (const c of domParId.get(d.domaineId)?.champs ?? []) {
      const v = d.valeurs[c.id];
      if (!v) continue;
      if (c.type === "etablissement") textes.push(etabs.get(v)?.nom ?? v, etabs.get(v)?.commune ?? "");
      else if (c.type === "personne") textes.push(nomPersonne(v), v);
      else if (c.type === "personnes") {
        try {
          for (const p of JSON.parse(v) as { email: string; role: string }[]) textes.push(nomPersonne(p.email), p.email, p.role);
        } catch {
          textes.push(v);
        }
      } else if (c.type !== "ouinon") textes.push(v);
    }
    const e = correspond(mots, textes);
    if (e !== null) res.dossiers.push({ id: d.id, nom: d.nom, domaineId: d.domaineId, etat: d.etat, extrait: e === d.nom ? "" : e });
  }

  // Mail → (dossier, objet de la conversation), pour les documents, les liens et le texte.
  const dossierDeConv = new Map<string, string>();
  for (const r of rattachements) {
    // Un vrai dossier plutôt que Général, quand la conversation est dans les deux.
    if (!dossierDeConv.has(r.conversationId) || generaux.has(dossierDeConv.get(r.conversationId)!)) dossierDeConv.set(r.conversationId, r.dossierId);
  }
  const ouvertsParMail = new Map<string, { dossierId: string; sujet: string }>();
  for (const c of conversations) {
    const dossierId = dossierDeConv.get(c.id);
    if (dossierId) for (const id of c.messageIds) ouvertsParMail.set(id, { dossierId, sujet: c.sujet });
  }
  if (complet) {
    // Relit les mails de tous les dossiers (pièces jointes, liens, texte) : gardé pour la session.
    for (const d of dossiers) {
      await documentsDuDossier(d.id).catch(() => []);
      await liensDuDossier(d.id).catch(() => []);
    }
    for (const c of conversations) {
      if (!dossierDeConv.has(c.id)) continue;
      for (const m of await chercherMails(c.messageIds)) if (m) await texteDuMail(m);
    }
  }
  for (const c of conversations) {
    const dossierId = dossierDeConv.get(c.id);
    if (!dossierId) continue;
    const textes = [c.sujet, ...c.participants, ...(c.contacts ?? []).map((x) => nomPersonne(x.email))];
    for (const id of c.messageIds) {
      const t = textesLus.get(id);
      if (t) textes.push(t);
    }
    const e = correspond(mots, textes);
    if (e !== null) res.conversations.push({ id: c.id, sujet: c.sujet, dossierId, extrait: e === c.sujet ? "" : e });
  }
  for (const [id, pieces] of piecesLues) {
    const ou = ouvertsParMail.get(id);
    if (!ou) continue;
    for (const p of pieces) {
      if (p.contentType === "text/x-moz-deleted" || estAccessoire(p)) continue;
      if (correspond(mots, [p.name]) === null) continue;
      if (res.documents.some((x) => x.nom === p.name && x.taille === p.size && x.dossierId === ou.dossierId)) continue;
      res.documents.push({ nom: p.name, taille: p.size, genre: genreDocument(p.name, p.contentType), headerMessageId: id, partName: p.partName, ...ou });
    }
  }
  for (const [id, liens] of liensLus) {
    const ou = ouvertsParMail.get(id);
    if (!ou) continue;
    for (const [url, t] of liens) {
      if (correspond(mots, [url, t]) === null || res.liens.some((x) => x.url === url)) continue;
      res.liens.push({ url, texte: t, domaine: new URL(url).hostname.replace(/^www\./, ""), headerMessageId: id, ...ou });
    }
  }
  for (const c of contacts) {
    if (c.ignore) continue;
    const e = correspond(mots, [`${c.prenom} ${c.nom}`, c.nomAffiche, c.email, c.telephone, ...c.roles.map((r) => `${r.fonction} ${r.lieu}`)]);
    if (e !== null) res.personnes.push({ email: c.email, nom: nomPersonne(c.email), extrait: e });
  }
  for (const e of etabs.values()) {
    if (correspond(mots, [e.nom, e.commune, e.uai]) !== null && (!e.section || mots.some((m) => normaliser(e.uai) === m))) {
      res.etablissements.push({ uai: e.uai, nom: e.nom, commune: e.commune });
    }
  }
  const tri = <T>(l: T[], cle: (x: T) => string) => l.sort((a, b) => cle(a).localeCompare(cle(b), "fr"));
  tri(res.dossiers, (x) => `${{ actif: 0, veille: 0, clos: 1, archive: 2 }[x.etat]}${x.nom}`);
  tri(res.personnes, (x) => x.nom);
  tri(res.etablissements, (x) => x.nom);
  return res;
}

// ---------------------------------------------------------------------------
// « À classer » : mails récents (boîtes de réception et Envoyés) hors des conversations suivies
//
// Relus dans Thunderbird à chaque demande : rien n'est stocké des mails eux-mêmes, un mail
// supprimé ou déplacé disparaît de la liste. Seuls les Message-ID écartés sont gardés (réglage
// « ecartes »). Les mails liés par leurs références forment un fil ; un fil écarté revient dès
// qu'un nouveau mail y arrive. Un mail qui appartient en fait à une conversation suivie (arrivé
// pendant que Thunderbird était fermé) est rattrapé au passage, comme à sa réception.
// ---------------------------------------------------------------------------

/** Réglage : Message-ID écartés → date où ils l'ont été (ISO). */
const CLE_ECARTES = "ecartes";
/** Un Message-ID écarté est oublié après ce délai (bien au-delà de la période relue). */
const ECARTES_GARDES_JOURS = 90;

interface EnteteRecent extends EnteteMail {
  junk?: boolean;
}

/** En-têtes utiles d'un mail (références, marques de liste), gardés le temps de la session. */
const entetesLus = new Map<string, EntetesUtiles>();

interface EntetesUtiles {
  refs: string[];
  /** Les mêmes, du parent le plus proche au plus lointain. */
  proches: string[];
  liste: boolean;
  listId: string;
}

async function entetesDe(m: EnteteMail): Promise<EntetesUtiles> {
  let e = entetesLus.get(m.headerMessageId);
  if (!e) {
    const full = await messenger.messages.getFull(m.id);
    const h = full.headers ?? {};
    e = { refs: idsDe(full), proches: parentsProches(full), liste: estListe(h), listId: (h["list-id"] ?? []).join(" ") };
    entetesLus.set(m.headerMessageId, e);
  }
  return e;
}

async function lireEcartes(): Promise<Record<string, string>> {
  const v = await reglage(CLE_ECARTES);
  return v && typeof v === "object" ? (v as Record<string, string>) : {};
}

/**
 * Mails détachés de leur conversation, à classer : « À classer » les montre quels que soient leur date
 * et leur dossier, jusqu'à ce qu'ils soient classés. Écarté : n'y revient plus (même après l'oubli
 * de la liste des écartés, 90 jours), sauf « Remettre » tant qu'il y figure.
 */
const CLE_DETACHES_A_CLASSER = "detachesAClasser";
type DetachesAClasser = Record<string, { le: string; ecarte?: boolean }>;

async function lireDetachesAClasser(): Promise<DetachesAClasser> {
  const v = await reglage(CLE_DETACHES_A_CLASSER);
  return v && typeof v === "object" ? (v as DetachesAClasser) : {};
}

async function ecrireDetachesAClasser(d: DetachesAClasser): Promise<void> {
  await put("reglages", { cle: CLE_DETACHES_A_CLASSER, valeur: d });
}

async function ecarter(headerMessageIds: string[], oui: boolean): Promise<void> {
  const detaches = await lireDetachesAClasser();
  if (headerMessageIds.some((id) => id in detaches)) {
    for (const id of headerMessageIds) {
      if (!(id in detaches)) continue;
      if (oui) detaches[id].ecarte = true;
      else delete detaches[id].ecarte;
    }
    await ecrireDetachesAClasser(detaches);
  }
  const ecartes = await lireEcartes();
  const maintenant = new Date();
  for (const id of headerMessageIds) {
    if (oui) ecartes[id] = maintenant.toISOString();
    else delete ecartes[id];
  }
  const limite = new Date(maintenant.getTime() - ECARTES_GARDES_JOURS * JOUR_MS).toISOString();
  for (const [id, le] of Object.entries(ecartes)) if (le < limite) delete ecartes[id];
  await put("reglages", { cle: CLE_ECARTES, valeur: ecartes });
}

/** Mails des boîtes de réception et des dossiers Envoyés de tous les comptes, depuis `depuis`. */
async function mailsRecents(depuis: Date): Promise<EnteteRecent[]> {
  const nonSuivis = new Set((await listerComptes()).filter((c) => !c.suivi).map((c) => c.id));
  const cles = await clesDesComptes();
  const dossiers: { id: string; accountId?: string }[] = [
    ...(await messenger.folders.query({ specialUse: ["inbox"] })),
    ...(await messenger.folders.query({ specialUse: ["sent"] })),
  ].filter((f: { accountId?: string }) => !nonSuivis.has(cles.get(f.accountId ?? "") ?? ""));
  if (!dossiers.length) return [];
  const liste = await messenger.messages.query({
    folderId: dossiers.map((f) => f.id),
    fromDate: depuis,
  });
  // Un même mail peut être dans deux dossiers (envoi à soi-même) : une seule fois.
  const res = new Map<string, EnteteRecent>();
  await pourChaqueMessage<EnteteRecent>(liste, async (m) => {
    // Les mails de sauvegarde d'Argos ne sont ni à classer ni à importer.
    if (!m.junk && m.headerMessageId && !res.has(m.headerMessageId) && !estMailSauvegarde(m)) res.set(m.headerMessageId, m);
  });
  return [...res.values()];
}

/** De quoi proposer des dossiers pour un fil : qui figure où, quel établissement dans quel dossier. */
interface ContexteSuggestions {
  /** Adresse → dossier → nombre de mails de cette adresse dans le dossier. */
  parEmail: Map<string, Map<string, number>>;
  /** UAI → dossiers dont un champ Établissement le désigne. */
  parUai: Map<string, string[]>;
  /** Adresse → dossiers dont un champ Personne ou Liste de personnes la désigne (rôle, sinon nom du champ). */
  parChamp: Map<string, { dossierId: string; role: string }[]>;
  contacts: Map<string, Contact>;
  etablissements: Map<string, string>;
  /** Dossier ouvert → son domaine. */
  domaineDeDossier: Map<string, string>;
  domaines: Map<string, Domaine>;
  /** Clé du compte par défaut de Thunderbird (il reçoit de tout : pas de suggestion d'après lui seul). */
  compteParDefaut?: string;
}

async function contexteSuggestions(convs: Map<string, Conversation>): Promise<ContexteSuggestions> {
  const domaines = await getAll("domaines");
  const generaux = new Set(domaines.map((d) => d.dossierGeneralId));
  const champsEtab = new Map(
    domaines.map((d) => [d.id, d.champs.filter((c) => c.type === "etablissement" && !c.masque).map((c) => c.id)]),
  );
  const ouverts = new Map(
    (await getAll("dossiers")).filter((d) => d.etat !== "clos" && d.etat !== "archive" && !generaux.has(d.id)).map((d) => [d.id, d]),
  );

  const parEmail = new Map<string, Map<string, number>>();
  for (const r of await getAll("rattachements")) {
    const d = ouverts.get(r.dossierId);
    const conv = convs.get(r.conversationId);
    if (!d || !conv) continue;
    for (const c of conv.contacts ?? []) {
      if ((d.adressesRetirees ?? []).includes(c.email)) continue;
      const m = parEmail.get(c.email) ?? new Map<string, number>();
      m.set(d.id, (m.get(d.id) ?? 0) + c.mails);
      parEmail.set(c.email, m);
    }
  }
  const parChamp = new Map<string, { dossierId: string; role: string }[]>();
  const champsPersonnes = new Map(domaines.map((d) => [d.id, d.champs.filter((c) => c.type === "personne" || c.type === "personnes")]));
  for (const d of ouverts.values()) {
    for (const c of champsPersonnes.get(d.domaineId) ?? []) {
      const v = d.valeurs[c.id];
      if (!v) continue;
      let gens: { email: string; role?: string }[] = [];
      if (c.type === "personne") gens = [{ email: v }];
      else {
        try {
          gens = JSON.parse(v);
        } catch {
          continue;
        }
      }
      for (const p of gens) {
        const email = p.email?.trim().toLowerCase();
        if (!email || (d.adressesRetirees ?? []).includes(email)) continue;
        parChamp.set(email, [...(parChamp.get(email) ?? []), { dossierId: d.id, role: p.role || c.label }]);
      }
    }
  }
  const parUai = new Map<string, string[]>();
  for (const d of ouverts.values()) {
    for (const champ of champsEtab.get(d.domaineId) ?? []) {
      const uai = d.valeurs[champ];
      if (uai) parUai.set(uai, [...(parUai.get(uai) ?? []), d.id]);
    }
  }
  return {
    parEmail,
    parUai,
    parChamp,
    domaineDeDossier: new Map([...ouverts.values()].map((d) => [d.id, d.domaineId])),
    domaines: new Map(domaines.map((d) => [d.id, d])),
    contacts: new Map((await getAll("contacts")).map((c) => [c.email, c])),
    etablissements: new Map((await getAll("etablissements")).map((e) => [e.uai, e.nom])),
    compteParDefaut: (await listerComptes().catch(() => [])).find((c) => c.parDefaut)?.id,
  };
}

function nomDeContact(email: string, ctx: ContexteSuggestions): string {
  const c = ctx.contacts.get(email);
  const nom = c ? `${c.prenom} ${c.nom}`.trim() || c.nomAffiche : "";
  return nom || email;
}

/**
 * Dossiers proposés pour un fil, d'après ses correspondants : adresse d'un établissement
 * (ce.UAI@…) désigné par un dossier, rôle dans un établissement désigné par un dossier,
 * personne déjà présente dans les conversations d'un dossier. Trois au plus, le plus sûr d'abord.
 */
/** Au-delà (en points), une suggestion d'après une personne est « sûre ». */
const SCORE_SUR = 12;

/**
 * Deux dossiers aussi plausibles l'un que l'autre (le second sûr, ou au moins la moitié des points
 * du premier) : aucun n'est sûr, le fil va dans « À décider ». Une règle « proposer » en tête
 * l'emporte toujours (choix de l'utilisateur).
 */
function marquerAmbiguite(suggestions: SuggestionClassement[]): SuggestionClassement[] {
  const [a, b] = suggestions;
  if (!a || !b || a.force !== "sure" || a.source.cle.startsWith("regle:")) return suggestions;
  const ambigu = b.force === "sure" || (a.score !== undefined && b.score !== undefined && b.score * 2 >= a.score);
  if (!ambigu) return suggestions;
  return suggestions.map((s) => ({ ...s, force: "probable" as const, ambigue: true as const }));
}

function suggerer(
  correspondants: Map<string, number>,
  ctx: ContexteSuggestions,
  comptes: Set<string> = new Set(),
  ecartees: Set<string> = new Set(),
  integrees: Record<RegleIntegree, boolean> = { uai: true, role: true, personne: true, compte: true, diffusion: true },
): SuggestionClassement[] {
  // `fiable` : points des sources qui peuvent rendre la suggestion sûre (pas les personnes transversales).
  type Score = { score: number; fiable: number; meilleur: number; raison: string; sure: boolean; source: { cle: string; nom: string } };
  const scores = new Map<string, Score>();
  const ajouter = (dossierId: string, points: number, raison: string, source: Score["source"], sure = false, transversale = false) => {
    // Source écartée pour ce dossier (« Ne plus proposer ce dossier d'après … »).
    if (ecartees.has(`${source.cle}>${dossierId}`)) return;
    const s = scores.get(dossierId) ?? { score: 0, fiable: 0, meilleur: 0, raison, sure: false, source };
    s.score += points;
    if (!transversale) s.fiable += points;
    s.sure ||= sure && !transversale;
    if (points > s.meilleur) {
      s.meilleur = points;
      s.raison = raison;
      s.source = source;
    }
    scores.set(dossierId, s);
  };
  for (const [email, poids] of correspondants) {
    const uai = integrees.uai ? uaiDeAdresse(email) : undefined;
    if (uai) {
      const nom = ctx.etablissements.get(uai) ?? uai;
      for (const id of ctx.parUai.get(uai) ?? []) ajouter(id, 50 * poids, `adresse de l'établissement ${nom}`, { cle: `uai:${uai}`, nom }, true);
    }
    const contact = ctx.contacts.get(email);
    for (const role of integrees.role ? (contact?.roles ?? []) : []) {
      if (!role.uai) continue;
      const lieu = ctx.etablissements.get(role.uai) ?? role.lieu;
      const raison = `${nomDeContact(email, ctx)} : ${[role.fonction, lieu].filter(Boolean).join(", ")}`;
      for (const id of ctx.parUai.get(role.uai) ?? []) ajouter(id, 20 * poids, raison, { cle: `uai:${role.uai}`, nom: lieu }, true);
    }
    // Personne présente dans beaucoup de dossiers : des points, jamais une suggestion sûre à elle seule.
    const sesDossiers = new Set([...(ctx.parEmail.get(email)?.keys() ?? []), ...(ctx.parChamp.get(email) ?? []).map((x) => x.dossierId)]);
    const transversale = sesDossiers.size >= PERSONNE_TRANSVERSALE_DOSSIERS;
    const dansN = transversale ? `, présente dans ${sesDossiers.size} dossiers` : "";
    // Personne inscrite dans un champ du dossier (coordonnateur d'un labo…) :
    // sûre si elle écrit ou si je lui écris, probable si elle est seulement en copie.
    for (const { dossierId, role } of integrees.personne ? (ctx.parChamp.get(email) ?? []) : []) {
      const nom = nomDeContact(email, ctx);
      ajouter(dossierId, poids >= 2 ? 30 : 6, `${nom} : ${role.toLowerCase()} du dossier${dansN}`, { cle: `champ:${email}`, nom }, poids >= 2, transversale);
    }
    for (const [id, mails] of integrees.personne ? (ctx.parEmail.get(email) ?? []) : []) {
      // Signal faible : un seul mail du dossier, et seulement en copie ici.
      if (mails < 2 && poids < 2) continue;
      const nom = nomDeContact(email, ctx);
      ajouter(id, Math.min(mails, 10) * poids, `${nom} y figure (${mails} mail${mails > 1 ? "s" : ""}${dansN})`, { cle: `personne:${email}`, nom }, false, transversale);
    }
  }
  // Compte habituel : les dossiers des domaines habituels de ce compte passent devant.
  const habituels = integrees.compte ? [...ctx.domaines.values()].filter((d) => d.compteHabituel && comptes.has(d.compteHabituel)) : [];
  for (const [dossierId, s] of scores) {
    if (habituels.some((d) => d.id === ctx.domaineDeDossier.get(dossierId))) {
      s.score *= 2;
      s.fiable *= 2;
    }
  }
  const res = [...scores.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 3)
    .map(([dossierId, s]): SuggestionClassement => ({
      dossierId,
      raison: s.raison,
      force: s.sure || s.fiable >= SCORE_SUR ? "sure" : "probable",
      source: s.source,
      score: s.score,
    }));
  // Rien de mieux : le domaine habituel du compte, « à attribuer plus tard », seulement pour un
  // compte réservé à ce domaine : compte habituel d'un seul domaine (sinon chaque mail les proposerait
  // tous), et pas le compte par défaut de Thunderbird (il reçoit de tout : chaque mail le proposerait).
  const domainesDuCompte = (compte: string) => [...ctx.domaines.values()].filter((x) => x.compteHabituel === compte).length;
  const reserve = (compte: string) => compte !== ctx.compteParDefaut && domainesDuCompte(compte) === 1;
  for (const d of habituels.filter((x) => reserve(x.compteHabituel!))) {
    if (res.length >= 3 || !d.dossierGeneralId || res.some((r) => ctx.domaineDeDossier.get(r.dossierId) === d.id)) continue;
    const source = { cle: `compte:${d.compteHabituel}`, nom: `compte habituel du domaine ${d.nom}` };
    if (ecartees.has(`${source.cle}>${d.dossierGeneralId}`)) continue;
    res.push({ dossierId: d.dossierGeneralId, raison: source.nom, force: "probable", source });
  }
  return res;
}

/** Lecture en cours : plusieurs demandes simultanées la partagent (le rattrapage ne doit pas se doubler). */
let aClasserEnCours: Promise<VueAClasser> | null = null;

function aClasser(): Promise<VueAClasser> {
  aClasserEnCours ??= calculerAClasser().finally(() => (aClasserEnCours = null));
  return aClasserEnCours;
}

async function calculerAClasser(): Promise<VueAClasser> {
  const { joursAClasser: jours, debutAClasser: debut, seuilDiffusion, reglesIntegrees: integrees } = await lireReglages();
  // Une seule période (12/12/2026) : la date de début si elle est réglée (à 0 h, heure locale ;
  // JOURS_A_CLASSER_MAX jours en arrière au plus), sinon les N derniers jours.
  const parDebut = debut ? new Date(`${debut}T00:00`) : undefined;
  const plancher = new Date(Date.now() - JOURS_A_CLASSER_MAX * JOUR_MS);
  const depuis = parDebut ? (parDebut > plancher ? parDebut : plancher) : new Date(Date.now() - jours * JOUR_MS);
  const debutEffectif = parDebut ? jourLocalIso(depuis) : "";
  const moi = await adressesUtilisateur();
  // Mails rangés dans un dossier Thunderbird associé pendant que Thunderbird était fermé.
  await rattraperDossiersTb().catch((e) => console.warn("Argos : rattrapage des dossiers Thunderbird", e));
  const ecartes = await lireEcartes();
  const convs = new Map((await getAll("conversations")).map((c) => [c.id, c]));
  // Conversations suivies : rattachées à au moins un dossier non archivé.
  const archives = await dossiersArchives();
  const suivies = new Set((await getAll("rattachements")).filter((r) => !archives.has(r.dossierId)).map((r) => r.conversationId));
  const convParId = new Map<string, Conversation>();
  for (const c of convs.values()) if (suivies.has(c.id)) for (const id of c.messageIds) convParId.set(id, c);
  // Toutes les conversations (suivies ou non) et les mails détachés : comme conversationDuMail.
  const toutesParId = new Map<string, Conversation>();
  const detaches = new Map<string, string>();
  for (const c of convs.values()) {
    for (const id of c.messageIds) if (!toutesParId.has(id)) toutesParId.set(id, c);
    for (const id of c.detaches ?? []) detaches.set(id, c.id);
  }

  const deMoi = (m: EnteteRecent) => moi.has(adresseDe(m.author)) || !!m.folder?.specialUse?.includes("sent");
  const candidats: { m: EnteteRecent; refs: string[]; liste: boolean }[] = [];
  const aRattraper: EnteteRecent[] = [];
  const recents = (await mailsRecents(depuis)).filter((m) => !convParId.has(m.headerMessageId));
  // Mails détachés « à classer plus tard » : quels que soient leur date et leur dossier.
  const detachesAClasser = await lireDetachesAClasser();
  const classesDepuis = Object.keys(detachesAClasser).filter((id) => toutesParId.has(id));
  for (const id of classesDepuis) delete detachesAClasser[id];
  if (classesDepuis.length) await ecrireDetachesAClasser(detachesAClasser);
  const dejaLa = new Set(recents.map((m) => m.headerMessageId));
  const voulus = Object.entries(detachesAClasser)
    .filter(([id, d]) => !dejaLa.has(id) && (!d.ecarte || id in ecartes))
    .map(([id]) => id);
  if (voulus.length) recents.push(...((await chercherMails(voulus)).filter((m) => m !== undefined) as EnteteRecent[]));
  // Les références ne sont que dans les en-têtes complets : quelques mails à la fois.
  for (let i = 0; i < recents.length; i += 10) {
    await Promise.all(
      recents.slice(i, i + 10).map(async (m) => {
        try {
          const e = await entetesDe(m);
          // Le parent le plus proche est dans une conversation suivie : mail arrivé Thunderbird fermé.
          const conv = conversationDesParents(m.headerMessageId, e.proches, (id) => toutesParId.get(id), detaches);
          if (conv && suivies.has(conv.id)) aRattraper.push(m);
          else candidats.push({ m, ...e });
        } catch (err) {
          console.debug("Argos : en-têtes illisibles", m.headerMessageId, err);
        }
      }),
    );
  }
  // Rattrapage, un mail après l'autre (ils peuvent compléter la même conversation).
  for (const m of aRattraper.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())) {
    try {
      await suivreMail(m.id, deMoi(m));
    } catch (err) {
      console.error("Argos : rattrapage d'un mail", m.headerMessageId, err);
    }
  }

  // Règles « classer » : les mails arrivés pendant que Thunderbird était fermé (ou avant la règle).
  const regles = await reglesValides();
  if (regles.some((r) => r.action === "classer")) {
    const classes = new Set<string>();
    for (const c of [...candidats].sort((a, b) => new Date(a.m.date).getTime() - new Date(b.m.date).getTime())) {
      if (await appliquerRegles(c.m, regles)) classes.add(c.m.headerMessageId);
    }
    for (let i = candidats.length - 1; i >= 0; i--) if (classes.has(candidats[i].m.headerMessageId)) candidats.splice(i, 1);
  }

  // Fils : deux mails sont du même fil si l'un cite l'autre ou s'ils citent un même mail.
  const parent = new Map<string, string>();
  const racine = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  for (const c of candidats) parent.set(c.m.headerMessageId, c.m.headerMessageId);
  const porteur = new Map<string, string>();
  for (const c of candidats) porteur.set(c.m.headerMessageId, c.m.headerMessageId);
  for (const c of candidats) {
    for (const ref of c.refs) {
      const autre = porteur.get(ref);
      if (autre) parent.set(racine(c.m.headerMessageId), racine(autre));
      else porteur.set(ref, c.m.headerMessageId);
    }
  }
  const fils = new Map<string, typeof candidats>();
  for (const c of candidats) {
    const r = racine(c.m.headerMessageId);
    fils.set(r, [...(fils.get(r) ?? []), c]);
  }

  const ctx = await contexteSuggestions(convs);
  const cles = await clesDesComptes();
  const ecartees = await lireSuggestionsEcartees();
  const ecarteesSources = new Set(ecartees.filter((e) => e.source).map((e) => `${e.source}>${e.dossierId}`));
  const ecarteesFils = new Set(ecartees.filter((e) => e.fil).map((e) => `${e.fil}>${e.dossierId}`));
  const groupes: GroupeAClasser[] = [];
  for (const membres of fils.values()) {
    membres.sort((a, b) => new Date(a.m.date).getTime() - new Date(b.m.date).getTime());
    const mails: MailAClasser[] = membres.map(({ m }) => ({
      headerMessageId: m.headerMessageId,
      auteur: m.author,
      destinataires: [...(m.recipients ?? []), ...(m.ccList ?? [])],
      date: new Date(m.date).toISOString(),
      sujet: m.subject,
      deMoi: deMoi(m),
      ...(m.read === false && !deMoi(m) ? { nonLu: true } : {}),
      ...(cles.has(m.folder?.accountId ?? "") ? { compte: cles.get(m.folder?.accountId ?? "") } : {}),
    }));
    // Pourquoi un mail est une diffusion (undefined : c'est un mail ordinaire).
    const raisonDiffusion = (c: (typeof membres)[number], i: number): string | undefined => {
      if (c.liste) return "Liste de diffusion";
      if (NE_PAS_REPONDRE.test(adresseDe(c.m.author))) return "Automatique";
      const n = mails[i].destinataires.length;
      return n > seuilDiffusion ? `${n} destinataires` : undefined;
    };
    const raisons = membres.map(raisonDiffusion);
    // Règle intégrée « Repli des diffusions » désactivée : tout fil est traité comme un fil ordinaire.
    const diffusion = integrees.diffusion && !mails.some((m) => m.deMoi) && raisons.every((r) => r !== undefined);

    // Correspondants : l'expéditeur d'un mail reçu et les destinataires de mes mails comptent
    // double ; les autres destinataires d'un mail reçu, simple (sauf diffusion large).
    const correspondants = new Map<string, number>();
    const compter = (brut: string, poids: number) => {
      const a = analyserAdresse(brut);
      if (!a || moi.has(a.email) || NE_PAS_REPONDRE.test(a.email) || ctx.contacts.get(a.email)?.ignore) return;
      correspondants.set(a.email, Math.max(correspondants.get(a.email) ?? 0, poids));
    };
    for (const [i, c] of membres.entries()) {
      const large = c.liste || mails[i].destinataires.length > seuilDiffusion;
      if (!mails[i].deMoi) compter(c.m.author, 2);
      if (!large) for (const d of mails[i].destinataires) compter(d, mails[i].deMoi ? 2 : 1);
    }

    groupes.push({
      cle: mails[0].headerMessageId,
      sujet: mails[0].sujet,
      mails,
      dernier: mails[mails.length - 1].date,
      diffusion,
      ...(diffusion ? { raisonDiffusion: raisons[0] } : {}),
      ecarte: mails.every((m) => m.headerMessageId in ecartes),
      ...(mails.some((m) => m.headerMessageId in detachesAClasser) ? { detache: true } : {}),
      suggestions: marquerAmbiguite(
        avecRegles(
          suggerer(correspondants, ctx, new Set(mails.flatMap((m) => (m.compte ? [m.compte] : []))), ecarteesSources, integrees),
          membres.map((c) => c.m),
          regles,
          cles,
        ).filter((s) => !ecarteesFils.has(`${mails[0].headerMessageId}>${s.dossierId}`)),
      ),
    });
  }
  // Les fils détachés d'abord (envoyés ici exprès, souvent plus anciens que la période), puis par date.
  groupes.sort((a, b) => Number(!!b.detache) - Number(!!a.detache) || b.dernier.localeCompare(a.dernier));
  const apprentissage = await apprentissageAClasser(ctx).catch((e) => {
    console.warn("Argos : propositions de règles", e);
    return { propositions: [], promotions: [] };
  });
  const associationsTb = (await lireCorrespondancesTb()).length;
  return { groupes, jours, debut, debutEffectif, seuilDiffusion, apprentissage, associationsTb };
}

/**
 * Suggestions pour un mail qui n'est dans aucun dossier (bandeau, popup) : mêmes calculs que
 * pour un fil d'« À classer », sur ce seul mail. Diffusion (liste, adresse automatique, plus de
 * destinataires que le seuil) : seulement les règles.
 */
async function suggestionsDuMail(messageId: number): Promise<SuggestionAffichee[]> {
  const m: EnteteMail = await messenger.messages.get(messageId);
  if (estMailSauvegarde(m)) return [];
  const { seuilDiffusion, reglesIntegrees: integrees } = await lireReglages();
  const moi = await adressesUtilisateur();
  const e = await entetesDe(m); // remplit aussi entetesLus (List-Id, pour les règles)
  const destinataires = [...(m.recipients ?? []), ...(m.ccList ?? [])];
  const deMoi = moi.has(adresseDe(m.author)) || !!m.folder?.specialUse?.includes("sent");
  const large = e.liste || destinataires.length > seuilDiffusion;
  const diffusion = integrees.diffusion && !deMoi && (large || NE_PAS_REPONDRE.test(adresseDe(m.author)));

  const convs = new Map((await getAll("conversations")).map((c) => [c.id, c]));
  const ctx = await contexteSuggestions(convs);
  const cles = await clesDesComptes();
  const ecartees = await lireSuggestionsEcartees();
  const ecarteesSources = new Set(ecartees.filter((x) => x.source).map((x) => `${x.source}>${x.dossierId}`));
  // « Pas pour ce fil » : le fil est repéré par son plus ancien mail, ici le mail ou l'un de ceux qu'il cite.
  const fils = new Set([m.headerMessageId, ...e.refs]);
  const ecarteeIci = (dossierId: string) => ecartees.some((x) => x.fil && x.dossierId === dossierId && fils.has(x.fil));

  // Correspondants pondérés comme dans « À classer ».
  const correspondants = new Map<string, number>();
  if (!diffusion) {
    const compter = (brut: string, poids: number) => {
      const a = analyserAdresse(brut);
      if (!a || moi.has(a.email) || NE_PAS_REPONDRE.test(a.email) || ctx.contacts.get(a.email)?.ignore) return;
      correspondants.set(a.email, Math.max(correspondants.get(a.email) ?? 0, poids));
    };
    if (!deMoi) compter(m.author, 2);
    if (!large) for (const d of destinataires) compter(d, deMoi ? 2 : 1);
  }
  const compte = cles.get(m.folder?.accountId ?? "");
  const brutes = diffusion ? [] : suggerer(correspondants, ctx, new Set(compte ? [compte] : []), ecarteesSources, integrees);
  const suggestions = marquerAmbiguite(avecRegles(brutes, [m], await reglesValides(), cles).filter((x) => !ecarteeIci(x.dossierId)));
  return afficherSuggestions(suggestions);
}

/**
 * Suggestions pour une conversation déjà suivie (« Attribuer… », « Déplacer… ») : ses correspondants
 * (vus dans ses mails ; 2 points s'ils y sont dans au moins deux mails, sinon 1) et ses comptes, comme
 * dans « À classer », sans les règles (il faudrait relire les mails). Ses dossiers actuels sont exclus.
 */
async function suggestionsConversation(conversationId: string): Promise<SuggestionAffichee[]> {
  const conv = await get("conversations", conversationId);
  if (!conv) return [];
  const { reglesIntegrees: integrees } = await lireReglages();
  const moi = await adressesUtilisateur();
  const ctx = await contexteSuggestions(new Map((await getAll("conversations")).map((c) => [c.id, c])));
  const ecartees = await lireSuggestionsEcartees();
  const ecarteesSources = new Set(ecartees.filter((x) => x.source).map((x) => `${x.source}>${x.dossierId}`));
  const correspondants = new Map<string, number>();
  for (const c of conv.contacts ?? []) {
    const email = c.email.toLowerCase();
    if (moi.has(email) || NE_PAS_REPONDRE.test(email) || ctx.contacts.get(email)?.ignore) continue;
    correspondants.set(email, c.mails >= 2 ? 2 : 1);
  }
  const ici = new Set((await getByIndex("rattachements", "conversationId", conversationId)).map((r) => r.dossierId));
  const brutes = suggerer(correspondants, ctx, new Set(conv.comptes ?? []), ecarteesSources, integrees).filter((x) => !ici.has(x.dossierId));
  return afficherSuggestions(marquerAmbiguite(brutes));
}

/** Complète des suggestions avec leur dossier et leur domaine (les introuvables sont omises). */
async function afficherSuggestions(liste: SuggestionClassement[]): Promise<SuggestionAffichee[]> {
  const res: SuggestionAffichee[] = [];
  for (const x of liste) {
    const d = await get("dossiers", x.dossierId);
    const domaine = d ? await get("domaines", d.domaineId) : undefined;
    if (!d || !domaine) continue;
    const general = domaine.dossierGeneralId === d.id;
    res.push({ ...x, nom: general ? domaine.nom : d.nom, domaine, general });
  }
  return res;
}

/** Dossiers ouverts où un rattachement a changé en dernier (classement, changement d'état), `n` au plus. */
async function dossiersRecents(n = 5): Promise<string[]> {
  const generaux = new Set((await getAll("domaines")).map((d) => d.dossierGeneralId));
  const ouverts = new Set(
    (await getAll("dossiers")).filter((d) => d.etat !== "clos" && d.etat !== "archive" && !generaux.has(d.id)).map((d) => d.id),
  );
  const res: string[] = [];
  for (const r of (await getAll("rattachements")).sort((a, b) => b.etatDepuis.localeCompare(a.etatDepuis))) {
    if (ouverts.has(r.dossierId) && !res.includes(r.dossierId)) res.push(r.dossierId);
    if (res.length >= n) break;
  }
  return res;
}

/** Choix fait dans le bandeau, repris par la popup qu'il ouvre (oublié après quelques secondes). */
let preselectionPopup: { dossierId: string; le: number } | null = null;

/** Rattache à un dossier les conversations de mails de « À classer ». */
async function classer(headerMessageIds: string[], dossierId: string, etat: Rattachement["etat"], proposees?: string[]): Promise<BilanClassement> {
  return classerLots([{ headerMessageIds, dossierId, etat, proposees }]);
}

/**
 * Classe des lots de mails, chacun dans son dossier (« Tout classer » d'« À classer » : chaque fil
 * dans son dossier proposé), avec un seul « Annuler » pour l'ensemble.
 */
async function classerLots(lots: LotClassement[]): Promise<BilanClassement> {
  const prepares: LotPrepare[] = [];
  let erreurs = 0;
  for (const lot of lots) {
    const d = await get("dossiers", lot.dossierId);
    if (!d) {
      if (lots.length === 1) throw new Error("Dossier introuvable");
      erreurs += lot.headerMessageIds.length;
      continue;
    }
    const trouves = (await chercherMails(lot.headerMessageIds))
      .filter((m) => m !== undefined)
      // Du plus ancien au plus récent : chaque réponse retrouve la conversation par ses références.
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    erreurs += lot.headerMessageIds.length - trouves.length;
    prepares.push({ lot, d, trouves });
  }
  return classerPrepares(prepares, erreurs);
}

/** Un lot dont les mails sont trouvés (du plus ancien au plus récent) et le dossier lu. */
interface LotPrepare {
  lot: LotClassement;
  d: Dossier;
  trouves: EnteteMail[];
}

/**
 * Classe des lots prêts, avec un seul « Annuler » : « Classer… » et « Tout classer » de l'onglet,
 * popup de rattachement, clic droit sur une sélection.
 */
async function classerPrepares(prepares: LotPrepare[], erreursAvant: number): Promise<BilanClassement> {
  let erreurs = erreursAvant;
  // Pour « Annuler » : les conversations existantes de ces mails, et la liste des détachés à classer.
  const debut = new Date().toISOString();
  const existantes = new Set<string>();
  for (const { trouves } of prepares)
    for (const m of trouves) {
      const c = await conversationDuMail(m.id).catch(() => undefined);
      if (c) existantes.add(c.id);
    }
  const avant = await photographier(existantes);
  const detachesAvant = await lireDetachesAClasser();
  const toutes = new Set<string>();
  const dossiers = new Set<string>();
  for (const { lot, d, trouves } of prepares) {
    const conversations = new Map<string, EnteteMail[]>();
    for (const m of trouves) {
      try {
        const id = (await rattacherMail(m.id, d, lot.etat)).conversationId;
        conversations.set(id, [...(conversations.get(id) ?? []), m]);
      } catch (e) {
        erreurs++;
        console.error("Argos : classement d'un mail", m.headerMessageId, e);
      }
    }
    await noterClassements(conversations, d.id, { proposees: lot.proposees });
    for (const id of conversations.keys()) toutes.add(id);
    if (conversations.size) dossiers.add(d.id);
  }
  // Un mail classé n'a plus à être retenu comme écarté.
  const ids = prepares.flatMap((p) => p.lot.headerMessageIds);
  const ecartes = await lireEcartes();
  if (ids.some((id) => id in ecartes)) await ecarter(ids, false);
  if (!toutes.size) return { conversations: 0, erreurs, dossiers: 0 };
  for (const id of toutes) if (!avant.has(id)) avant.set(id, { ratts: [] });
  const detaches = Object.fromEntries(ids.filter((id) => id in detachesAvant).map((id) => [id, detachesAvant[id]]));
  const annulation = annulable(avant, await photographier(avant.keys()), { classementsDepuis: debut, detachesAClasser: detaches });
  return { conversations: toutes.size, erreurs, dossiers: dossiers.size, annulation };
}

// ---------------------------------------------------------------------------
// Dossiers de Thunderbird (1.6) : le rangement fait dans Thunderbird (à la main ou par des filtres)
// est jugé fiable. Une association « dossier Thunderbird → dossier d'Argos » (réglage
// `correspondancesTb`, dans les sauvegardes : clé du compte + chemin, jamais l'id Thunderbird) :
// - à l'import (vue « Depuis Thunderbird ») : les fils du dossier depuis une date y sont rattachés ;
// - ensuite : un mail qui y arrive (filtre, déplacement à la main) y est rattaché ; au calcul
//   d'« À classer », les mails rangés pendant que Thunderbird était fermé sont rattrapés.
// Rien n'est écrit dans Thunderbird. Calculs purs dans dossiers-thunderbird.ts.
// ---------------------------------------------------------------------------

const CLE_CORRESPONDANCES_TB = "correspondancesTb";
/** Rattrapage : mails datés jusqu'à ce délai avant le dernier passage (la date d'un mail est celle de l'envoi). */
const MARGE_RATTRAPAGE_TB_MS = 3 * JOUR_MS;
/** Dossiers jamais proposés (ni leurs sous-dossiers) : ce ne sont pas des rangements par sujet. */
const USAGES_EXCLUS_TB = ["trash", "junk", "drafts", "templates", "outbox", "sent", "archives"];

interface DossierTbConnu extends DossierTb {
  id: string;
}

interface DossierThunderbird {
  id: string;
  name: string;
  path: string;
  accountId?: string;
  specialUse?: string[];
  isVirtual?: boolean;
  isTag?: boolean;
  isUnified?: boolean;
  subFolders?: DossierThunderbird[];
}

/** Import en cours : le rattrapage attend (il toucherait les mêmes conversations). */
let importTbEnCours = false;

async function lireCorrespondancesTb(): Promise<CorrespondanceTb[]> {
  const v = await reglage(CLE_CORRESPONDANCES_TB);
  return Array.isArray(v) ? (v as CorrespondanceTb[]) : [];
}

async function ecrireCorrespondancesTb(l: CorrespondanceTb[]): Promise<void> {
  await put("reglages", { cle: CLE_CORRESPONDANCES_TB, valeur: l });
}

/** Comptes qui ont des dossiers de mails, dossiers locaux compris (clé « local » : son nom dépend de la langue). */
async function comptesAvecDossiers(): Promise<{ c: CompteThunderbird & { rootFolder?: DossierThunderbird }; cle: string }[]> {
  const liste: (CompteThunderbird & { rootFolder?: DossierThunderbird })[] = await messenger.accounts.list(false);
  return liste
    .filter((c) => !["rss", "nntp", "im"].includes(c.type))
    .map((c) => ({ c, cle: c.type === "none" ? "local" : cleCompte(c) }));
}

/** Tous les dossiers choisissables, par clé `compte|chemin` ; et l'arborescence pour la page. */
async function arborescenceTb(): Promise<{ index: Map<string, DossierTbConnu>; comptes: CompteTb[] }> {
  const index = new Map<string, DossierTbConnu>();
  const comptesTb: CompteTb[] = [];
  const associes = new Map((await lireCorrespondancesTb()).map((x) => [cleDossierTb(x.compte, x.chemin), x.dossierId]));
  for (const { c, cle } of await comptesAvecDossiers()) {
    if (!c.rootFolder) continue;
    let sous: DossierThunderbird[] = [];
    try {
      sous = await messenger.folders.getSubFolders(c.rootFolder.id, true);
    } catch (e) {
      console.warn("Argos : dossiers du compte", c.name, e);
      continue;
    }
    const noeuds: NoeudTb[] = [];
    const parcourir = (f: DossierThunderbird, profondeur: number, ancetres: string[]) => {
      if (f.isVirtual || f.isTag || f.isUnified || f.specialUse?.some((u) => USAGES_EXCLUS_TB.includes(u))) return;
      const choisissable = !f.specialUse?.includes("inbox");
      const k = cleDossierTb(cle, f.path);
      if (choisissable) index.set(k, { id: f.id, cle: k, compte: cle, chemin: f.path, nom: f.name, ancetres });
      noeuds.push({ cle: k, nom: f.name, chemin: f.path, profondeur, choisissable, ...(associes.has(k) ? { associeA: associes.get(k) } : {}) });
      for (const s of f.subFolders ?? []) parcourir(s, profondeur + 1, [...ancetres, f.name]);
    };
    for (const f of sous) parcourir(f, 0, []);
    // Même sans dossier de rangement : le compte est montré (et filtrable), avec une explication.
    comptesTb.push({ cle, nom: c.type === "none" ? "Dossiers locaux" : c.name, noeuds });
  }
  return { index, comptes: comptesTb };
}

/** Id Thunderbird d'un compte → sa clé (dossiers locaux compris). */
async function clesComptesTb(): Promise<Map<string, string>> {
  return new Map((await comptesAvecDossiers()).map(({ c, cle }) => [c.id, cle]));
}

function progressionTb(p: ProgressionTb): void {
  void messenger.runtime.sendMessage({ type: "avis:progressionTb", ...p } satisfies Avis).catch(() => {});
}

/** Mails d'un dossier Thunderbird depuis une date, ou tous (sans les indésirables), du plus ancien au plus récent. */
async function mailsDuDossierTb(folderId: string, depuis?: Date): Promise<EnteteRecent[]> {
  const res = new Map<string, EnteteRecent>();
  await pourChaqueMessage<EnteteRecent>(await messenger.messages.query({ folderId, ...(depuis ? { fromDate: depuis } : {}) }), async (m) => {
    // Les mails de sauvegarde d'Argos ne sont ni à classer ni à importer.
    if (!m.junk && m.headerMessageId && !res.has(m.headerMessageId) && !estMailSauvegarde(m)) res.set(m.headerMessageId, m);
  });
  return [...res.values()].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

/** Regroupe des mails en fils (l'un cite l'autre, ou ils citent un même mail). En-têtes lus au passage. */
async function filsDe(mails: EnteteRecent[], avancer: () => void): Promise<EnteteRecent[][]> {
  const refs = new Map<string, string[]>();
  for (let i = 0; i < mails.length; i += 10) {
    await Promise.all(
      mails.slice(i, i + 10).map(async (m) => {
        refs.set(m.headerMessageId, await entetesDe(m).then((e) => e.refs, () => []));
        avancer();
      }),
    );
  }
  const parent = new Map(mails.map((m) => [m.headerMessageId, m.headerMessageId]));
  const racine = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const porteur = new Map<string, string>();
  for (const m of mails) porteur.set(m.headerMessageId, m.headerMessageId);
  for (const m of mails) {
    for (const ref of refs.get(m.headerMessageId) ?? []) {
      const autre = porteur.get(ref);
      if (autre) parent.set(racine(m.headerMessageId), racine(autre));
      else porteur.set(ref, m.headerMessageId);
    }
  }
  const fils = new Map<string, EnteteRecent[]>();
  for (const m of mails) {
    const r = racine(m.headerMessageId);
    fils.set(r, [...(fils.get(r) ?? []), m]);
  }
  return [...fils.values()];
}

/** Contexte des propositions : domaines, dossiers proposables (avec leur établissement), établissements. */
async function contexteTb(): Promise<Omit<ContexteProposition, "correspondance" | "suggestion">> {
  const domaines = await getAll("domaines");
  const generaux = new Set(domaines.map((d) => d.dossierGeneralId));
  const champsEtab = new Map(domaines.map((d) => [d.id, d.champs.filter((c) => c.type === "etablissement").map((c) => c.id)]));
  return {
    domaines: domaines.map((d) => ({ id: d.id, nom: d.nom, dossierGeneralId: d.dossierGeneralId })),
    dossiers: (await getAll("dossiers"))
      .filter((d) => d.etat !== "archive" && !generaux.has(d.id))
      .map((d) => ({ id: d.id, nom: d.nom, domaineId: d.domaineId, uai: (champsEtab.get(d.domaineId) ?? []).map((c) => d.valeurs[c]).filter(Boolean) })),
    etablissements: (await getAll("etablissements")).filter((e) => !e.section),
  };
}

/** « AAAA-MM-JJ » → date locale à 0 h ; vide : pas de limite (« Tout »). */
const dateDepuisTb = (iso: string) => (iso ? new Date(`${iso}T00:00`) : undefined);

/** Aperçu : pour chaque dossier Thunderbird choisi, ses mails, ses fils et le dossier d'Argos proposé. */
async function analyserDossiersTb(cles: string[], depuisIso: string): Promise<AnalyseTb> {
  const depuis = dateDepuisTb(depuisIso);
  const { index } = await arborescenceTb();
  const correspondances = new Map((await lireCorrespondancesTb()).map((x) => [cleDossierTb(x.compte, x.chemin), x.dossierId]));
  const { seuilDiffusion, reglesIntegrees: integrees } = await lireReglages();
  const moi = await adressesUtilisateur();
  const convs = new Map((await getAll("conversations")).map((c) => [c.id, c]));
  const archives = await dossiersArchives();
  const suivies = new Set((await getAll("rattachements")).filter((r) => !archives.has(r.dossierId)).map((r) => r.conversationId));
  const suiviParId = new Set<string>();
  for (const c of convs.values()) if (suivies.has(c.id)) for (const id of c.messageIds) suiviParId.add(id);
  const ctx = await contexteSuggestions(convs);
  const base = await contexteTb();
  const ecarteesSources = new Set((await lireSuggestionsEcartees()).filter((x) => x.source).map((x) => `${x.source}>${x.dossierId}`));

  // D'abord la liste des mails de chaque dossier (rapide), pour annoncer le total.
  const lus: { f: DossierTbConnu; mails: EnteteRecent[]; erreur?: string }[] = [];
  for (const cle of cles) {
    const f = index.get(cle);
    if (!f) continue;
    try {
      lus.push({ f, mails: await mailsDuDossierTb(f.id, depuis) });
    } catch (e) {
      lus.push({ f, mails: [], erreur: e instanceof Error ? e.message : String(e) });
    }
  }
  const total = lus.reduce((n, x) => n + x.mails.length, 0);
  let fait = 0;
  progressionTb({ etape: "analyse", fait, total });

  const lignes: LigneAnalyseTb[] = [];
  for (const { f, mails, erreur } of lus) {
    const fils = await filsDe(mails, () => {
      if (++fait % 20 === 0) progressionTb({ etape: "analyse", fait, total });
    });
    // Correspondants pondérés comme dans « À classer », sur tous les mails du dossier.
    const correspondants = new Map<string, number>();
    const compter = (brut: string, poids: number) => {
      const a = analyserAdresse(brut);
      if (!a || moi.has(a.email) || NE_PAS_REPONDRE.test(a.email) || ctx.contacts.get(a.email)?.ignore) return;
      correspondants.set(a.email, (correspondants.get(a.email) ?? 0) + poids);
    };
    for (const m of mails) {
      const deMoi = moi.has(adresseDe(m.author));
      const destinataires = [...(m.recipients ?? []), ...(m.ccList ?? [])];
      if (!deMoi) compter(m.author, 2);
      if (destinataires.length <= seuilDiffusion && !entetesLus.get(m.headerMessageId)?.liste) for (const d of destinataires) compter(d, deMoi ? 2 : 1);
    }
    // Plafonné : un dossier de 300 mails ne doit pas rendre « sûre » la moindre personne.
    for (const [k, v] of correspondants) correspondants.set(k, Math.min(v, 4));
    const s = suggerer(correspondants, ctx, new Set([f.compte]), ecarteesSources, integrees)[0];
    const proposition = proposerCible(f, {
      ...base,
      ...(correspondances.has(f.cle) ? { correspondance: correspondances.get(f.cle) } : {}),
      ...(s && !base.domaines.some((d) => d.dossierGeneralId === s.dossierId) ? { suggestion: { dossierId: s.dossierId, force: s.force, raison: s.raison } } : {}),
    });
    const dernierDe = (fil: EnteteRecent[]) => new Date(fil[fil.length - 1].date).toISOString();
    lignes.push({
      dossier: { cle: f.cle, compte: f.compte, chemin: f.chemin, nom: f.nom, ancetres: f.ancetres },
      mails: mails.length,
      fils: fils.length,
      dejaSuivis: fils.filter((fil) => fil.some((m) => suiviParId.has(m.headerMessageId))).length,
      anciens: fils.filter((fil) => etatImport(dernierDe(fil), false) === "fait").length,
      ...(mails.length ? { dernier: new Date(mails[mails.length - 1].date).toISOString() } : {}),
      proposition,
      ...(erreur ? { erreur } : {}),
    });
  }
  progressionTb({ etape: "analyse", fait: total, total });
  return { depuis: depuisIso, lignes };
}

/** Dossier d'Argos visé par un choix ; crée le dossier demandé (nom, domaine, établissement). */
async function dossierDuChoix(cible: ChoixTb["cible"], crees: string[]): Promise<Dossier> {
  if (cible.type === "dossier") {
    const d = await get("dossiers", cible.dossierId);
    if (!d) throw new Error("Dossier introuvable : relancez l'analyse.");
    return d;
  }
  const dom = await get("domaines", cible.domaineId);
  if (!dom) throw new Error("Domaine introuvable : relancez l'analyse.");
  if (cible.type === "general") return assurerDossierGeneral(dom);
  const nom = cible.nom.trim();
  if (!nom) throw new Error("Un nouveau dossier doit avoir un nom.");
  // Même nom dans le domaine (deux dossiers Thunderbird vers le même nouveau dossier) : le même.
  const existant = (await getByIndex("dossiers", "domaineId", dom.id)).find((d) => d.nom === nom && d.etat !== "archive" && d.id !== dom.dossierGeneralId);
  if (existant) return existant;
  const champEtab = dom.champs.find((c) => c.type === "etablissement" && !c.masque);
  const maintenant = new Date().toISOString();
  const d: Dossier = {
    id: newId(),
    domaineId: dom.id,
    nom,
    etat: "actif",
    valeurs: cible.uai && champEtab ? { [champEtab.id]: cible.uai } : {},
    notes: "",
    creeLe: maintenant,
    modifieLe: maintenant,
  };
  await put("dossiers", d);
  crees.push(d.id);
  return d;
}

/**
 * Rattache un mail à un dossier par une association. Déjà dans ce dossier : le mail rejoint sa
 * conversation, l'état ne bouge pas. Sinon : rattaché, état d'après le dernier mail du fil.
 * Renvoie la conversation si un rattachement a été créé.
 */
async function rattacherParTb(m: EnteteMail, d: Dossier, moi: Set<string>): Promise<{ conversationId: string; nouveau: boolean }> {
  const conv = await conversationDuMail(m.id).catch(() => undefined);
  if (conv && (await getByIndex("rattachements", "conversationId", conv.id)).some((r) => r.dossierId === d.id)) {
    if (!conv.messageIds.includes(m.headerMessageId)) await creerOuCompleterConversation(m.id);
    return { conversationId: conv.id, nouveau: false };
  }
  const r = await rattacherMail(m.id, d, "a_traiter");
  const c = await get("conversations", r.conversationId);
  const dateMail = new Date(m.date).toISOString();
  const deMoi = moi.has(adresseDe(m.author)) || !!m.folder?.specialUse?.includes("sent");
  // Un mail plus ancien que le fil : l'état suit le dernier mail, inconnu ici (« À traiter » par prudence).
  const plusRecent = !!c && c.dernierMail > dateMail;
  r.etat = etatImport(plusRecent ? c.dernierMail : dateMail, plusRecent ? false : deMoi, !plusRecent && m.read === true);
  await put("rattachements", r);
  return { conversationId: r.conversationId, nouveau: true };
}

/** Import : rattache les fils des dossiers Thunderbird choisis, garde les associations. */
async function importerDossiersTb(choix: ChoixTb[], depuisIso: string): Promise<BilanImportTb> {
  if (importTbEnCours) throw new Error("Un import est déjà en cours.");
  importTbEnCours = true;
  try {
    const depuis = dateDepuisTb(depuisIso);
    const { index } = await arborescenceTb();
    await prendreInstantane("avant un import depuis les dossiers Thunderbird");
    const debut = new Date().toISOString();
    const moi = await adressesUtilisateur();
    // Photo de toutes les conversations avant (pour « Annuler ») : on ne sait pas encore lesquelles seront touchées.
    const ratts = await getAll("rattachements");
    const avantTout: Photo = new Map((await getAll("conversations")).map((c) => [c.id, { conv: c, ratts: [] as Rattachement[] }]));
    for (const r of ratts) avantTout.get(r.conversationId)?.ratts.push(r);
    const correspondancesAvant = await lireCorrespondancesTb();

    const crees: string[] = [];
    const aRattacher: { m: EnteteRecent; d: Dossier }[] = [];
    /** Dossier Thunderbird → dossier d'Argos. */
    const vise = new Map<string, { f: DossierTbConnu; d: Dossier }>();
    let erreurs = 0;
    for (const x of choix) {
      const f = index.get(x.cle);
      if (!f) {
        erreurs++;
        continue;
      }
      const d = await dossierDuChoix(x.cible, crees);
      vise.set(x.cle, { f, d });
      for (const m of await mailsDuDossierTb(f.id, depuis)) aRattacher.push({ m, d });
    }
    // Tous dossiers confondus, du plus ancien au plus récent : chaque réponse retrouve sa conversation.
    aRattacher.sort((a, b) => new Date(a.m.date).getTime() - new Date(b.m.date).getTime());
    const touchees = new Set<string>();
    const nouvelles = new Map<string, Map<string, EnteteMail[]>>(); // dossier → conversation → mails
    let fait = 0;
    progressionTb({ etape: "import", fait, total: aRattacher.length });
    for (const { m, d } of aRattacher) {
      try {
        const { conversationId, nouveau } = await rattacherParTb(m, d, moi);
        touchees.add(conversationId);
        const parConv = nouvelles.get(d.id) ?? new Map<string, EnteteMail[]>();
        if (nouveau || parConv.has(conversationId)) parConv.set(conversationId, [...(parConv.get(conversationId) ?? []), m]);
        nouvelles.set(d.id, parConv);
      } catch (e) {
        erreurs++;
        console.error("Argos : import d'un mail depuis Thunderbird", m.headerMessageId, e);
      }
      if (++fait % 10 === 0) progressionTb({ etape: "import", fait, total: aRattacher.length });
    }
    // État final de chaque nouveau rattachement, d'après le dernier mail du fil (tous dossiers lus).
    let conversations = 0;
    let faites = 0;
    for (const [dossierId, parConv] of nouvelles) {
      for (const [conversationId, mails] of parConv) {
        const r = (await getByIndex("rattachements", "conversationId", conversationId)).find((x) => x.dossierId === dossierId);
        const c = await get("conversations", conversationId);
        if (!r || !c) continue;
        const dernier = mails[mails.length - 1];
        const dernierDeMoi = new Date(dernier.date).toISOString() >= c.dernierMail && (moi.has(adresseDe(dernier.author)) || !!dernier.folder?.specialUse?.includes("sent"));
        // Tous les mails rattachés ici sont lus (mes envois comptent comme lus) : « Pour info ».
        const toutLu = mails.every((x) => x.read === true || moi.has(adresseDe(x.author)) || !!x.folder?.specialUse?.includes("sent"));
        r.etat = etatImport(c.dernierMail, dernierDeMoi, toutLu);
        r.etatDepuis = new Date().toISOString();
        await put("rattachements", r);
        conversations++;
        if (r.etat === "fait") faites++;
      }
      const cle = [...vise].find(([, v]) => v.d.id === dossierId)?.[0] ?? "";
      await noterClassements(parConv, dossierId, { par: `dossier-tb:${cle}` });
    }
    // Associations gardées (une par dossier Thunderbird ; la dernière l'emporte).
    const liste = await lireCorrespondancesTb();
    const maintenant = new Date().toISOString();
    for (const { f, d } of vise.values()) {
      const i = liste.findIndex((c) => c.compte === f.compte && c.chemin === f.chemin);
      const c: CorrespondanceTb = { id: i >= 0 ? liste[i].id : newId(), compte: f.compte, chemin: f.chemin, nom: f.nom, dossierId: d.id, creeLe: i >= 0 ? liste[i].creeLe : maintenant, vuLe: maintenant };
      if (i >= 0) liste[i] = c;
      else liste.push(c);
    }
    await ecrireCorrespondancesTb(liste);
    progressionTb({ etape: "import", fait: aRattacher.length, total: aRattacher.length });

    const avant: Photo = new Map([...touchees].map((id) => [id, avantTout.get(id) ?? { ratts: [] }]));
    const annulation = touchees.size
      ? annulable(avant, await photographier(touchees), { classementsDepuis: debut, dossiersCrees: crees, correspondancesTb: correspondancesAvant })
      : undefined;
    annoncerMailsArrives();
    rafraichirBandeaux();
    return { dossiersCrees: crees.length, conversations, faites, erreurs, correspondances: vise.size, ...(annulation ? { annulation } : {}) };
  } finally {
    importTbEnCours = false;
  }
}

/** Association active d'un dossier Thunderbird (dossier d'Argos existant et non archivé), sinon rien. */
async function correspondanceActive(folder: { accountId?: string; path?: string } | undefined): Promise<{ c: CorrespondanceTb; d: Dossier } | undefined> {
  if (!folder?.accountId || !folder.path) return undefined;
  const liste = await lireCorrespondancesTb();
  if (!liste.length) return undefined;
  const compte = (await clesComptesTb()).get(folder.accountId);
  const c = liste.find((x) => x.compte === compte && x.chemin === folder.path && !x.pause && !x.introuvable);
  const d = c ? await get("dossiers", c.dossierId) : undefined;
  return c && d && d.etat !== "archive" ? { c, d } : undefined;
}

/** Un mail qui arrive dans un dossier associé (filtre, déplacement, nouveau mail) : rattaché. */
async function suivreDossierTb(m: EnteteMail & { folder?: { accountId?: string; path?: string; specialUse?: string[] } }): Promise<boolean> {
  if (importTbEnCours) return false;
  const a = await correspondanceActive(m.folder);
  if (!a) return false;
  const { conversationId, nouveau } = await rattacherParTb(m, a.d, await adressesUtilisateur());
  if (nouveau) {
    await noterClassements(new Map([[conversationId, [m]]]), a.d.id, { par: `dossier-tb:${cleDossierTb(a.c.compte, a.c.chemin)}` });
    annoncerClassementAuto(a.d.id, conversationId);
  }
  return nouveau;
}

/**
 * Rattrapage (calcul d'« À classer ») : mails rangés dans un dossier associé pendant que Thunderbird
 * était fermé, depuis le dernier passage (moins une marge). Un mail déjà dans une conversation est
 * laissé : une conversation retirée d'un dossier à la main n'y revient pas.
 */
async function rattraperDossiersTb(): Promise<number> {
  if (importTbEnCours) return 0;
  const liste = await lireCorrespondancesTb();
  if (!liste.length) return 0;
  const { index } = await arborescenceTb();
  const connus = new Set<string>();
  for (const c of await getAll("conversations")) for (const id of c.messageIds) connus.add(id);
  const moi = await adressesUtilisateur();
  let n = 0;
  let change = false;
  for (const c of liste) {
    const f = index.get(cleDossierTb(c.compte, c.chemin));
    if (!f) {
      change ||= !c.introuvable;
      c.introuvable = true;
      continue;
    }
    if (c.introuvable) {
      delete c.introuvable;
      change = true;
    }
    const d = await get("dossiers", c.dossierId);
    if (c.pause || !d || d.etat === "archive") continue;
    const debut = new Date();
    const depuis = new Date(new Date(c.vuLe ?? c.creeLe).getTime() - MARGE_RATTRAPAGE_TB_MS);
    for (const m of await mailsDuDossierTb(f.id, depuis)) {
      if (connus.has(m.headerMessageId)) continue;
      try {
        const { conversationId, nouveau } = await rattacherParTb(m, d, moi);
        if (nouveau) {
          n++;
          await noterClassements(new Map([[conversationId, [m]]]), d.id, { par: `dossier-tb:${f.cle}` });
          annoncerClassementAuto(d.id, conversationId);
        }
        connus.add(m.headerMessageId);
      } catch (e) {
        console.error("Argos : rattrapage d'un dossier Thunderbird", m.headerMessageId, e);
      }
    }
    c.vuLe = debut.toISOString();
    change = true;
  }
  // Relu juste avant d'écrire : une association a pu être modifiée entre-temps (Options).
  if (change) {
    const actuelles = await lireCorrespondancesTb();
    for (const a of actuelles) {
      const x = liste.find((y) => y.id === a.id);
      if (!x) continue;
      if (x.vuLe) a.vuLe = x.vuLe;
      if (x.introuvable) a.introuvable = true;
      else delete a.introuvable;
    }
    await ecrireCorrespondancesTb(actuelles);
  }
  return n;
}

/** Options : les associations, avec ce qui les arrête. */
async function listerCorrespondancesTb(): Promise<CorrespondanceAffichee[]> {
  const domaines = new Map((await getAll("domaines")).map((d) => [d.id, d]));
  const res: CorrespondanceAffichee[] = [];
  for (const c of await lireCorrespondancesTb()) {
    const d = await get("dossiers", c.dossierId);
    const dom = d ? domaines.get(d.domaineId) : undefined;
    const general = !!dom && dom.dossierGeneralId === d?.id;
    const arret = !d
      ? "dossier d'Argos supprimé"
      : d.etat === "archive"
        ? "dossier d'Argos archivé"
        : c.introuvable
          ? "dossier Thunderbird introuvable (supprimé, ou renommé Thunderbird fermé)"
          : c.pause
            ? "en pause"
            : undefined;
    res.push({ ...c, dossierNom: d ? (general ? `${dom!.nom} (à attribuer plus tard)` : d.nom) : "", domaineNom: dom?.nom ?? "", ...(arret ? { arret } : {}) });
  }
  return res.sort((a, b) => `${a.compte}|${a.chemin}`.localeCompare(`${b.compte}|${b.chemin}`, "fr"));
}

async function modifierCorrespondanceTb(id: string, m: { pause?: boolean; supprimer?: boolean }): Promise<CorrespondanceAffichee[]> {
  const liste = await lireCorrespondancesTb();
  const i = liste.findIndex((x) => x.id === id);
  if (i >= 0) {
    if (m.supprimer) liste.splice(i, 1);
    else if (m.pause !== undefined) {
      if (m.pause) liste[i].pause = true;
      else {
        delete liste[i].pause;
        // Reprise : on repart de maintenant (pas de rattrapage de ce qui est arrivé pendant la pause).
        liste[i].vuLe = new Date().toISOString();
      }
    }
    await ecrireCorrespondancesTb(liste);
  }
  return listerCorrespondancesTb();
}

// Dossier renommé ou déplacé dans Thunderbird : l'association suit (sous-dossiers compris).
async function dossierTbDeplace(avant: DossierThunderbird, apres: DossierThunderbird): Promise<void> {
  await donneesPretes;
  const liste = await lireCorrespondancesTb();
  if (!liste.length) return;
  const cles = await clesComptesTb();
  const ca = cles.get(avant.accountId ?? "");
  const cb = cles.get(apres.accountId ?? "");
  let change = false;
  for (const c of liste) {
    if (c.compte !== ca || !cb) continue;
    if (c.chemin === avant.path) {
      Object.assign(c, { compte: cb, chemin: apres.path, nom: apres.name });
      delete c.introuvable;
      change = true;
    } else if (c.chemin.startsWith(`${avant.path}/`)) {
      Object.assign(c, { compte: cb, chemin: apres.path + c.chemin.slice(avant.path.length) });
      change = true;
    }
  }
  if (change) await ecrireCorrespondancesTb(liste);
}
messenger.folders.onRenamed.addListener((a: DossierThunderbird, b: DossierThunderbird) => void dossierTbDeplace(a, b).catch((e) => console.error("Argos : dossier renommé", e)));
messenger.folders.onMoved.addListener((a: DossierThunderbird, b: DossierThunderbird) => void dossierTbDeplace(a, b).catch((e) => console.error("Argos : dossier déplacé", e)));
messenger.folders.onDeleted.addListener((f: DossierThunderbird) =>
  void (async () => {
    await donneesPretes;
    const liste = await lireCorrespondancesTb();
    const compte = (await clesComptesTb()).get(f.accountId ?? "");
    let change = false;
    for (const c of liste) {
      if (c.compte === compte && (c.chemin === f.path || c.chemin.startsWith(`${f.path}/`))) {
        c.introuvable = true;
        change = true;
      }
    }
    if (change) await ecrireCorrespondancesTb(liste);
  })().catch((e) => console.error("Argos : dossier supprimé", e)),
);

// Mails déplacés ou copiés (à la main ou par un filtre) dans un dossier associé : rattachés.
async function mailsRanges(liste: unknown): Promise<void> {
  await donneesPretes;
  if (!(await lireCorrespondancesTb()).length) return;
  let n = 0;
  await pourChaqueMessage<EnteteMail>(liste, async (m) => {
    if (await suivreDossierTb(m)) n++;
  });
  if (n) {
    annoncerMailsArrives();
    rafraichirBandeaux();
  }
}
messenger.messages.onMoved.addListener((_avant: unknown, apres: unknown) => void mailsRanges(apres).catch((e) => console.error("Argos : mails déplacés", e)));
messenger.messages.onCopied.addListener((_avant: unknown, apres: unknown) => void mailsRanges(apres).catch((e) => console.error("Argos : mails copiés", e)));

// ---------------------------------------------------------------------------
// Requêtes des pages
// ---------------------------------------------------------------------------

async function traiter(req: Requete, sender: { tab?: { id: number } }): Promise<unknown> {
  switch (req.type) {
    case "listerDomainesEtDossiers": {
      const domaines = (await getAll("domaines")).sort((a, b) => a.ordre - b.ordre);
      const aAttribuer: Record<string, number> = {};
      for (const dom of domaines) {
        if (dom.dossierGeneralId) aAttribuer[dom.id] = (await getByIndex("rattachements", "dossierId", dom.dossierGeneralId)).length;
      }
      const res: DomainesEtDossiers = { domaines, dossiers: await getAll("dossiers"), aAttribuer };
      return res;
    }

    case "rattachementDuMailAffiche": {
      // Appelé par le bandeau : le mail est celui de l'onglet qui envoie la requête.
      const id = sender.tab ? await mailAffiche(sender.tab.id) : undefined;
      if (!id) return { rattachements: [] };
      const info: InfoRattachement = await infoRattachement(id);
      // Dans aucun dossier : les dossiers proposés (une erreur ici ne doit pas priver le mail de bandeau).
      if (!info.rattachements.length) {
        info.suggestions = await suggestionsDuMail(id).catch((e) => {
          console.warn("Argos : suggestions du bandeau", e);
          return [];
        });
      }
      // L'expéditeur, s'il a une fiche renseignée dans l'annuaire.
      const header: EnteteMail = await messenger.messages.get(id);
      const adresse = analyserAdresse(header.author);
      const fiche = adresse ? await get("contacts", adresse.email) : undefined;
      const uai = adresse ? uaiDeAdresse(adresse.email) : undefined;
      const etab = uai ? await get("etablissements", uai) : undefined;
      // Adresse d'un établissement connu : c'est l'établissement qu'on montre (sa fiche), pas un contact.
      const mail = { headerMessageId: header.headerMessageId, sujet: (header as { subject?: string }).subject ?? "" };
      if (etab) return { messageId: id, ...info, mail, etablissementExpediteur: etab };
      // Sinon, la fiche de l'expéditeur seulement si l'utilisateur l'a renseignée
      // (le nom pré-rempli automatiquement ne compte pas).
      const renseignee = fiche && !fiche.ignore && (fiche.roles.length > 0 || !!fiche.telephone || fiche.modifieLe !== fiche.creeLe);
      return { messageId: id, ...info, mail, expediteur: renseignee ? fiche : undefined };
    }

    case "rattachementDuMail":
      return infoRattachement(req.messageId);

    // Popup (mail affiché) et clic droit (sélection) : comme « Classer… », avec un « Annuler ».
    case "rattacher":
    case "rattacherPlusieurs": {
      const d = await get("dossiers", req.dossierId);
      if (!d) throw new Error("Dossier introuvable");
      const messageIds = req.type === "rattacher" ? [req.messageId] : req.messageIds;
      const trouves: EnteteMail[] = [];
      let erreurs = 0;
      for (const messageId of messageIds) {
        try {
          trouves.push(await messenger.messages.get(messageId));
        } catch (e) {
          erreurs++;
          console.error("Argos : mail introuvable", messageId, e);
        }
      }
      // Du plus ancien au plus récent : les mails d'un même fil se regroupent dans sa conversation.
      trouves.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      const lot: LotClassement = {
        headerMessageIds: trouves.map((m) => m.headerMessageId),
        dossierId: d.id,
        etat: req.etat,
        ...(req.type === "rattacher" && req.proposees ? { proposees: req.proposees } : {}),
      };
      const bilan = await classerPrepares([{ lot, d, trouves }], erreurs);
      annoncerMailsArrives();
      if (req.type === "rattacherPlusieurs") rafraichirBandeaux();
      return bilan;
    }

    case "verifierDomaine": {
      await validerDomaine(req.domaine, await getAll("domaines"));
      return true;
    }

    case "creerDomaine": {
      const domaines = await getAll("domaines");
      const saisi = await validerDomaine(req.domaine, domaines);
      const dom: Domaine = {
        id: newId(),
        nom: saisi.nom,
        couleur: saisi.couleur,
        champs: champsAvecIds(saisi.champs, []),
        ...(saisi.description ? { description: saisi.description } : {}),
        ...(saisi.compteHabituel ? { compteHabituel: saisi.compteHabituel } : {}),
        ...(saisi.icone ? { icone: saisi.icone } : {}),
        ...(saisi.deplacements ? { deplacements: true } : {}),
        ordre: Math.max(0, ...domaines.map((d) => d.ordre)) + 1,
      };
      await put("domaines", dom);
      await assurerDossierGeneral(dom);
      return await get("domaines", dom.id);
    }

    case "modifierDomaine": {
      const domaines = await getAll("domaines");
      const dom = domaines.find((d) => d.id === req.domaineId);
      if (!dom) throw new Error("Domaine introuvable");
      const saisi = await validerDomaine(req.domaine, domaines.filter((d) => d.id !== dom.id));
      // Règle (29/11/2026) : après la création, on peut ajouter, renommer et réordonner des champs,
      // mais pas en retirer ni changer leur type (les valeurs des dossiers en dépendent).
      for (const ancien of dom.champs.filter((c) => !c.masque)) {
        const garde = saisi.champs.find((c) => c.id === ancien.id);
        if (!garde) throw new Error(`Le champ « ${ancien.label} » ne peut pas être retiré.`);
        // Exceptions (conversions uniques des valeurs) : un champ texte peut devenir « Établissement »,
        // un champ « Personne » peut devenir « Liste de personnes » (12/12/2026, sans perte).
        const conversionPermise =
          (ancien.type === "texte" && garde.type === "etablissement") || (ancien.type === "personne" && garde.type === "personnes");
        if (garde.type !== ancien.type && !conversionPermise) {
          throw new Error(`Le type du champ « ${ancien.label} » ne peut pas changer.`);
        }
      }
      // Un champ retiré est seulement masqué : ses valeurs restent dans les dossiers
      // (rien n'est effacé dans dossier.valeurs) et, remis avec le même libellé, il les retrouve.
      const visibles = champsAvecIds(saisi.champs, dom.champs);
      const masques = dom.champs
        .filter((c) => !visibles.some((v) => v.id === c.id))
        .map((c) => ({ ...c, masque: true }));
      const modifie: Domaine = {
        ...dom,
        nom: saisi.nom,
        couleur: saisi.couleur,
        champs: [...visibles, ...masques],
        ...(saisi.description !== undefined ? { description: saisi.description } : {}),
      };
      if (saisi.compteHabituel !== undefined) {
        if (saisi.compteHabituel) modifie.compteHabituel = saisi.compteHabituel;
        else delete modifie.compteHabituel;
      }
      if (saisi.icone !== undefined) {
        if (saisi.icone) modifie.icone = saisi.icone;
        else delete modifie.icone;
      }
      if (saisi.deplacements !== undefined) {
        if (saisi.deplacements) modifie.deplacements = true;
        else delete modifie.deplacements;
      }
      await put("domaines", modifie);
      const res: DomaineModifie = { domaine: modifie };
      for (const ancien of dom.champs.filter((c) => !c.masque && c.type === "texte")) {
        const nouveau = modifie.champs.find((c) => c.id === ancien.id);
        if (nouveau?.type === "etablissement") res.conversion = await convertirEnEtablissement(dom.id, nouveau);
      }
      for (const ancien of dom.champs.filter((c) => !c.masque && c.type === "personne")) {
        const nouveau = modifie.champs.find((c) => c.id === ancien.id);
        if (nouveau?.type === "personnes") await convertirEnListeDePersonnes(dom.id, nouveau.id);
      }
      return res;
    }

    case "decrireDomaine": {
      const dom = await get("domaines", req.domaineId);
      if (!dom) throw new Error("Domaine introuvable");
      dom.description = req.description;
      await put("domaines", dom);
      return dom;
    }

    case "exporter": {
      const sauvegarde = await construireSauvegarde();
      // Le rappel de sauvegarde repart de maintenant (le fichier est téléchargé par la page).
      await put("reglages", { cle: "derniereSauvegarde", valeur: sauvegarde.exporteLe });
      return sauvegarde;
    }

    case "preparerSauvegardeMail":
      return preparerSauvegardeMail();

    case "sauvegardesMail":
      return etatSauvegardesMail(!!req.chercher);

    case "lireSauvegardeMail":
      return lireSauvegardeMail(req.headerMessageId);

    case "marquerSauvegardeMail":
      return marquerSauvegardeMail(req.headerMessageId, req.statut);

    case "phraseSauvegarde": {
      const v = await reglage(CLE_PHRASE);
      return typeof v === "string" && v ? v : null;
    }

    case "retenirPhrase":
      if (req.phrase) await put("reglages", { cle: CLE_PHRASE, valeur: req.phrase });
      else await remove("reglages", CLE_PHRASE);
      return null;

    case "reglagesOrdinateur":
      return reglagesOrdinateur();

    case "importerReglagesOrdinateur":
      return importerReglagesOrdinateur(req.reglages);

    case "sauvegardeAvantMaj":
      // Absent = actif (il faut aussi la permission « downloads », vérifiée par la page).
      return (await reglage(CLE_SAUVEGARDE_AVANT_MAJ)) !== false;

    case "reglerSauvegardeAvantMaj":
      await put("reglages", { cle: CLE_SAUVEGARDE_AVANT_MAJ, valeur: req.actif });
      return req.actif;

    case "infosMiseAJour":
      return infosMiseAJour();

    case "verifierMiseAJour":
      return verifierMiseAJour();

    case "installerMiseAJour":
      // Recharge l'extension : Thunderbird installe la version en attente (les onglets d'Argos se ferment).
      setTimeout(() => messenger.runtime.reload(), 100);
      return true;

    case "lireInstantane": {
      const i = await get("instantanes", req.id);
      if (!i) throw new Error("Copie introuvable");
      // Téléchargée comme une sauvegarde : sans les agendas (adresses secrètes).
      const donnees = { ...i.donnees, reglages: i.donnees.reglages.filter((r) => !REGLAGES_LOCAUX.includes(r.cle)) };
      const sauvegarde: Sauvegarde = { format: "argos", version: i.schema, exporteLe: i.le, donnees };
      return sauvegarde;
    }

    case "restaurerInstantane":
      return restaurerInstantane(req.id);

    case "importer":
      return importer(req.contenu);

    case "comparerSauvegarde":
      return comparerSauvegarde(req.contenu);

    case "repartirDeZero":
      return repartirDeZero(req.garderReglages);

    case "lireReglages":
      return lireReglages();

    case "listerEtablissements": {
      const majLe = (await get("reglages", "etablissementsMajLe"))?.valeur;
      const res: ListeEtablissements = {
        etablissements: await getAll("etablissements"),
        majLe: typeof majLe === "string" ? majLe : null,
      };
      return res;
    }

    case "mettreAJourEtablissements":
      return telechargerEtablissements();

    case "ficheEtablissement":
      return ficheEtablissement(req.uai);

    case "ouvrirEtablissement":
      ficheDemandee = `etab:${req.uai.toUpperCase()}`;
      await ouvrirOnglet();
      await messenger.runtime.sendMessage({ type: "avis:ficheDemandee" } satisfies Avis).catch(() => {});
      return null;

    case "ouvrirDansNavigateur":
      // Seulement des liens web (OpenStreetMap, site ou fiche ONISEP d'un établissement), et le mail
      // de retour (« Un problème, une idée ? ») si la fenêtre de rédaction n'a pas pu s'ouvrir.
      if (!/^https?:\/\//.test(req.url) && !req.url.startsWith(`mailto:${CONTACT}?`)) throw new Error("Lien refusé");
      await messenger.windows.openDefaultBrowser(req.url);
      return null;

    case "protagonistesDuDossier":
      return protagonistesDuDossier(req.dossierId);

    case "annuaire":
      return annuaire();

    case "listerContacts":
      return (await getAll("contacts")).filter((c) => !c.ignore);

    case "ficheContact":
      return ficheContact(req.email);

    case "modifierContact": {
      const c = await get("contacts", req.email);
      if (!c) throw new Error("Contact introuvable");
      const m = req.modifs;
      if (m.nom !== undefined) c.nom = m.nom.trim();
      if (m.prenom !== undefined) c.prenom = m.prenom.trim();
      if (m.telephone !== undefined) c.telephone = m.telephone.trim();
      if (m.roles !== undefined) {
        c.roles = m.roles
          .map((r) => ({
            fonction: r.fonction.trim(),
            lieu: r.lieu.trim(),
            ...(typeof r.uai === "string" && r.uai ? { uai: r.uai.toUpperCase() } : {}),
          }))
          .filter((r) => r.fonction || r.lieu);
      }
      if (m.ignore !== undefined) c.ignore = m.ignore;
      c.modifieLe = new Date().toISOString();
      await put("contacts", c);
      return c;
    }

    case "retirerDuDossier": {
      const d = await get("dossiers", req.dossierId);
      if (!d) throw new Error("Dossier introuvable");
      d.adressesRetirees = [...new Set([...(d.adressesRetirees ?? []), req.email.toLowerCase()])];
      await put("dossiers", d);
      return null;
    }

    case "retablirAdresses": {
      const d = await get("dossiers", req.dossierId);
      if (!d) throw new Error("Dossier introuvable");
      d.adressesRetirees = [];
      await put("dossiers", d);
      return null;
    }

    case "recalculerProtagonistes": {
      // Après un changement de seuil : tout sera recollecté à la prochaine consultation.
      for (const c of await getAll("conversations")) {
        delete c.contacts;
        delete c.contactsVus;
        await put("conversations", c);
      }
      return null;
    }

    case "ouvrirContact":
      ficheDemandee = `contact:${req.email.toLowerCase()}`;
      await ouvrirOnglet();
      await messenger.runtime.sendMessage({ type: "avis:ficheDemandee" } satisfies Avis).catch(() => {});
      return null;

    case "modifierReglages": {
      const integrees = req.reglages.reglesIntegrees;
      if (integrees !== undefined) {
        const actuelles = (await lireReglages()).reglesIntegrees;
        for (const [k, v] of Object.entries(integrees)) {
          if (REGLES_INTEGREES.some((r) => r.id === k) && typeof v === "boolean") actuelles[k as RegleIntegree] = v;
        }
        await put("reglages", { cle: "reglesIntegrees", valeur: actuelles });
        reglesModifiees();
      }
      const n = req.reglages.delaiRelanceJours;
      if (n !== undefined) {
        if (!Number.isInteger(n) || n < 1 || n > 90) throw new Error("Le délai de relance doit être entre 1 et 90 jours.");
        await put("reglages", { cle: "delaiRelanceJours", valeur: n });
      }
      const ne = req.reglages.delaiEcheanceJours;
      if (ne !== undefined) {
        if (!Number.isInteger(ne) || ne < 1 || ne > 90) throw new Error("Le délai des échéances doit être entre 1 et 90 jours.");
        await put("reglages", { cle: "delaiEcheanceJours", valeur: ne });
      }
      const seuil = req.reglages.seuilDiffusion;
      if (seuil !== undefined) {
        if (!Number.isInteger(seuil) || seuil < 2 || seuil > 500) throw new Error("Le seuil de diffusion large doit être entre 2 et 500.");
        await put("reglages", { cle: "seuilDiffusion", valeur: seuil });
      }
      const jours = req.reglages.joursAClasser;
      if (jours !== undefined) {
        if (!Number.isInteger(jours) || jours < 1 || jours > JOURS_A_CLASSER_MAX) {
          throw new Error(`La période « À classer » doit être entre 1 et ${JOURS_A_CLASSER_MAX} jours.`);
        }
        await put("reglages", { cle: "joursAClasser", valeur: jours });
      }
      const rappel = req.reglages.rappelSauvegardeJours;
      if (rappel !== undefined) {
        if (!Number.isInteger(rappel) || rappel < 0 || rappel > 90) throw new Error("Le rappel de sauvegarde doit être entre 0 et 90 jours.");
        await put("reglages", { cle: "rappelSauvegardeJours", valeur: rappel });
      }
      const debut = req.reglages.debutAClasser;
      if (debut !== undefined) {
        if (debut !== "" && !DATE_JOUR.test(debut)) throw new Error("Date de début invalide.");
        await put("reglages", { cle: "debutAClasser", valeur: debut });
      }
      const modeOptions = req.reglages.modeOptions;
      if (modeOptions !== undefined) {
        if (modeOptions !== "simple" && modeOptions !== "expert") throw new Error("Mode des options inconnu.");
        await put("reglages", { cle: "modeOptions", valeur: modeOptions });
      }
      const apparence = req.reglages.apparence;
      if (apparence !== undefined) {
        if (!APPARENCES.some((a) => a.id === apparence)) throw new Error("Apparence inconnue.");
        await put("reglages", { cle: "apparence", valeur: apparence });
      }
      return lireReglages();
    }

    case "supprimerDossier":
      return supprimerDossier(req.dossierId);

    case "supprimerDomaine":
      return supprimerDomaine(req.domaineId);

    case "prendreSelection": {
      const ids = selectionEnAttente;
      selectionEnAttente = [];
      return ids;
    }

    case "resumeDomaine": {
      // Le dossier « Général » n'est pas un dossier comme les autres : la page du domaine l'affiche à part.
      const domaines = req.domaineId ? [await get("domaines", req.domaineId)] : await getAll("domaines");
      const generaux = new Set(domaines.map((d) => d?.dossierGeneralId).filter(Boolean));
      const dossiers = (req.domaineId ? await getByIndex("dossiers", "domaineId", req.domaineId) : await getAll("dossiers")).filter(
        (d) => !generaux.has(d.id) && domaines.some((x) => x?.id === d.domaineId),
      );
      const ratts = (await getAll("rattachements")).filter((r) => !req.domaineId || r.domaineId === req.domaineId);
      const parDossier = new Map<string, typeof ratts>();
      for (const r of ratts) parDossier.set(r.dossierId, [...(parDossier.get(r.dossierId) ?? []), r]);
      const res: ResumeDossier[] = dossiers.map((dossier) => {
        const siens = parDossier.get(dossier.id) ?? [];
        return {
          dossier,
          aTraiter: siens.filter((r) => r.etat === "a_traiter").length,
          enAttente: siens.filter((r) => r.etat === "en_attente").length,
          total: siens.length,
          activite: siens.reduce((m, r) => (r.etatDepuis > m ? r.etatDepuis : m), dossier.modifieLe ?? ""),
        };
      });
      return res;
    }

    case "deplacer": {
      const r = await get("rattachements", req.rattachementId);
      const d = await get("dossiers", req.dossierId);
      if (!r || !d) throw new Error("Rattachement ou dossier introuvable");
      const avant = await photographier([r.conversationId]);
      const autres = await getByIndex("rattachements", "conversationId", r.conversationId);
      const deja = autres.find((x) => x.id !== r.id && x.dossierId === d.id);
      const correction = r.dossierId !== d.id ? await noterCorrection(r) : { marquee: false, pausees: [] };
      const suites: SuitesAnnulation = {
        ...(correction.marquee ? { corrections: [{ conversationId: r.conversationId, dossierId: r.dossierId }] } : {}),
        reglesPausees: correction.pausees,
      };
      if (deja) {
        // La conversation est déjà dans ce dossier : on garde ce rattachement-là.
        await remove("rattachements", r.id);
        return { ...deja, annulation: annulable(avant, await photographier([r.conversationId]), suites) };
      }
      r.dossierId = d.id;
      r.domaineId = d.domaineId;
      await put("rattachements", r);
      return { ...r, annulation: annulable(avant, await photographier([r.conversationId]), suites) };
    }

    case "detacher": {
      const r = await get("rattachements", req.rattachementId);
      if (!r) return null;
      const avant = await photographier([r.conversationId]);
      await remove("rattachements", r.id);
      const correction = await noterCorrection(r);
      // Plus aucun dossier : la conversation n'est plus suivie (les mails ne sont pas touchés).
      const reste = await getByIndex("rattachements", "conversationId", r.conversationId);
      if (!reste.length) await remove("conversations", r.conversationId);
      return {
        annulation: annulable(avant, await photographier([r.conversationId]), {
          ...(correction.marquee ? { corrections: [{ conversationId: r.conversationId, dossierId: r.dossierId }] } : {}),
          reglesPausees: correction.pausees,
        }),
      } satisfies ActionAnnulable;
    }

    case "creerDossier": {
      const maintenant = new Date().toISOString();
      const d: Dossier = {
        id: newId(),
        domaineId: req.domaineId,
        nom: req.nom.trim(),
        etat: "actif",
        valeurs: req.valeurs ?? {},
        ...(req.champsMasques?.length ? { champsMasques: [...new Set(req.champsMasques)] } : {}),
        notes: "",
        creeLe: maintenant,
        modifieLe: maintenant,
      };
      await put("dossiers", d);
      return d;
    }

    case "modifierDossier": {
      const d = await get("dossiers", req.dossierId);
      if (!d) throw new Error("Dossier introuvable");
      const domD = await get("domaines", d.domaineId);
      if (domD?.dossierGeneralId === d.id) throw new Error("Le dossier Général fait partie du domaine : il ne se modifie pas.");
      const m = req.modifs;
      if (m.nom !== undefined && m.nom.trim()) d.nom = m.nom.trim();
      if (m.etat && ["actif", "veille", "clos", "archive"].includes(m.etat) && m.etat !== d.etat) {
        // Archiver retient l'état d'avant ; « Désarchiver » le rend (voir dossiers.ts).
        if (m.etat === "archive") d.etatAvantArchive = d.etat as Exclude<EtatDossier, "archive">;
        else delete d.etatAvantArchive;
        d.etat = m.etat;
      }
      if (m.notes !== undefined) d.notes = m.notes;
      if (m.valeurs) d.valeurs = { ...d.valeurs, ...m.valeurs };
      if (m.champsMasques) {
        if (m.champsMasques.length) d.champsMasques = [...new Set(m.champsMasques)];
        else delete d.champsMasques;
      }
      d.modifieLe = new Date().toISOString();
      await put("dossiers", d);
      return d;
    }

    case "changerEtat": {
      const r = await get("rattachements", req.rattachementId);
      if (!r) throw new Error("Rattachement introuvable");
      const avant = await photographier([r.conversationId]);
      r.etat = req.etat;
      r.etatDepuis = new Date().toISOString();
      await put("rattachements", r);
      return { ...r, annulation: annulable(avant, await photographier([r.conversationId])) };
    }

    case "aClasser":
      return aClasser();

    case "classer":
      return classer(req.headerMessageIds, req.dossierId, req.etat, req.proposees);

    case "classerLots":
      return classerLots(req.lots);

    case "arborescenceTb":
      return (await arborescenceTb()).comptes;

    case "analyserDossiersTb":
      return analyserDossiersTb(req.cles, req.depuis);

    case "importerDossiersTb":
      return importerDossiersTb(req.choix, req.depuis);

    case "listerCorrespondancesTb":
      return listerCorrespondancesTb();

    case "modifierCorrespondanceTb":
      return modifierCorrespondanceTb(req.id, req);

    case "ecarter":
      await ecarter(req.headerMessageIds, req.ecarter);
      return null;

    case "documentsDuDossier":
      return documentsDuDossier(req.dossierId);

    case "liensDuDossier":
      return liensDuDossier(req.dossierId);

    case "ouvrirDocument": {
      const [m] = await chercherMails([req.headerMessageId]);
      if (!m || !sender.tab) return false;
      await messenger.messages.openAttachment(m.id, req.partName, sender.tab.id);
      return true;
    }

    case "ecarterSuggestion": {
      const e = req.ecartee;
      if (!e.dossierId || (!e.fil && !e.source)) throw new Error("Suggestion à écarter mal décrite.");
      const liste = await lireSuggestionsEcartees();
      liste.push({ ...e, le: new Date().toISOString() });
      await ecrireSuggestionsEcartees(liste);
      // Au journal : un refus de cette sorte de suggestion (bilan des suggestions, des règles).
      const source = req.refus ?? e.source;
      if (source) await modifierJournal((j) => j.push({ le: new Date().toISOString(), type: "refus", dossierId: e.dossierId, source })).catch(console.warn);
      reglesModifiees();
      return null;
    }

    case "listerSuggestionsEcartees":
      return (await lireSuggestionsEcartees()).filter((e) => e.source);

    case "retablirSuggestion": {
      // L'index est celui de la liste affichée (sources seulement).
      const tout = await lireSuggestionsEcartees();
      const cible = tout.filter((e) => e.source)[req.index];
      const reste = tout.filter((e) => e !== cible);
      await ecrireSuggestionsEcartees(reste);
      reglesModifiees();
      return reste.filter((e) => e.source);
    }

    case "listerRegles":
      return listerRegles();

    case "enregistrerRegle":
      await enregistrerRegle(req.regle);
      reglesModifiees();
      return listerRegles();

    case "supprimerRegle":
      await ecrireRegles((await lireRegles()).filter((r) => r.id !== req.id));
      reglesModifiees();
      return listerRegles();

    case "statsSuggestions":
      return statsSuggestions(await lireJournal());

    case "repondrePropositionRegle": {
      const reponses = await lireReponsesPropositions();
      reponses[req.cle] = req.jamais ? { jamais: true } : { reporteLe: new Date().toISOString() };
      await put("reglages", { cle: CLE_PROPOSITIONS_REGLES, valeur: reponses });
      return null;
    }

    case "repondrePromotion": {
      const regles = await lireRegles();
      const r = regles.find((x) => x.id === req.regleId);
      if (!r) throw new Error("Règle introuvable");
      const maintenant = new Date().toISOString();
      if (req.reponse === "oui") Object.assign(r, { action: "classer", modifieLe: maintenant });
      else if (req.reponse === "plusTard") r.promotionReporteeLe = maintenant;
      else r.promotionRefusee = true;
      await ecrireRegles(regles);
      reglesModifiees();
      return null;
    }

    case "vuPauseRegle": {
      const regles = await lireRegles();
      const r = regles.find((x) => x.id === req.regleId);
      if (r?.pauseAuto) {
        r.pauseAuto.vu = true;
        await ecrireRegles(regles);
      }
      return null;
    }

    case "regleDepuisMail": {
      const m: EnteteMail = await messenger.messages.get(req.messageId);
      const moi = await adressesUtilisateur();
      const recu = !moi.has(adresseDe(m.author));
      const destinataire = analyserAdresse(m.recipients?.[0] ?? "")?.email ?? "";
      regleDemandee = {
        conditions: recu ? { expediteur: adresseDe(m.author) } : { destinataire },
        dossierId: req.dossierId,
        etat: req.etat,
        action: "proposer",
      };
      await ouvrirOnglet();
      await messenger.runtime.sendMessage({ type: "avis:regleDemandee" } satisfies Avis).catch(() => {});
      return null;
    }

    case "prendreRegleDemandee": {
      const r = regleDemandee;
      regleDemandee = undefined;
      return r ?? null;
    }

    case "deplacerRegle": {
      const liste = await lireRegles();
      const i = liste.findIndex((r) => r.id === req.id);
      const j = i + req.sens;
      if (i >= 0 && j >= 0 && j < liste.length) [liste[i], liste[j]] = [liste[j], liste[i]];
      await ecrireRegles(liste);
      reglesModifiees();
      return listerRegles();
    }

    case "rechercher":
      return rechercher(req.texte, req.complet);

    case "vueAujourdhui":
      return vueAujourdhui();

    case "conversationsDuDossier":
      return lignes(await getByIndex("rattachements", "dossierId", req.dossierId));

    case "ouvrirConversation":
      return ouvrirConversation(req.conversationId);

    case "listerAgendas": {
      const cache = await lireCacheAgendas();
      return (await lireAgendasReglage()).map((a) => agendaAffiche(a, cache));
    }

    case "ajouterAgenda":
      return ajouterAgenda(req.nom, req.url, req.couleur);

    case "modifierAgenda": {
      const agendas = await lireAgendasReglage();
      const a = agendas.find((x) => x.id === req.id);
      if (!a) throw new Error("Agenda introuvable.");
      if (req.nom !== undefined && req.nom.trim()) a.nom = req.nom.trim();
      if (req.couleur) a.couleur = req.couleur;
      if (req.masque !== undefined) a.masque = req.masque;
      await put("reglages", { cle: CLE_AGENDAS, valeur: agendas });
      return agendaAffiche(a, await lireCacheAgendas());
    }

    case "supprimerAgenda": {
      await put("reglages", { cle: CLE_AGENDAS, valeur: (await lireAgendasReglage()).filter((a) => a.id !== req.id) });
      const cache = await lireCacheAgendas();
      delete cache[req.id];
      await put("reglages", { cle: CLE_CACHE_AGENDAS, valeur: cache });
      return (await lireAgendasReglage()).length;
    }

    case "vueAgenda":
      return vueAgenda(req.depuis, req.jours, !!req.forcer);

    case "rattacherRendezVous":
      return rattacherRendezVous(req.dossierId, req.cle, req.serie);

    case "retirerRendezVous":
      return retirerRendezVous(req.dossierId, req.uid, req.cle);

    case "rendezVousDuDossier":
      return rendezVousDuDossier(req.dossierId);

    case "garderRendezVousSupprimes":
      return garderRendezVousSupprimes(req.rdv);

    case "ajouterTache": {
      const t = await ajouterTache(req);
      // Depuis le bandeau : l'onglet « Mes dossiers » relit ses dossiers.
      if (req.mail) void messenger.runtime.sendMessage({ type: "avis:tachesModifiees" } satisfies Avis).catch(() => {});
      return t;
    }

    case "tachesDuDossier":
      return (await get("dossiers", req.dossierId))?.taches ?? [];

    case "modifierTache":
      return modifierTache(req);

    case "supprimerTache":
      return supprimerTache(req.dossierId, req.tacheId);

    case "messageries":
      return lireMessageries();

    case "enregistrerMessageries":
      return enregistrerMessageries(req.liste);

    case "ouvrirMessagerie":
      return ouvrirMessagerie(req.id);

    case "echeanceFaite": {
      const d = await get("dossiers", req.dossierId);
      if (!d) throw new Error("Dossier introuvable");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(req.date)) throw new Error("Date d'échéance invalide.");
      const faites = { ...(d.echeancesFaites ?? {}) };
      if (req.faite) faites[req.champId] = { date: req.date, faiteLe: jourLocalIso(new Date()) };
      else if (faites[req.champId]?.date === req.date) delete faites[req.champId];
      if (Object.keys(faites).length) d.echeancesFaites = faites;
      else delete d.echeancesFaites;
      // L'ancien « Vu » de ce champ est remplacé dans les deux cas.
      if (d.echeancesVues?.[req.champId] !== undefined) {
        const vues = { ...d.echeancesVues };
        delete vues[req.champId];
        if (Object.keys(vues).length) d.echeancesVues = vues;
        else delete d.echeancesVues;
      }
      d.modifieLe = new Date().toISOString();
      await put("dossiers", d);
      return d;
    }

    case "deplacementsDuDossier":
      return lignesDeplacements((l) => l.dossierId === req.dossierId || l.aussi.some((x) => x.id === req.dossierId));

    case "listerDeplacements": {
      const domaineId = req.domaineId;
      return lignesDeplacements(domaineId ? (l) => l.domaineId === domaineId || l.aussi.some((x) => x.domaineId === domaineId) : undefined);
    }

    case "enregistrerDeplacement":
      return enregistrerDeplacement(req);

    case "etapesDeplacement":
      return etapesDeplacement(req);

    case "tracerDeplacement":
      return tracerDeplacement(req.dossierId, req.deplacementId);

    case "supprimerDeplacement":
      return supprimerDeplacement(req.dossierId, req.deplacementId);

    case "lieuxDeplacement":
      return lireLieuxDeplacement();

    case "modifierLieuxDeplacement":
      if (req.domicile === null) await remove("reglages", CLE_DOMICILE);
      else await put("reglages", { cle: CLE_DOMICILE, valeur: lieuValide(req.domicile) });
      return lireLieuxDeplacement();

    case "etatIgn":
      return etatIgn();

    case "reglerIgn":
      await put("reglages", { cle: CLE_IGN, valeur: !!req.actif });
      return etatIgn();

    case "itineraireIgn":
      return itineraireIgn(req.points);

    case "geocoderIgn":
      return geocoderIgn(req.q);

    case "profil":
      return lireProfil();

    case "modifierProfil": {
      const profil = profilValide(req.profil, new Set((await getAll("domaines")).map((d) => d.id)));
      await put("reglages", { cle: CLE_PROFIL, valeur: profil });
      return profil;
    }

    case "etatStockage":
      return etatStockage();

    case "menageStockage":
      return menageStockage(req.action);

    case "statistiques":
      return statistiques(req.periode, req.domaineId);

    case "etatAssistant":
      return etatAssistant();

    case "reglerAssistant":
      return reglerAssistant(req);

    case "testerAssistant":
      return testerAssistant();

    case "preparerRapport":
      return preparerRapportDossier(req.dossierId, req.avecMails, req.avecNotes);

    case "supprimerRapport": {
      const d = await get("dossiers", req.dossierId);
      if (!d) throw new Error("Dossier introuvable.");
      d.rapports = (d.rapports ?? []).filter((r) => r.id !== req.rapportId);
      if (!d.rapports.length) delete d.rapports;
      await put("dossiers", d);
      return d;
    }

    case "envoyerAssistant":
      return envoyerAssistant(req.jeton);

    case "garderEveille":
      return true;

    case "oublierJournalAssistant":
      await put("reglages", { cle: CLE_JOURNAL_ASSISTANT, valeur: [] });
      return etatAssistant();

    case "toutesLesTaches":
      return tachesDesDossiers();

    case "annuler": {
      const a = annulations.get(req.jeton);
      annulations.delete(req.jeton);
      if (!a || a.expire < Date.now()) return { ok: false, message: "Trop tard pour annuler." } satisfies ResultatAnnulation;
      return a.annuler();
    }

    case "preparerDetachement":
      return preparerDetachement(req.headerMessageId);

    case "detacherMails": {
      const avant = await photographier([req.conversationId]);
      const detachesAvant = await lireDetachesAClasser();
      const bilan = await detacherMails(req.conversationId, req.headerMessageIds);
      if (bilan.mails) {
        bilan.annulation = annulable(avant, await photographier([req.conversationId]), {
          detachesAClasser: Object.fromEntries(req.headerMessageIds.map((id) => [id, detachesAvant[id] ?? null])),
        });
      }
      annoncerMailsArrives();
      rafraichirBandeaux();
      return bilan;
    }

    case "filDeConversation":
      return filDeConversation(req.conversationId);

    case "ouvrirMail":
      return ouvrirMail(req.headerMessageId);

    case "contenuDuMail":
      return contenuDuMail(req.headerMessageId);

    case "ouvrirMesDossiers":
      await ouvrirOnglet();
      return null;

    case "reporterRappelSauvegarde":
      await put("reglages", {
        cle: "rappelSauvegardeReporte",
        valeur: new Date(Date.now() + REPORT_RAPPEL_SAUVEGARDE_JOURS * JOUR_MS).toISOString(),
      });
      return null;

    case "listerComptes":
      return listerComptes();

    case "modifierCompte": {
      const comptes = ((await reglage(CLE_COMPTES)) ?? {}) as Record<string, ReglageCompte>;
      const r = { ...comptes[req.compteId] };
      const { suivi, nom, couleur } = req.modifs;
      if (suivi !== undefined) r.suivi = !!suivi;
      if (nom !== undefined) {
        const n = nom.trim();
        if (n.length > 30) throw new Error("Nom court : 30 caractères au plus.");
        r.nom = n;
      }
      if (couleur !== undefined) {
        if (!/^#[0-9a-f]{6}$/i.test(couleur)) throw new Error("Couleur invalide.");
        r.couleur = couleur.toLowerCase();
      }
      comptes[req.compteId] = r;
      await put("reglages", { cle: CLE_COMPTES, valeur: comptes });
      return listerComptes();
    }

    case "viderCaches":
      textesLus.clear();
      entetesLus.clear();
      piecesLues.clear();
      liensLus.clear();
      apercus.clear();
      return null;

    case "ouvrirOptions": {
      // Même chemin qu'une fiche demandée : l'onglet ouvert la lit à son chargement ou sur l'avis.
      ficheDemandee = "options";
      await ouvrirOnglet();
      await messenger.runtime.sendMessage({ type: "avis:ficheDemandee" } satisfies Avis).catch(() => {});
      return null;
    }

    case "ouvrirFiche": {
      ficheDemandee = req.dossierId;
      await ouvrirOnglet();
      // Si l'onglet était déjà ouvert, il ne se recharge pas : on le prévient.
      // (S'il vient de s'ouvrir, il lira la demande lui-même au chargement.)
      const avis: Avis = { type: "avis:ficheDemandee" };
      await messenger.runtime.sendMessage(avis).catch(() => {});
      return null;
    }

    case "prendreFicheDemandee": {
      // « Quoi de neuf » pas encore vu (onglet pas ouvert après la mise à jour) : il passe en premier.
      const aVoir = (await reglage(CLE_NOUVEAUTES_A_VOIR)) === versionArgos();
      const id = ficheDemandee ?? (aVoir ? "nouveautes" : undefined);
      ficheDemandee = undefined;
      if (id === "nouveautes" || aVoir) await remove("reglages", CLE_NOUVEAUTES_A_VOIR);
      return id ?? null;
    }

    case "aideClasser": {
      // Fenêtre « Classer… » / « Attribuer… » de l'onglet : suggestions (conversation suivie) et récents.
      const suggestions = req.conversationId
        ? await suggestionsConversation(req.conversationId).catch((e) => {
            console.warn("Argos : suggestions d'une conversation", e);
            return [];
          })
        : [];
      const res: AideRattachement = { suggestions, recents: await dossiersRecents() };
      return res;
    }

    case "aideAuRattachement": {
      const pre = preselectionPopup && Date.now() - preselectionPopup.le < 15_000 ? preselectionPopup.dossierId : undefined;
      preselectionPopup = null;
      let suggestions: SuggestionAffichee[] = [];
      if (req.messageId !== undefined && !(await infoRattachement(req.messageId)).rattachements.length) {
        suggestions = await suggestionsDuMail(req.messageId).catch((e) => {
          console.warn("Argos : suggestions de la popup", e);
          return [];
        });
      }
      const res: AideRattachement = { suggestions, recents: await dossiersRecents(), ...(pre ? { preselection: pre } : {}) };
      return res;
    }

    case "ouvrirPopupRattachement":
      preselectionPopup = req.dossierId ? { dossierId: req.dossierId, le: Date.now() } : null;
      // Renvoie false si Thunderbird refuse d'ouvrir la popup (le bandeau affiche alors une aide).
      return messenger.messageDisplayAction.openPopup().catch((e: unknown) => {
        console.warn("Argos : popup non ouverte", e);
        return false;
      });
  }
}

// ---------------------------------------------------------------------------
// Annuaire : protagonistes repérés dans les mails, une fiche par adresse
// ---------------------------------------------------------------------------

/** Adresses automatiques, jamais des personnes. */
const NE_PAS_REPONDRE =
  /^(no-?reply|ne-?pas-?repondre|nepasrepondre|do-?not-?reply|mailer-daemon|postmaster|bounces?)([.+_-]|@)/i;

/** Mail d'une liste de diffusion ou d'un envoi en masse (en-têtes List-*, Precedence). */
function estListe(h: Record<string, string[]>): boolean {
  return (
    ["list-id", "list-unsubscribe", "list-post"].some((k) => (h[k] ?? []).length > 0) ||
    /\b(bulk|list|junk)\b/i.test((h["precedence"] ?? []).join(" "))
  );
}

/** « Marie DUPONT <m.dupont@ac-x.fr> » → { email, nom affiché } ; undefined si pas d'adresse. */
function analyserAdresse(brut: string): { email: string; nomAffiche: string } | undefined {
  const m = brut.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  const email = (m ? m[2] : brut).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return undefined;
  const nomAffiche = (m ? m[1] : "").trim();
  return { email, nomAffiche: nomAffiche === email ? "" : nomAffiche };
}

/**
 * Propose nom et prénom à partir du nom affiché : « Marie DUPONT » → Marie / Dupont,
 * « DUPONT Marie » → Marie / Dupont, « Dupont, Marie » → Marie / Dupont, « Marie Dupont » → Marie / Dupont.
 */
function decouperNom(nomAffiche: string): { nom: string; prenom: string } {
  const propre = (s: string) =>
    s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, l: string) => sep + l.toUpperCase());
  const t = nomAffiche.trim();
  if (!t) return { nom: "", prenom: "" };
  if (t.includes(",")) {
    const [nom, prenom] = t.split(",", 2).map((x) => x.trim());
    return { nom: propre(nom), prenom: propre(prenom ?? "") };
  }
  const mots = t.split(/\s+/);
  const majuscules = mots.filter((w) => w.length > 1 && w === w.toUpperCase() && /\p{L}/u.test(w));
  if (majuscules.length && majuscules.length < mots.length) {
    return {
      nom: propre(majuscules.join(" ")),
      prenom: mots.filter((w) => !majuscules.includes(w)).join(" "),
    };
  }
  if (mots.length === 1) return { nom: propre(mots[0]), prenom: "" };
  return { nom: propre(mots.slice(1).join(" ")), prenom: mots[0] };
}

/** Crée la fiche d'une adresse si elle n'existe pas encore (pré-remplie depuis le nom affiché). */
async function assurerContact(email: string, nomAffiche: string): Promise<void> {
  const existant = await get("contacts", email);
  if (existant) {
    if (!existant.nomAffiche && nomAffiche) await put("contacts", { ...existant, nomAffiche });
    return;
  }
  const maintenant = new Date().toISOString();
  // Adresse d'établissement (« Collège Pasteur ») : pas de nom ni prénom de personne.
  const { nom, prenom } = uaiDeAdresse(email) ? { nom: "", prenom: "" } : decouperNom(nomAffiche);
  const c: Contact = { email, nomAffiche, nom, prenom, telephone: "", roles: [], creeLe: maintenant, modifieLe: maintenant };
  await put("contacts", c);
}

/**
 * Ajoute à la conversation les adresses d'un mail (une seule fois par mail).
 * Exclus : l'utilisateur, les adresses automatiques ; pour une diffusion large (en-têtes de
 * liste, ou plus de N destinataires), seul l'expéditeur est gardé. Jamais les Cci.
 * Ne sauvegarde pas la conversation : c'est à l'appelant de le faire.
 */
async function collecterContacts(
  conv: Conversation,
  header: EnteteMail,
  full: { headers?: Record<string, string[]> },
): Promise<void> {
  conv.contactsVus ??= [];
  if (conv.contactsVus.includes(header.headerMessageId)) return;
  const moi = await adressesUtilisateur();
  const { seuilDiffusion } = await lireReglages();
  const liste = estListe(full.headers ?? {});
  const destinataires = [...(header.recipients ?? []), ...(header.ccList ?? [])];
  const large = liste || destinataires.length > seuilDiffusion;

  const vues = new Map<string, string>();
  for (const brut of [header.author, ...(large ? [] : destinataires)]) {
    const a = analyserAdresse(brut ?? "");
    if (!a || moi.has(a.email) || NE_PAS_REPONDRE.test(a.email)) continue;
    if (!vues.has(a.email)) vues.set(a.email, a.nomAffiche);
  }
  const date = new Date(header.date).toISOString();
  conv.contacts ??= [];
  for (const [email, nomAffiche] of vues) {
    let c = conv.contacts.find((x) => x.email === email);
    if (!c) conv.contacts.push((c = { email, mails: 0, dernier: date }));
    c.mails++;
    if (date > c.dernier) c.dernier = date;
    await assurerContact(email, nomAffiche);
  }
  conv.contactsVus.push(header.headerMessageId);
}

/**
 * Conversation dont tous les mails n'ont pas encore été collectés (antérieure à l'annuaire,
 * ou après « Recalculer ») : on retrouve ses mails dans Thunderbird et on les collecte.
 */
async function completerContacts(conv: Conversation): Promise<Conversation> {
  const dejaVus = new Set(conv.contactsVus ?? []);
  const aVoir = conv.messageIds.filter((id) => !dejaVus.has(id));
  if (conv.contactsVus && !aVoir.length) return conv;
  for (const m of await chercherMails(aVoir)) {
    if (!m) continue;
    try {
      await collecterContacts(conv, m, await messenger.messages.getFull(m.id));
    } catch (e) {
      console.debug("Argos : collecte des adresses impossible", m.headerMessageId, e);
    }
  }
  // Les Message-ID introuvables (mails cités mais absents) ne seront pas recherchés à chaque fois.
  conv.contactsVus = [...new Set([...(conv.contactsVus ?? []), ...aVoir])];
  conv.contacts ??= [];
  await put("conversations", conv);
  return conv;
}

/** Additionne l'activité de plusieurs conversations, par adresse. */
function cumuler(convs: Conversation[]): Map<string, { mails: number; dernier: string }> {
  const total = new Map<string, { mails: number; dernier: string }>();
  for (const conv of convs) {
    for (const c of conv.contacts ?? []) {
      const t = total.get(c.email) ?? { mails: 0, dernier: "" };
      t.mails += c.mails;
      if (c.dernier > t.dernier) t.dernier = c.dernier;
      total.set(c.email, t);
    }
  }
  return total;
}

/** Conversations d'un ensemble de rattachements, complétées si besoin. */
async function conversationsCompletes(ratts: Rattachement[]): Promise<Conversation[]> {
  const res: Conversation[] = [];
  for (const id of new Set(ratts.map((r) => r.conversationId))) {
    const conv = await get("conversations", id);
    if (conv) res.push(await completerContacts(conv));
  }
  return res;
}

async function protagonistesDuDossier(dossierId: string): Promise<ProtagonistesDuDossier> {
  const d = await get("dossiers", dossierId);
  if (!d) throw new Error("Dossier introuvable");
  const retirees = new Set(d.adressesRetirees ?? []);
  const convs = await conversationsCompletes(await getByIndex("rattachements", "dossierId", dossierId));
  const protagonistes: Protagoniste[] = [];
  const etablissements: ProtagonistesDuDossier["etablissements"] = [];
  for (const [email, activite] of cumuler(convs)) {
    if (retirees.has(email)) continue;
    const contact = await get("contacts", email);
    if (!contact || contact.ignore) continue;
    // Adresse d'établissement : à part (ce n'est pas une personne).
    const uai = uaiDeAdresse(email);
    if (uai) etablissements.push({ contact, uai, ...activite });
    else protagonistes.push({ contact, ...activite });
  }
  const ordre = (a: Protagoniste, b: Protagoniste) => b.mails - a.mails || b.dernier.localeCompare(a.dernier);
  protagonistes.sort(ordre);
  etablissements.sort(ordre);
  return { protagonistes, etablissements, retirees: retirees.size };
}

/** Tout l'annuaire, avec pour chaque personne ses dossiers (où elle n'a pas été retirée). */
async function annuaire(): Promise<LigneAnnuaire[]> {
  const ratts = await getAll("rattachements");
  const dossiers = new Map((await getAll("dossiers")).map((d) => [d.id, d]));
  const generaux = new Set((await getAll("domaines")).map((d) => d.dossierGeneralId));
  const convs = await conversationsCompletes(ratts);
  const dossiersDeConv = new Map<string, string[]>();
  for (const r of ratts) dossiersDeConv.set(r.conversationId, [...(dossiersDeConv.get(r.conversationId) ?? []), r.dossierId]);

  const lignes = new Map<string, LigneAnnuaire>();
  for (const contact of await getAll("contacts")) {
    lignes.set(contact.email, { contact, mails: 0, dernier: "", dossiers: [], domaineIds: [] });
  }
  for (const conv of convs) {
    for (const c of conv.contacts ?? []) {
      const l = lignes.get(c.email);
      if (!l) continue;
      l.mails += c.mails;
      if (c.dernier > l.dernier) l.dernier = c.dernier;
      for (const dossierId of dossiersDeConv.get(conv.id) ?? []) {
        const d = dossiers.get(dossierId);
        if (!d || d.etat === "archive" || (d.adressesRetirees ?? []).includes(c.email)) continue;
        if (!l.domaineIds.includes(d.domaineId)) l.domaineIds.push(d.domaineId);
        if (generaux.has(d.id)) continue;
        if (!l.dossiers.some((x) => x.id === d.id)) l.dossiers.push({ id: d.id, nom: d.nom, domaineId: d.domaineId });
      }
    }
  }
  return [...lignes.values()].sort((a, b) => nomTri(a.contact).localeCompare(nomTri(b.contact), "fr"));
}

function nomTri(c: Contact): string {
  return `${c.nom} ${c.prenom} ${c.nomAffiche} ${c.email}`.trim().toLowerCase();
}

async function ficheContact(email: string): Promise<FicheContact> {
  const tout = await annuaire();
  const ligne = tout.find((l) => l.contact.email === email.toLowerCase());
  if (!ligne) throw new Error("Contact introuvable");
  const fonctions = new Set<string>();
  const lieux = new Set<string>();
  for (const l of tout) {
    for (const r of l.contact.roles) {
      if (r.fonction) fonctions.add(r.fonction);
      if (r.lieu) lieux.add(r.lieu);
    }
  }
  const tri = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b, "fr"));
  return { ...ligne, suggestions: { fonctions: tri(fonctions), lieux: tri(lieux) } };
}

// ---------------------------------------------------------------------------
// Agendas Google en lecture seule (adresse iCal secrète ou publique)
// Seule connexion : télécharger ce fichier depuis calendar.google.com (permission demandée au premier
// agenda). Rien n'est jamais écrit chez Google. Les adresses (secrètes) restent sur cet ordinateur :
// ni dans les sauvegardes exportées, ni renvoyées entières aux pages.
// ---------------------------------------------------------------------------

const CLE_AGENDAS = "agendas";
const CLE_CACHE_AGENDAS = "agendaCache";
/** Réglages propres à cet ordinateur : hors des sauvegardes, gardés lors d'un import ou d'une restauration. */
const REGLAGES_LOCAUX = [CLE_AGENDAS, CLE_CACHE_AGENDAS, "assistant", "assistantJournal", "deplacementDomicile", "itinerairesIgn", "sauvegardeAvantMaj", CLE_MESSAGERIES,
  // Sauvegarde par mail (CLE_MACHINE, CLE_SAUVEGARDES_MAIL, définies plus bas) : propres à cet ordinateur.
  "machineArgos", "sauvegardesMail", "phraseSauvegarde"];
/**
 * Fichier « réglages de cet ordinateur » (chiffré) : ce qui se reconfigure à la main après une perte de
 * la base. Pas le cache ni le journal (ils se refont), ni l'identifiant de l'ordinateur (copié ailleurs,
 * deux ordinateurs se croiraient le même), ni la phrase de passe (la clé avec ce qu'elle protège).
 */
const REGLAGES_ORDINATEUR = [CLE_AGENDAS, "assistant", "deplacementDomicile", "itinerairesIgn", "sauvegardeAvantMaj", CLE_MESSAGERIES];
/** Relecture au plus toutes les 30 minutes (à la demande d'une vue), ou sur « Actualiser ». */
const FRAICHEUR_AGENDA_MS = 30 * 60 * 1000;
/** Période gardée : de 60 jours avant aujourd'hui à 180 jours après. */
const AGENDA_JOURS_AVANT = 60;
const AGENDA_JOURS_APRES = 180;
const TAILLE_MAX_AGENDA = 20 * 1024 * 1024;

interface AgendaReglage {
  id: string;
  nom: string;
  couleur: string;
  url: string;
  masque?: boolean;
}
type CacheAgendas = Record<string, { lu?: string; erreur?: string; evenements: EvenementAgenda[] }>;

async function lireAgendasReglage(): Promise<AgendaReglage[]> {
  const v = await reglage(CLE_AGENDAS);
  return Array.isArray(v) ? (v as AgendaReglage[]) : [];
}

async function lireCacheAgendas(): Promise<CacheAgendas> {
  const v = await reglage(CLE_CACHE_AGENDAS);
  return v && typeof v === "object" ? (v as CacheAgendas) : {};
}

function agendaAffiche(a: AgendaReglage, cache: CacheAgendas): AgendaAffiche {
  const c = cache[a.id];
  return {
    id: a.id,
    nom: a.nom,
    couleur: a.couleur,
    masque: !!a.masque,
    adresseCourte: `…/${a.url.split("/").slice(-2).join("/").replace(/private-[^/]+/, "private-…")}`,
    secret: /\/private-[^/]+\/basic\.ics$/.test(a.url),
    ...(c?.lu ? { lu: c.lu } : {}),
    ...(c?.erreur ? { erreur: c.erreur } : {}),
  };
}

/** Télécharge et lit un agenda ; l'erreur est rendue en clair (jamais l'adresse). */
async function telechargerAgenda(url: string, id: string): Promise<EvenementAgenda[]> {
  if (!MOTIF_ADRESSE_AGENDA.test(url)) throw new Error("Adresse refusée : seules les adresses iCal de Google Agenda sont acceptées.");
  if (!(await messenger.permissions.contains({ origins: [ORIGINE_GOOGLE_AGENDA] }))) {
    throw new Error("Argos n'a pas l'autorisation de lire Google Agenda (Options → Agendas pour la redonner).");
  }
  let rep: Response;
  try {
    rep = await fetch(url, { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" });
  } catch {
    throw new Error("Google Agenda ne répond pas (pas de connexion ?).");
  }
  if (!new URL(rep.url).hostname.endsWith("google.com")) throw new Error("Réponse inattendue : redirigée hors de Google.");
  if (rep.status === 404) throw new Error("Adresse introuvable : a-t-elle été réinitialisée dans Google Agenda ?");
  if (!rep.ok) throw new Error(`Google Agenda a répondu ${rep.status}.`);
  const texte = await rep.text();
  if (texte.length > TAILLE_MAX_AGENDA) throw new Error("Agenda trop volumineux.");
  const maintenant = Date.now();
  try {
    return lireAgenda(texte, id, new Date(maintenant - AGENDA_JOURS_AVANT * JOUR_MS), new Date(maintenant + AGENDA_JOURS_APRES * JOUR_MS));
  } catch (e) {
    throw new Error(e instanceof Error && /iCal/.test(e.message) ? e.message : "Agenda illisible (format iCal attendu).");
  }
}

let lectureAgendas: Promise<void> | null = null;

/** Relit les agendas visibles dont la copie a plus de 30 minutes (tous si `forcer`). */
function rafraichirAgendas(forcer: boolean): Promise<void> {
  lectureAgendas ??= (async () => {
    const agendas = (await lireAgendasReglage()).filter((a) => !a.masque);
    const cache = await lireCacheAgendas();
    let change = false;
    for (const a of agendas) {
      const c = cache[a.id];
      const age = c?.lu ? Date.now() - new Date(c.lu).getTime() : Infinity;
      // Copie d'avant la 1.2 (sans UID) : relue pour pouvoir rattacher les rendez-vous.
      const ancienne = !!c?.evenements.some((e) => !e.uid);
      if (!forcer && age < FRAICHEUR_AGENDA_MS && !c?.erreur && !ancienne) continue;
      try {
        cache[a.id] = { lu: new Date().toISOString(), evenements: await telechargerAgenda(a.url, a.id) };
      } catch (e) {
        // On garde la dernière copie lue : l'agenda reste affiché, avec l'erreur signalée.
        cache[a.id] = { ...(c ?? { evenements: [] }), erreur: e instanceof Error ? e.message : String(e) };
        console.warn(`Argos : agenda « ${a.nom} »`, cache[a.id].erreur);
      }
      change = true;
    }
    for (const id of Object.keys(cache)) if (!agendas.some((a) => a.id === id) && !(await lireAgendasReglage()).some((a) => a.id === id)) delete cache[id];
    if (change) await put("reglages", { cle: CLE_CACHE_AGENDAS, valeur: cache });
  })().finally(() => (lectureAgendas = null));
  return lectureAgendas;
}

async function vueAgenda(depuis: string, jours: number, forcer: boolean): Promise<VueAgenda> {
  await rafraichirAgendas(forcer);
  const agendas = await lireAgendasReglage();
  const cache = await lireCacheAgendas();
  const debut = new Date(`${depuis}T00:00`);
  const fin = new Date(debut.getTime() + Math.min(Math.max(jours, 1), 366) * JOUR_MS);
  const finJour = `${fin.getFullYear()}-${String(fin.getMonth() + 1).padStart(2, "0")}-${String(fin.getDate()).padStart(2, "0")}`;
  const evenements = agendas
    .filter((a) => !a.masque)
    .flatMap((a) => cache[a.id]?.evenements ?? [])
    .filter((e) =>
      e.journee ? e.fin > depuis && e.debut < finJour : new Date(e.fin) > debut && new Date(e.debut) < fin,
    )
    .sort((a, b) => a.debut.localeCompare(b.debut));
  const { liens, suggestions } = await liensEtSuggestions(evenements);
  const taches = (await tachesDesDossiers()).filter((t) => t.tache.echeance && t.tache.echeance >= depuis && t.tache.echeance < finJour);
  return { agendas: agendas.map((a) => agendaAffiche(a, cache)), evenements, liens, suggestions, taches };
}

// --- Rendez-vous rattachés aux dossiers (Dossier.rendezVous) ------------------

/** Dossiers non archivés qui ont des rendez-vous, avec leur domaine. */
async function dossiersAvecRendezVous(): Promise<{ d: Dossier; domaine: Domaine }[]> {
  const domaines = new Map((await getAll("domaines")).map((x) => [x.id, x]));
  return (await getAll("dossiers"))
    .filter((d) => d.etat !== "archive" && d.rendezVous?.length && domaines.has(d.domaineId))
    .map((d) => ({ d, domaine: domaines.get(d.domaineId)! }));
}

/** Le rendez-vous rattaché désigne-t-il cet événement ? (Série : toutes ses occurrences.) */
const designe = (r: RendezVousLie, e: EvenementAgenda) => r.uid === e.uid && (!r.cle || r.cle === e.cle);

/** Pour la vue : où chaque événement est rattaché, et, s'il ne l'est nulle part, où le classer. */
async function liensEtSuggestions(
  evenements: EvenementAgenda[],
): Promise<{ liens: VueAgenda["liens"]; suggestions: VueAgenda["suggestions"] }> {
  const liens: VueAgenda["liens"] = {};
  const avec = await dossiersAvecRendezVous();
  for (const e of evenements) {
    for (const { d, domaine } of avec) {
      const r = d.rendezVous!.find((x) => designe(x, e));
      if (r) (liens[e.cle] ??= []).push({ dossierId: d.id, nom: d.nom, domaine, serie: !r.cle });
    }
  }
  const suggestions: VueAgenda["suggestions"] = {};
  const libres = evenements.filter((e) => !liens[e.cle]);
  if (!libres.length) return { liens, suggestions };
  const outils = await outilsSuggestionRendezVous();
  for (const e of libres) {
    const s = await outils.suggerer(e);
    if (s.length) suggestions[e.cle] = s;
  }
  return { liens, suggestions };
}

/**
 * Dossiers proposés pour un rendez-vous : invités et organisateur (comme les correspondants d'un
 * mail : établissement, rôle, personne), puis le nom d'un établissement d'un dossier dans le titre
 * ou le lieu, puis le nom d'un dossier dans le titre. Deux au plus, jamais le dossier Général.
 */
async function outilsSuggestionRendezVous(): Promise<{ suggerer: (e: EvenementAgenda) => Promise<SuggestionAffichee[]> }> {
  const convs = new Map((await getAll("conversations")).map((c) => [c.id, c]));
  const ctx = await contexteSuggestions(convs);
  const { reglesIntegrees: integrees } = await lireReglages();
  const moi = await adressesUtilisateur();
  const ecartees = await lireSuggestionsEcartees();
  const ecarteesSources = new Set(ecartees.filter((x) => x.source).map((x) => `${x.source}>${x.dossierId}`));
  const ouverts = (await getAll("dossiers")).filter((d) => ctx.domaineDeDossier.has(d.id));
  // Noms assez longs pour ne pas se trouver par hasard dans un titre.
  const nomsDossiers = ouverts.map((d) => ({ id: d.id, nom: normaliser(d.nom).trim() })).filter((x) => x.nom.length >= 5);
  const nomsEtabs = [...ctx.parUai.entries()]
    .map(([uai, ids]) => ({ uai, ids, nom: normaliser(ctx.etablissements.get(uai) ?? "").trim() }))
    .filter((x) => x.nom.length >= 6);
  const cache = new Map<string, SuggestionAffichee[]>();
  return {
    suggerer: async (e) => {
      // Les occurrences d'une série se ressemblent : un seul calcul par UID.
      const deja = cache.get(e.uid);
      if (deja) return deja;
      const correspondants = new Map<string, number>();
      for (const brut of [...(e.invites ?? []), ...(e.organisateur ? [e.organisateur] : [])]) {
        const a = analyserAdresse(brut);
        if (!a || moi.has(a.email) || NE_PAS_REPONDRE.test(a.email) || ctx.contacts.get(a.email)?.ignore) continue;
        correspondants.set(a.email, 2);
      }
      const res = suggerer(correspondants, ctx, new Set(), ecarteesSources, integrees);
      const texte = normaliser(`${e.titre} ${e.lieu ?? ""}`);
      const titre = normaliser(e.titre);
      const deja2 = (id: string) => res.some((r) => r.dossierId === id);
      for (const x of nomsEtabs) {
        if (!texte.includes(x.nom)) continue;
        const nom = ctx.etablissements.get(x.uai) ?? x.uai;
        for (const id of x.ids) if (!deja2(id)) res.push({ dossierId: id, raison: `${nom} dans le rendez-vous`, force: "sure", source: { cle: `uai:${x.uai}`, nom } });
      }
      for (const x of nomsDossiers) {
        if (titre.includes(x.nom) && !deja2(x.id)) res.push({ dossierId: x.id, raison: "nom du dossier dans le titre", force: "probable", source: { cle: `titre:${x.id}`, nom: "titre" } });
      }
      const generaux = new Set([...ctx.domaines.values()].map((d) => d.dossierGeneralId));
      const s = await afficherSuggestions(
        res.filter((r) => !generaux.has(r.dossierId)).sort((a, b) => Number(b.force === "sure") - Number(a.force === "sure")).slice(0, 2),
      );
      cache.set(e.uid, s);
      return s;
    },
  };
}

/** Événements gardés en copie ; `affichesSeuls` : sans ceux des agendas masqués (ni des agendas retirés). */
async function evenementsEnCopie(affichesSeuls = false): Promise<{ e: EvenementAgenda; agenda?: AgendaReglage }[]> {
  const agendas = new Map((await lireAgendasReglage()).map((a) => [a.id, a]));
  return Object.entries(await lireCacheAgendas())
    .filter(([id]) => !affichesSeuls || (agendas.has(id) && !agendas.get(id)!.masque))
    .flatMap(([id, c]) => c.evenements.map((e) => ({ e, agenda: agendas.get(id) })));
}

async function rattacherRendezVous(dossierId: string, cle: string, serie: boolean): Promise<void> {
  const d = await get("dossiers", dossierId);
  if (!d) throw new Error("Dossier introuvable.");
  const trouve = (await evenementsEnCopie()).find((x) => x.e.cle === cle);
  if (!trouve) throw new Error("Rendez-vous introuvable : relisez l'agenda.");
  const { e, agenda } = trouve;
  const liste = d.rendezVous ?? [];
  // Déjà là (lui-même ou par sa série) : rien à faire ; la série remplace ses occurrences.
  if (liste.some((r) => designe(r, e) && (!r.cle || !serie))) return;
  d.rendezVous = [
    ...liste.filter((r) => !(serie && r.uid === e.uid)),
    {
      uid: e.uid,
      ...(serie ? {} : { cle: e.cle }),
      titre: e.titre,
      debut: e.debut,
      fin: e.fin,
      journee: e.journee,
      ...(e.lieu ? { lieu: e.lieu } : {}),
      ...(agenda ? { agendaId: agenda.id } : {}),
      agendaNom: agenda?.nom ?? "",
      ajouteLe: new Date().toISOString(),
    },
  ];
  d.modifieLe = new Date().toISOString();
  await put("dossiers", d);
}

async function retirerRendezVous(dossierId: string, uid: string, cle?: string): Promise<void> {
  const d = await get("dossiers", dossierId);
  if (!d?.rendezVous) return;
  d.rendezVous = d.rendezVous.filter((r) => !(r.uid === uid && (r.cle ?? "") === (cle ?? "")));
  if (!d.rendezVous.length) delete d.rendezVous;
  d.modifieLe = new Date().toISOString();
  await put("dossiers", d);
}

/**
 * Un rendez-vous rattaché que l'agenda ne donne plus : supprimé (ou annulé) chez Google, hors de la
 * période lue, ou agenda qui n'est plus lu. « Supprimé » seulement si l'agenda a été bien relu depuis
 * le rattachement et que sa date est dans la période que couvre cette lecture.
 */
function statutAbsent(r: RendezVousLie, agendas: AgendaReglage[], cache: CacheAgendas): StatutRendezVous {
  const a = agendas.find((x) => (r.agendaId ? x.id === r.agendaId : x.nom === r.agendaNom));
  if (!a) return "agenda-absent";
  if (a.masque) return "agenda-masque";
  const c = cache[a.id];
  if (!c?.lu || c.lu <= r.ajouteLe) return "hors-periode";
  const lu = new Date(c.lu).getTime();
  const debutPeriode = new Date(lu - AGENDA_JOURS_AVANT * JOUR_MS).toISOString();
  const finPeriode = new Date(lu + AGENDA_JOURS_APRES * JOUR_MS).toISOString();
  const fin = r.journee ? `${r.fin}T00:00:00.000Z` : r.fin;
  const debut = r.journee ? `${r.debut}T00:00:00.000Z` : r.debut;
  return fin > debutPeriode && debut < finPeriode ? "supprime" : "hors-periode";
}

/** Rendez-vous de dossiers supprimés de l'agenda, pour Aujourd'hui (sans relire Google). */
async function rendezVousSupprimes(): Promise<RendezVousSupprime[]> {
  const avec = await dossiersAvecRendezVous();
  if (!avec.length) return [];
  const agendas = await lireAgendasReglage();
  const cache = await lireCacheAgendas();
  const copies = await evenementsEnCopie(true);
  const depuis = new Date(Date.now() - 7 * JOUR_MS).toISOString();
  const res: RendezVousSupprime[] = [];
  for (const { d } of avec) {
    for (const r of d.rendezVous!) {
      if (r.suppressionVue) continue;
      const finIso = r.journee ? `${r.fin}T00:00:00.000Z` : r.fin;
      if (finIso < depuis) continue; // ancien : la fiche suffit
      if (copies.some((x) => designe(r, x.e))) continue;
      if (statutAbsent(r, agendas, cache) !== "supprime") continue;
      res.push({ dossierId: d.id, dossier: d.nom, uid: r.uid, ...(r.cle ? { cle: r.cle } : {}), titre: r.titre, debut: r.debut, journee: r.journee });
    }
  }
  return res.sort((a, b) => a.debut.localeCompare(b.debut));
}

async function garderRendezVousSupprimes(liste: { dossierId: string; uid: string; cle?: string }[]): Promise<void> {
  for (const x of liste) {
    const d = await get("dossiers", x.dossierId);
    const r = d?.rendezVous?.find((y) => y.uid === x.uid && (y.cle ?? "") === (x.cle ?? ""));
    if (!d || !r) continue;
    r.suppressionVue = true;
    await put("dossiers", d);
  }
}

/**
 * Rendez-vous d'un dossier, d'après l'agenda quand il les donne encore, sinon la copie gardée.
 * Une série : sa prochaine occurrence et la dernière passée (pas toutes les semaines).
 */
async function rendezVousDuDossier(dossierId: string): Promise<RendezVousDuDossier[]> {
  const d = await get("dossiers", dossierId);
  if (!d?.rendezVous?.length) return [];
  await rafraichirAgendas(false).catch(() => {});
  // Un agenda masqué ne compte pas : ses rendez-vous s'affichent d'après leur copie (« agenda masqué »).
  const copies = await evenementsEnCopie(true);
  const agendas = await lireAgendasReglage();
  const cache = await lireCacheAgendas();
  const maintenant = new Date().toISOString();
  const passe = (e: EvenementAgenda) => (e.journee ? `${e.fin}T00:00` <= maintenant.slice(0, 10) + "T00:00" : e.fin <= maintenant);
  const res: RendezVousDuDossier[] = [];
  for (const r of d.rendezVous) {
    const trouves = copies.filter((x) => designe(r, x.e));
    const avecAgenda = (x: (typeof copies)[number]) => (x.agenda ? { agenda: { nom: x.agenda.nom, couleur: x.agenda.couleur } } : {});
    if (!trouves.length) {
      const e: EvenementAgenda = { agendaId: "", cle: r.cle ?? r.uid, uid: r.uid, debut: r.debut, fin: r.fin, journee: r.journee, titre: r.titre, ...(r.lieu ? { lieu: r.lieu } : {}) };
      const couleur = agendas.find((a) => a.id === r.agendaId)?.couleur ?? "";
      res.push({ evenement: e, serie: !r.cle, statut: statutAbsent(r, agendas, cache), agenda: r.agendaNom ? { nom: r.agendaNom, couleur } : undefined });
      continue;
    }
    if (r.cle) {
      res.push({ evenement: trouves[0].e, serie: false, statut: "agenda", ...avecAgenda(trouves[0]) });
      continue;
    }
    const tries = trouves.sort((a, b) => a.e.debut.localeCompare(b.e.debut));
    const prochaine = tries.find((x) => !passe(x.e));
    const derniere = [...tries].reverse().find((x) => passe(x.e));
    for (const x of [derniere, prochaine]) {
      if (x) res.push({ evenement: x.e, serie: true, occurrences: tries.length, statut: "agenda", ...avecAgenda(x) });
    }
  }
  return res.sort((a, b) => a.evenement.debut.localeCompare(b.evenement.debut));
}

async function ajouterAgenda(nom: string, url: string, couleur: string): Promise<AgendaAffiche> {
  url = url.trim();
  if (!MOTIF_ADRESSE_AGENDA.test(url)) {
    throw new Error("Collez l'« adresse secrète au format iCal » (ou l'adresse publique) de Google Agenda : elle commence par https://calendar.google.com/calendar/ical/ et finit par basic.ics.");
  }
  const agendas = await lireAgendasReglage();
  if (agendas.some((a) => a.url === url)) throw new Error("Cet agenda est déjà dans la liste.");
  const id = newId();
  // Lu tout de suite : une adresse erronée est refusée ici, pas découverte plus tard.
  const evenements = await telechargerAgenda(url, id);
  const a: AgendaReglage = { id, nom: nom.trim() || "Agenda", couleur, url };
  await put("reglages", { cle: CLE_AGENDAS, valeur: [...agendas, a] });
  const cache = await lireCacheAgendas();
  cache[id] = { lu: new Date().toISOString(), evenements };
  await put("reglages", { cle: CLE_CACHE_AGENDAS, valeur: cache });
  return agendaAffiche(a, cache);
}

/** Import ou restauration : les réglages propres à cet ordinateur (agendas) sont gardés. */
async function garderReglagesLocaux(donnees: Donnees): Promise<void> {
  const locaux = (await Promise.all(REGLAGES_LOCAUX.map((cle) => get("reglages", cle)))).filter((r) => r !== undefined);
  donnees.reglages = [...donnees.reglages.filter((r) => !REGLAGES_LOCAUX.includes(r.cle)), ...locaux];
}

// ---------------------------------------------------------------------------
// Tâches des dossiers (Dossier.taches) : gardées dans Argos, exportables en copie (pages : taches.ts)
// ---------------------------------------------------------------------------

/** « AAAA-MM-JJ » du jour local. */
function jourLocalIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Tâches des dossiers ni clos ni archivés, avec leur dossier, triées. */
async function tachesDesDossiers(): Promise<TacheAffichee[]> {
  const domaines = new Map((await getAll("domaines")).map((d) => [d.id, d]));
  const res: TacheAffichee[] = [];
  for (const d of await getAll("dossiers")) {
    const domaine = domaines.get(d.domaineId);
    if (!domaine || !d.taches?.length || d.etat === "clos" || d.etat === "archive") continue;
    const nom = domaine.dossierGeneralId === d.id ? domaine.nom : d.nom;
    for (const tache of d.taches) res.push({ tache, dossierId: d.id, dossier: nom, domaine });
  }
  return trierTaches(res);
}

async function dossierPourTache(dossierId: string): Promise<Dossier> {
  const d = await get("dossiers", dossierId);
  if (!d) throw new Error("Dossier introuvable.");
  return d;
}

const ECHEANCE_VALIDE = /^\d{4}-\d{2}-\d{2}$/;

async function ajouterTache(req: Extract<Requete, { type: "ajouterTache" }>): Promise<Tache> {
  const d = await dossierPourTache(req.dossierId);
  const texte = req.texte.trim();
  if (!texte) throw new Error("Une tâche a besoin d'un texte.");
  const t: Tache = {
    id: newId(),
    texte,
    ...(req.echeance && ECHEANCE_VALIDE.test(req.echeance) ? { echeance: req.echeance } : {}),
    creeLe: new Date().toISOString(),
    ...(req.mail ? { mail: req.mail } : {}),
    ...(req.rendezVous ? { rendezVous: req.rendezVous } : {}),
  };
  d.taches = [...(d.taches ?? []), t];
  d.modifieLe = t.creeLe;
  await put("dossiers", d);
  return t;
}

async function modifierTache(req: Extract<Requete, { type: "modifierTache" }>): Promise<Tache> {
  const d = await dossierPourTache(req.dossierId);
  const t = d.taches?.find((x) => x.id === req.tacheId);
  if (!t) throw new Error("Tâche introuvable.");
  if (req.texte !== undefined && req.texte.trim()) t.texte = req.texte.trim();
  if (req.echeance !== undefined) {
    if (req.echeance && ECHEANCE_VALIDE.test(req.echeance)) t.echeance = req.echeance;
    else delete t.echeance;
  }
  if (req.faite === true && !t.faiteLe) t.faiteLe = new Date().toISOString();
  if (req.faite === false) delete t.faiteLe;
  d.modifieLe = new Date().toISOString();
  await put("dossiers", d);
  return t;
}

async function supprimerTache(dossierId: string, tacheId: string): Promise<void> {
  const d = await dossierPourTache(dossierId);
  d.taches = (d.taches ?? []).filter((x) => x.id !== tacheId);
  if (!d.taches.length) delete d.taches;
  d.modifieLe = new Date().toISOString();
  await put("dossiers", d);
}

// ---------------------------------------------------------------------------
// Déplacements (Dossier.deplacements) : parcours, km, ordre de mission, remboursement (pages :
// deplacements.ts, vue-deplacements.ts). Un déplacement vit dans le dossier qui l'a créé ; `aussi`
// le fait apparaître dans les autres dossiers visités, compté une fois. Résidence personnelle
// (`domicile`) : sur cet ordinateur seulement (REGLAGES_LOCAUX) ; résidences administratives : celles
// des rôles de Mon profil (réglage `profil`, dans les sauvegardes).
// ---------------------------------------------------------------------------

const CLE_DOMICILE = "deplacementDomicile";
const CLE_PROFIL = "profil";
const ETAPES_OM_VALIDES = ["sans", "permanent", "a_demander", "demande", "valide", "recu"];
const ETAPES_FRAIS_VALIDES = ["sans", "a_saisir", "saisi", "rembourse"];

async function lireLieuxDeplacement(): Promise<LieuxDeplacement> {
  const domicile = (await get("reglages", CLE_DOMICILE))?.valeur as LieuDeplacement | undefined;
  const profil = await lireProfil();
  // Résidence administrative d'un rôle : celle saisie, sinon le lieu du rôle.
  const administratives = (profil?.roles ?? []).map((r) => ({
    roleId: r.id,
    fonction: r.fonction,
    ...((r.residence ?? r.lieu) ? { lieu: r.residence ?? r.lieu } : {}),
    domaines: r.domaines,
    principal: r.principal,
  }));
  const rectorat = administratives.find((r) => r.principal)?.lieu;
  return { ...(domicile ? { domicile } : {}), ...(rectorat ? { rectorat } : {}), administratives };
}

async function lireProfil(): Promise<Profil | null> {
  return ((await get("reglages", CLE_PROFIL))?.valeur as Profil | undefined) ?? null;
}

/** Profil saisi : textes nettoyés, lieux vérifiés, domaines existants, un seul rôle principal (le premier à défaut). */
function profilValide(p: Profil, domaines: Set<string>): Profil {
  const lieu = (l: LieuDeplacement | undefined) => (l?.libelle?.trim() ? lieuValide(l) : undefined);
  const roles: RoleProfil[] = (p.roles ?? []).map((r) => {
    const l = lieu(r.lieu);
    const res = lieu(r.residence);
    return {
      id: r.id || newId(),
      fonction: (r.fonction ?? "").trim(),
      ...(l ? { lieu: l } : {}),
      ...(res ? { residence: res } : {}),
      domaines: [...new Set(r.domaines ?? [])].filter((id) => domaines.has(id)),
      principal: !!r.principal,
    };
  }).filter((r) => r.fonction || r.lieu || r.residence);
  const principal = roles.findIndex((r) => r.principal);
  roles.forEach((r, i) => (r.principal = i === (principal < 0 ? 0 : principal)));
  const tel = p.telephone?.trim();
  return { prenom: (p.prenom ?? "").trim(), nom: (p.nom ?? "").trim(), ...(tel ? { telephone: tel } : {}), roles };
}

/** Lieu saisi : libellé obligatoire, position seulement si elle est plausible. */
function lieuValide(l: LieuDeplacement | undefined): LieuDeplacement {
  const libelle = (l?.libelle ?? "").trim();
  if (!libelle) throw new Error("Chaque lieu du parcours a besoin d'un nom ou d'une adresse.");
  const pos = typeof l?.lat === "number" && typeof l.lon === "number" && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180;
  return { libelle, ...(l?.uai ? { uai: l.uai } : {}), ...(pos ? { lat: l!.lat, lon: l!.lon } : {}), ...(pos && l?.ign ? { ign: true } : {}) };
}

// Itinéraires et géocodage de l'IGN (Géoplateforme, data.geopf.fr) : désactivés par défaut, permission
// facultative, une requête par clic. Ne partent que des coordonnées (itinéraire) ou le texte tapé (géocodage).
const CLE_IGN = "itinerairesIgn";
const DELAI_IGN_MS = 20_000;

async function etatIgn(): Promise<{ actif: boolean; permission: boolean; choisi: boolean }> {
  const valeur = (await get("reglages", CLE_IGN))?.valeur;
  const permission = await messenger.permissions.contains({ origins: [ORIGINE_IGN] }).catch(() => false);
  // choisi : l'utilisateur a déjà répondu (oui ou non) ; sinon la fenêtre d'un déplacement le lui demande une fois.
  return { actif: valeur === true, permission, choisi: valeur !== undefined };
}

async function appelIgn(url: string): Promise<unknown> {
  const e = await etatIgn();
  if (!e.actif || !e.permission) throw new Error("Itinéraires IGN désactivés : Options → Données → Itinéraires (IGN).");
  const ctrl = new AbortController();
  const minuterie = setTimeout(() => ctrl.abort(), DELAI_IGN_MS);
  try {
    const r = await fetch(url, { signal: ctrl.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    if (r.status === 429) throw new Error("Le service de l'IGN est saturé : réessayez dans quelques secondes.");
    if (!r.ok) throw new Error(`Le service de l'IGN a répondu ${r.status}.`);
    return await r.json();
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw new Error("Le service de l'IGN ne répond pas : réessayez plus tard.");
    if (err instanceof TypeError) throw new Error("Service de l'IGN injoignable (pas de réseau ?).");
    throw err;
  } finally {
    clearTimeout(minuterie);
  }
}

const coord = (p: { lat: number; lon: number }) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`;

async function itineraireIgn(points: { lat: number; lon: number }[]): Promise<ResultatItineraire> {
  const ok = (p: { lat: number; lon: number }) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
  if (!Array.isArray(points) || points.length < 2 || !points.every(ok)) throw new Error("Il faut au moins deux points placés.");
  if (points.length > MAX_POINTS_IGN) throw new Error(`L'IGN calcule au plus ${MAX_POINTS_IGN} points par parcours.`);
  const p = new URLSearchParams({
    resource: "bdtopo-osrm",
    profile: "car",
    optimization: "fastest",
    start: coord(points[0]),
    end: coord(points[points.length - 1]),
    distanceUnit: "kilometer",
    timeUnit: "minute",
    getSteps: "false",
    getBbox: "false",
    geometryFormat: "polyline",
  });
  if (points.length > 2) p.set("intermediates", points.slice(1, -1).map(coord).join("|"));
  const r = (await appelIgn(`https://data.geopf.fr/navigation/itineraire?${p}`)) as { distance?: unknown; duration?: unknown; geometry?: unknown };
  if (typeof r.distance !== "number" || !Number.isFinite(r.distance)) throw new Error("Réponse de l'IGN inattendue (pas de distance).");
  return {
    km: Math.round(r.distance),
    minutes: typeof r.duration === "number" ? Math.round(r.duration) : 0,
    trace: typeof r.geometry === "string" && r.geometry.length <= 200_000 ? r.geometry : "",
  };
}

async function geocoderIgn(q: string): Promise<AdresseIgn[]> {
  const texte = (q ?? "").trim().slice(0, 200);
  if (texte.length < 3) throw new Error("Tapez au moins une rue et une commune.");
  const p = new URLSearchParams({ q: texte, index: "address", limit: "5", autocomplete: "false" });
  const r = (await appelIgn(`https://data.geopf.fr/geocodage/search?${p}`)) as {
    features?: { geometry?: { coordinates?: unknown[] }; properties?: { label?: unknown; type?: unknown } }[];
  };
  return (r.features ?? [])
    .map((f) => {
      const [lon, lat] = (f.geometry?.coordinates ?? []) as number[];
      return { libelle: String(f.properties?.label ?? ""), lat, lon, type: String(f.properties?.type ?? "") };
    })
    .filter((a) => a.libelle && Number.isFinite(a.lat) && Number.isFinite(a.lon));
}

/** Toutes les lignes (déplacement, dossier qui l'a créé, autres dossiers visités). */
async function lignesDeplacements(filtre?: (l: LigneDeplacement) => boolean): Promise<LigneDeplacement[]> {
  const dossiers = await getAll("dossiers");
  const domaines = new Map((await getAll("domaines")).map((d) => [d.id, d]));
  const parId = new Map(dossiers.map((d) => [d.id, d]));
  const nom = (d: Dossier) => (domaines.get(d.domaineId)?.dossierGeneralId === d.id ? (domaines.get(d.domaineId)?.nom ?? d.nom) : d.nom);
  const res: LigneDeplacement[] = [];
  for (const d of dossiers) {
    if (!domaines.has(d.domaineId)) continue;
    for (const deplacement of d.deplacements ?? []) {
      const aussi = (deplacement.aussi ?? [])
        .map((id) => parId.get(id))
        .filter((x): x is Dossier => !!x && x.id !== d.id)
        .map((x) => ({ id: x.id, nom: nom(x), domaineId: x.domaineId }));
      const l: LigneDeplacement = { deplacement, dossierId: d.id, dossier: nom(d), domaineId: d.domaineId, aussi, ...(d.etat === "archive" ? { archive: true } : {}) };
      if (!filtre || filtre(l)) res.push(l);
    }
  }
  return res.sort((a, b) => b.deplacement.date.localeCompare(a.deplacement.date));
}

async function enregistrerDeplacement(req: Extract<Requete, { type: "enregistrerDeplacement" }>): Promise<Deplacement> {
  const d = await get("dossiers", req.dossierId);
  if (!d) throw new Error("Dossier introuvable.");
  const s = req.deplacement;
  if (!DATE_JOUR.test(s.date)) throw new Error("La date du déplacement est obligatoire.");
  if (s.dateRetour && (!DATE_JOUR.test(s.dateRetour) || s.dateRetour < s.date)) throw new Error("La date de retour doit suivre la date de départ.");
  if (!s.etapes.length) throw new Error("Un déplacement a au moins une étape.");
  if (!ETAPES_OM_VALIDES.includes(s.om) || !ETAPES_FRAIS_VALIDES.includes(s.frais)) throw new Error("Étape d'ordre de mission ou de frais inconnue.");
  if (s.km !== undefined && (!Number.isFinite(s.km) || s.km < 0 || s.km > 100_000)) throw new Error("Km invalides.");
  const depart: Deplacement["depart"] =
    s.depart.type === "autre"
      ? { type: "autre", lieu: lieuValide(s.depart.lieu) }
      : s.depart.type === "rectorat"
        ? { type: "rectorat", ...(typeof s.depart.roleId === "string" && s.depart.roleId ? { roleId: s.depart.roleId } : {}) }
        : { type: "domicile" };
  const existants = new Set((await getAll("dossiers")).map((x) => x.id));
  const aussi = [...new Set(s.aussi ?? [])].filter((id) => id !== d.id && existants.has(id));
  const maintenant = new Date().toISOString();
  const ancien = s.id ? d.deplacements?.find((x) => x.id === s.id) : undefined;
  if (s.id && !ancien) throw new Error("Déplacement introuvable.");
  const objet = s.objet.trim();
  const note = s.note?.trim();
  const numero = s.omNumero?.trim();
  const dep: Deplacement = {
    id: ancien?.id ?? newId(),
    date: s.date,
    ...(s.dateRetour && s.dateRetour !== s.date ? { dateRetour: s.dateRetour } : {}),
    objet,
    depart,
    etapes: s.etapes.map(lieuValide),
    retour: !!s.retour,
    ...(s.km !== undefined ? { km: Math.round(s.km) } : {}),
    ...(s.km !== undefined && s.kmEstimes && !s.kmIgn ? { kmEstimes: true } : {}),
    ...(s.km !== undefined && s.kmIgn ? { kmIgn: true } : {}),
    ...(typeof s.trace === "string" && s.trace && s.trace.length <= 200_000 ? { trace: s.trace } : {}),
    om: s.om,
    ...(numero && s.om !== "sans" ? { omNumero: numero } : {}),
    frais: s.frais,
    ...(note ? { note } : {}),
    ...(aussi.length ? { aussi } : {}),
    ...(s.rendezVous ? { rendezVous: s.rendezVous } : ancien?.rendezVous ? { rendezVous: ancien.rendezVous } : {}),
    creeLe: ancien?.creeLe ?? maintenant,
    modifieLe: maintenant,
  };
  d.deplacements = ancien ? (d.deplacements ?? []).map((x) => (x.id === dep.id ? dep : x)) : [...(d.deplacements ?? []), dep];
  d.modifieLe = maintenant;
  await put("dossiers", d);
  return dep;
}

async function etapesDeplacement(req: Extract<Requete, { type: "etapesDeplacement" }>): Promise<Deplacement> {
  const d = await get("dossiers", req.dossierId);
  const dep = d?.deplacements?.find((x) => x.id === req.deplacementId);
  if (!d || !dep) throw new Error("Déplacement introuvable.");
  if (req.om !== undefined) {
    if (!ETAPES_OM_VALIDES.includes(req.om)) throw new Error("Étape d'ordre de mission inconnue.");
    dep.om = req.om;
    if (req.om === "sans") delete dep.omNumero;
  }
  if (req.frais !== undefined) {
    if (!ETAPES_FRAIS_VALIDES.includes(req.frais)) throw new Error("Étape de frais inconnue.");
    dep.frais = req.frais;
  }
  dep.modifieLe = d.modifieLe = new Date().toISOString();
  await put("dossiers", d);
  return dep;
}

/**
 * Rattrapage d'un déplacement saisi sans itinéraire : tracé de l'IGN ajouté ; km estimés (ou absents)
 * remplacés par ceux de la route, km saisis à la main gardés.
 */
async function tracerDeplacement(dossierId: string, deplacementId: string): Promise<{ km: number; remplaces: boolean }> {
  const lieux = await lireLieuxDeplacement();
  const avant = (await get("dossiers", dossierId))?.deplacements?.find((x) => x.id === deplacementId);
  if (!avant) throw new Error("Déplacement introuvable.");
  const pts = pointsPositionnes(avant, lieux);
  if (!pts) throw new Error("Un lieu du parcours n'a pas de position.");
  const r = await itineraireIgn(pts);
  // Relu après l'appel : une modification faite entre-temps n'est pas écrasée.
  const d = await get("dossiers", dossierId);
  const dep = d?.deplacements?.find((x) => x.id === deplacementId);
  if (!d || !dep) throw new Error("Déplacement introuvable.");
  if (JSON.stringify(pointsPositionnes(dep, lieux)) !== JSON.stringify(pts)) throw new Error("Parcours modifié pendant le calcul.");
  const remplaces = dep.km === undefined || !!dep.kmEstimes || !!dep.kmIgn;
  if (r.trace) dep.trace = r.trace;
  if (remplaces) {
    dep.km = r.km;
    dep.kmIgn = true;
    delete dep.kmEstimes;
  }
  dep.modifieLe = d.modifieLe = new Date().toISOString();
  await put("dossiers", d);
  return { km: r.km, remplaces };
}

async function supprimerDeplacement(dossierId: string, deplacementId: string): Promise<void> {
  const d = await get("dossiers", dossierId);
  if (!d) throw new Error("Dossier introuvable.");
  d.deplacements = (d.deplacements ?? []).filter((x) => x.id !== deplacementId);
  if (!d.deplacements.length) delete d.deplacements;
  d.modifieLe = new Date().toISOString();
  await put("dossiers", d);
}

/**
 * Avant la suppression d'un dossier : ses déplacements qui visitent d'autres dossiers passent dans
 * le premier d'entre eux (un déplacement fait reste compté) ; les autres disparaissent avec lui.
 */
async function transmettreDeplacements(d: Dossier): Promise<void> {
  for (const dep of d.deplacements ?? []) {
    for (const id of dep.aussi ?? []) {
      const autre = id !== d.id ? await get("dossiers", id) : undefined;
      if (!autre) continue;
      const reste = (dep.aussi ?? []).filter((x) => x !== id && x !== d.id);
      const { aussi: _ancien, ...sans } = dep;
      autre.deplacements = [...(autre.deplacements ?? []), { ...sans, ...(reste.length ? { aussi: reste } : {}) }];
      await put("dossiers", autre);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Assistant (Albert) : rapport d'activité d'un dossier. Rien ne part sans un clic : la page demande
// un aperçu (`preparerRapport`), le montre, puis envoie ce texte-là (`envoyerAssistant` + jeton).
// Jamais d'adresse e-mail dans le texte envoyé ; domaines exclus refusés ici, pas seulement masqués.
// Réglages et journal propres à cet ordinateur (REGLAGES_LOCAUX) : la clé ne quitte pas l'ordinateur.
// ---------------------------------------------------------------------------

const CLE_ASSISTANT = "assistant";
const CLE_JOURNAL_ASSISTANT = "assistantJournal";
const JOURNAL_ASSISTANT_MAX = 50;
/** Texte des mails envoyé au plus (les plus récents d'abord), et par mail. */
const MAX_CARACTERES_MAILS = 40_000;
const MAX_CARACTERES_MAIL = 2_000;
const DUREE_PREPARATION_MS = 15 * 60 * 1000;

interface ReglageAssistant {
  actif: boolean;
  cle: string;
  modele: string;
  modeles: ModeleAssistant[];
  exclus: string[];
  /** Exclusions par défaut (PPCR) déjà posées. */
  exclusPoses?: boolean;
}

async function lireAssistant(): Promise<ReglageAssistant> {
  const v = (await reglage(CLE_ASSISTANT)) as Partial<ReglageAssistant> | undefined;
  return { actif: false, cle: "", modele: "", modeles: [], exclus: [], ...(v ?? {}) };
}

async function ecrireAssistant(a: ReglageAssistant): Promise<void> {
  await put("reglages", { cle: CLE_ASSISTANT, valeur: a });
}

async function journalAssistant(): Promise<EnvoiAssistant[]> {
  const v = await reglage(CLE_JOURNAL_ASSISTANT);
  return Array.isArray(v) ? (v as EnvoiAssistant[]) : [];
}

async function etatAssistant(): Promise<EtatAssistant> {
  const a = await lireAssistant();
  return {
    actif: a.actif,
    ...(a.cle ? { cle: `…${a.cle.slice(-4)}` } : {}),
    modele: a.modele,
    modeles: a.modeles,
    exclus: a.exclus,
    permission: await messenger.permissions.contains({ origins: [ORIGINE_ALBERT] }),
    journal: await journalAssistant(),
  };
}

async function reglerAssistant(r: { actif?: boolean; cle?: string; modele?: string; exclus?: string[] }): Promise<EtatAssistant> {
  const a = await lireAssistant();
  if (r.cle !== undefined) {
    a.cle = r.cle.trim();
    a.modeles = [];
  }
  if (r.modele !== undefined) a.modele = r.modele;
  if (r.exclus !== undefined) a.exclus = r.exclus;
  if (r.actif !== undefined) a.actif = r.actif;
  // Première activation : PPCR (carrière des personnes) exclu d'office ; modifiable ensuite.
  if (a.actif && !a.exclusPoses) {
    const ppcr = (await getAll("domaines")).filter((d) => /ppcr/i.test(d.nom)).map((d) => d.id);
    a.exclus = [...new Set([...a.exclus, ...ppcr])];
    a.exclusPoses = true;
  }
  await ecrireAssistant(a);
  return etatAssistant();
}

/** « Tester la connexion » : liste des modèles (seule la clé part). */
async function testerAssistant(): Promise<EtatAssistant> {
  const a = await lireAssistant();
  a.modeles = await modelesAlbert(a.cle);
  if (!a.modeles.length) throw new Error("Albert ne propose aucun modèle de texte à cette clé.");
  // Par défaut (essais du 06/12/2026) : Gemma (meilleurs rapports), sinon Mistral (rapide), sinon le premier.
  // Par le nom, pas l'identifiant exact : la liste d'Albert change avec les versions.
  if (!a.modeles.some((m) => m.id === a.modele)) {
    a.modele = (a.modeles.find((m) => /gemma/i.test(m.id)) ?? a.modeles.find((m) => /mistral/i.test(m.id)) ?? a.modeles[0]).id;
  }
  await ecrireAssistant(a);
  return etatAssistant();
}

const preparations = new Map<
  string,
  { objet: string; messages: MessageAssistant[]; expire: number; rapport?: { dossierId: string; mails: boolean; notes: boolean } }
>();

/**
 * Notes sans les rapports d'Albert qu'on y ajoutait avant la section « Rapports » (1.5 en test) :
 * titre « Rapport d'activité du … (Albert) », puis ses parties (En bref, Chronologie, En cours,
 * Prochaines étapes) jusqu'au premier autre titre.
 */
function notesSansRapports(notes: string): string {
  const garde: string[] = [];
  let dansRapport = false;
  for (const ligne of notes.split("\n")) {
    const titre = ligne.match(/^#{1,6}\s+(.*)$/)?.[1];
    if (titre !== undefined) {
      if (/^Rapport d'activité du .*\(Albert\)\s*$/i.test(titre)) dansRapport = true;
      else if (dansRapport && !/^(En bref|Chronologie|En cours|Prochaines étapes)\b/i.test(titre)) dansRapport = false;
    }
    if (!dansRapport) garde.push(ligne);
  }
  return garde.join("\n").trim();
}

const CONSIGNE_RAPPORT_DOSSIER = [
  "Tu aides un personnel de l'Éducation nationale (académie d'Orléans-Tours) à suivre ses dossiers.",
  "Rédige en français le rapport d'activité du dossier décrit ci-dessous, en Markdown, sobre et factuel, avec ces parties :",
  "## En bref (3 lignes au plus), ## Chronologie (faits marquants datés, du plus ancien au plus récent), ## En cours (ce qui attend une action ou une réponse), ## Prochaines étapes (suggestions, signalées comme telles).",
  "Appuie-toi uniquement sur les éléments fournis : n'invente ni fait, ni date, ni nom. Si une information manque, dis-le. Pas de formule d'introduction ni de conclusion.",
  "Réponds directement avec le texte Markdown, sans l'entourer d'un bloc de code (pas de ```).",
].join("\n");

function dateFr(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/** Adresses e-mail retirées d'un texte (jamais envoyées). */
function sansAdresses(t: string): string {
  return t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[adresse]");
}

const ETATS_DOSSIER_TEXTE: Record<EtatDossier, string> = { actif: "actif", veille: "en veille", clos: "clos", archive: "archivé" };

async function preparerRapportDossier(dossierId: string, avecMails: boolean, avecNotes: boolean): Promise<EnvoiPrepare> {
  const a = await lireAssistant();
  if (!a.actif) throw new Error("L'assistant n'est pas activé (Options → Assistant).");
  const d = await get("dossiers", dossierId);
  if (!d) throw new Error("Dossier introuvable.");
  const dom = await get("domaines", d.domaineId);
  if (!dom) throw new Error("Domaine introuvable.");
  if (a.exclus.includes(dom.id)) throw new Error(`Le domaine « ${dom.nom} » est exclu de l'assistant (Options → Assistant).`);

  const contacts = new Map((await getAll("contacts")).map((c) => [c.email, c]));
  const personne = (email: string, nomMail = ""): string => {
    const c = contacts.get(email.toLowerCase());
    const nom = (c && (`${c.prenom} ${c.nom}`.trim() || c.nomAffiche)) || nomMail.replace(/<[^>]*>/, "").replace(/"/g, "").trim();
    const role = c?.roles[0] ? ` (${[c.roles[0].fonction, c.roles[0].lieu].filter(Boolean).join(", ")})` : "";
    return `${nom && !nom.includes("@") ? nom : "une personne"}${role}`;
  };
  const general = dom.dossierGeneralId === d.id;
  const l: string[] = [`Domaine : ${dom.nom}`];
  if (dom.description) l.push(`Présentation du domaine : ${sansAdresses(dom.description)}`);
  l.push(general ? "Dossier : conversations du domaine pas encore attribuées à un dossier" : `Dossier : ${d.nom} (état : ${ETATS_DOSSIER_TEXTE[d.etat]})`);
  l.push(`Date du rapport : ${dateFr(new Date().toISOString())}`);

  const champs: string[] = [];
  for (const c of dom.champs.filter((x) => !x.masque && !d.champsMasques?.includes(x.id))) {
    const v = d.valeurs[c.id];
    if (!v) continue;
    let texte = v;
    if (c.type === "etablissement") {
      const e = await get("etablissements", v);
      texte = e ? `${e.nom}${e.commune ? `, ${e.commune}` : ""}` : v;
    } else if (c.type === "personne") texte = personne(v);
    else if (c.type === "personnes") {
      try {
        texte = (JSON.parse(v) as { email: string; role: string }[]).map((p) => `${personne(p.email)}${p.role ? ` : ${p.role}` : ""}`).join(" ; ");
      } catch {
        texte = "";
      }
    } else if (c.type === "date") texte = dateFr(v);
    else if (c.type === "lien") continue;
    if (texte) champs.push(`- ${c.label} : ${sansAdresses(texte).replace(/\n/g, " ; ")}`);
  }
  if (champs.length) l.push("", "## Champs", ...champs);
  // Notes : seulement sur demande, sans les anciens rapports ; les rapports enregistrés ne partent jamais.
  const notes = avecNotes ? notesSansRapports(d.notes) : "";
  if (notes) l.push("", "## Notes", sansAdresses(notes));
  if (d.taches?.length) {
    l.push("", "## Tâches");
    for (const { tache: t } of trierTaches(d.taches.map((tache) => ({ tache })))) {
      l.push(`- [${t.faiteLe ? "x" : " "}] ${sansAdresses(t.texte)}${t.echeance ? ` (échéance : ${dateFr(t.echeance)})` : ""}${t.faiteLe ? ` (faite le ${dateFr(t.faiteLe)})` : ""}`);
    }
  }
  if (d.rendezVous?.length) {
    l.push("", "## Rendez-vous");
    for (const r of [...d.rendezVous].sort((x, y) => x.debut.localeCompare(y.debut))) {
      l.push(`- ${dateFr(r.debut)} : ${sansAdresses(r.titre)}${r.lieu ? ` (${sansAdresses(r.lieu)})` : ""}${r.cle ? "" : " (série)"}`);
    }
  }

  const ratts = await getByIndex("rattachements", "dossierId", d.id);
  const convs = (await Promise.all(ratts.map(async (r) => ({ r, c: await get("conversations", r.conversationId) }))))
    .filter((x): x is { r: Rattachement; c: Conversation } => !!x.c)
    .sort((x, y) => x.c.dernierMail.localeCompare(y.c.dernierMail));
  const etatsConv = new Map(ETATS_RATTACHEMENT.map((e) => [e.id, e.label]));
  let mails = 0;
  let tronque = false;
  if (convs.length) {
    // Texte des mails : des plus récents aux plus anciens, jusqu'à la limite.
    const textes = new Map<string, string[]>();
    if (avecMails) {
      const moi = await adressesUtilisateur();
      let reste = MAX_CARACTERES_MAILS;
      for (const { c } of [...convs].reverse()) {
        const presents = (await chercherMails(c.messageIds)).filter((m): m is EnteteMail => !!m);
        presents.sort((x, y) => new Date(y.date).getTime() - new Date(x.date).getTime());
        const lignes: string[] = [];
        for (const m of presents) {
          if (reste <= 0) {
            tronque = true;
            break;
          }
          let t = sansAdresses((await texteDuMail(m)).replace(/\s+/g, " ").trim());
          if (!t) continue;
          if (t.length > MAX_CARACTERES_MAIL) t = `${t.slice(0, MAX_CARACTERES_MAIL)}… (coupé)`;
          if (t.length > reste) {
            t = `${t.slice(0, reste)}… (coupé)`;
            tronque = true;
          }
          reste -= t.length;
          const auteur = moi.has(adresseDe(m.author)) ? "moi" : personne(adresseDe(m.author), m.author);
          lignes.unshift(`- ${dateFr(new Date(m.date).toISOString())}, ${auteur} : ${t}`);
          mails++;
        }
        textes.set(c.id, lignes);
      }
    }
    l.push("", `## Conversations (${convs.length})`);
    for (const { r, c } of convs) {
      const n = c.messageIds.length - (c.detaches?.length ?? 0);
      l.push("", `### ${sansAdresses(c.sujet || "(sans objet)")}`, `État : ${etatsConv.get(r.etat) ?? r.etat} depuis le ${dateFr(r.etatDepuis)} ; dernier mail le ${dateFr(c.dernierMail)}.`);
      if (!avecMails) l.push(`Environ ${Math.max(n, 1)} mail${n > 1 ? "s" : ""}.`);
      l.push(...(textes.get(c.id) ?? []));
    }
  }

  const donnees = l.join("\n");
  const objet = general ? `Rapport : ${dom.nom} (à attribuer)` : `Rapport : ${d.nom}`;
  const messages: MessageAssistant[] = [
    { role: "system", content: CONSIGNE_RAPPORT_DOSSIER },
    { role: "user", content: donnees },
  ];
  const jeton = newId();
  const maintenant = Date.now();
  for (const [k, p] of preparations) if (p.expire < maintenant) preparations.delete(k);
  preparations.set(jeton, { objet, messages, expire: maintenant + DUREE_PREPARATION_MS, rapport: { dossierId: d.id, mails: avecMails, notes: !!notes } });
  const texte = `${CONSIGNE_RAPPORT_DOSSIER}\n\n----------\n\n${donnees}`;
  return { jeton, objet, texte, caracteres: CONSIGNE_RAPPORT_DOSSIER.length + donnees.length, mails, tronque };
}

async function envoyerAssistant(jeton: string): Promise<ReponseAssistant> {
  const p = preparations.get(jeton);
  if (!p || p.expire < Date.now()) throw new Error("Aperçu expiré : préparez-le de nouveau.");
  preparations.delete(jeton);
  const a = await lireAssistant();
  if (!a.actif) throw new Error("L'assistant n'est pas activé (Options → Assistant).");
  if (!a.modele) throw new Error("Aucun modèle choisi (Options → Assistant → Tester la connexion).");
  const caracteres = p.messages.reduce((s, m) => s + m.content.length, 0);
  const noter = async (e: Omit<EnvoiAssistant, "le" | "objet" | "caracteres" | "modele">) => {
    const j = [{ le: new Date().toISOString(), objet: p.objet, caracteres, modele: a.modele, ...e }, ...(await journalAssistant())];
    await put("reglages", { cle: CLE_JOURNAL_ASSISTANT, valeur: j.slice(0, JOURNAL_ASSISTANT_MAX) });
  };
  try {
    const debut = Date.now();
    const { texte, jetons } = await completer(a.cle, a.modele, p.messages);
    const dureeMs = Date.now() - debut;
    await noter({ ok: true });
    // Rapport d'activité : enregistré tout de suite dans le dossier (section « Rapports »).
    if (p.rapport) {
      const d = await get("dossiers", p.rapport.dossierId);
      if (d) {
        const rapport: RapportIA = {
          id: newId(), le: new Date().toISOString(), modele: a.modele, mails: p.rapport.mails, notes: p.rapport.notes, texte,
          dureeMs, caracteres, ...(jetons ? { jetons } : {}),
        };
        d.rapports = [rapport, ...(d.rapports ?? [])];
        await put("dossiers", d);
        return { texte, modele: a.modele, rapport };
      }
    }
    return { texte, modele: a.modele };
  } catch (e) {
    const erreur = e instanceof Error ? e.message : String(e);
    await noter({ ok: false, erreur });
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Stockage et statistiques (Options → Stockage, vue « Statistiques ») : lecture seule, sauf le ménage
// ---------------------------------------------------------------------------

const LIBELLES_STORES: Record<StoreName, string> = {
  domaines: "Domaines",
  dossiers: "Dossiers (notes, tâches, rendez-vous)",
  conversations: "Conversations",
  rattachements: "Rattachements",
  reglages: "Réglages et journaux",
  contacts: "Annuaire (personnes)",
  etablissements: "Établissements (liste téléchargée)",
  instantanes: "Copies automatiques",
};

const LIBELLES_REGLAGES: Record<string, string> = {
  [CLE_CACHE_AGENDAS]: "Copie des agendas Google",
  [CLE_JOURNAL_CLASSEMENT]: "Journal des classements (90 jours)",
  [CLE_JOURNAL_REGLES]: "Journal des règles (7 jours)",
  [CLE_ECARTES]: "Mails écartés d'« À classer »",
  [CLE_SUGGESTIONS_ECARTEES]: "Suggestions refusées",
  [CLE_DETACHES_A_CLASSER]: "Mails détachés à classer",
  [CLE_REGLES]: "Règles de classement",
  [CLE_AGENDAS]: "Agendas (adresses)",
  [CLE_COMPTES]: "Comptes",
};

const tailleJson = (v: unknown) => new TextEncoder().encode(JSON.stringify(v) ?? "").length;

async function etatStockage(): Promise<EtatStockage> {
  const noms: StoreName[] = ["domaines", "dossiers", "conversations", "rattachements", "contacts", "etablissements", "reglages", "instantanes"];
  const contenus = await Promise.all(noms.map((n) => getAll(n) as Promise<unknown[]>));
  const reglages = contenus[noms.indexOf("reglages")] as { cle: string; valeur: unknown }[];
  const copies = (contenus[noms.indexOf("instantanes")] as Instantane[]).sort((a, b) => b.le.localeCompare(a.le));
  const tailleReglage = (cle: string) => tailleJson(reglages.find((r) => r.cle === cle)?.valeur ?? null);
  const valeur = (cle: string) => reglages.find((r) => r.cle === cle)?.valeur;
  const tailleCopies = copies.map((c) => tailleJson(c));
  const suggestionsFil = (await lireSuggestionsEcartees()).filter((x) => x.fil);
  return {
    stores: noms.map((n, i) => ({ nom: n, libelle: LIBELLES_STORES[n], nombre: contenus[i].length, taille: tailleJson(contenus[i]) })),
    reglages: reglages
      .map((r) => ({ cle: r.cle, libelle: LIBELLES_REGLAGES[r.cle] ?? r.cle, taille: tailleJson(r.valeur) }))
      .sort((a, b) => b.taille - a.taille)
      .slice(0, 6),
    copies: copies.map((c, i) => ({ id: c.id, le: c.le, raison: c.raison, versionArgos: c.versionArgos, taille: tailleCopies[i] })),
    etablissementsMajLe: typeof valeur("etablissementsMajLe") === "string" ? (valeur("etablissementsMajLe") as string) : null,
    derniereSauvegarde: typeof valeur("derniereSauvegarde") === "string" ? (valeur("derniereSauvegarde") as string) : null,
    schema: SCHEMA_DONNEES,
    installeLe: typeof valeur("initialise") === "string" ? (valeur("initialise") as string) : null,
    menage: {
      cacheAgendas: tailleReglage(CLE_CACHE_AGENDAS),
      anciennesCopies: tailleCopies.slice(1).reduce((a, b) => a + b, 0),
      ecartes: Object.keys(await lireEcartes()).length + suggestionsFil.length,
    },
  };
}

async function menageStockage(action: "cacheAgendas" | "anciennesCopies" | "ecartes"): Promise<EtatStockage> {
  if (action === "cacheAgendas") {
    // Relue chez Google à la prochaine ouverture d'une vue qui en a besoin.
    await put("reglages", { cle: CLE_CACHE_AGENDAS, valeur: {} });
  } else if (action === "anciennesCopies") {
    const copies = (await getAll("instantanes")).sort((a, b) => b.le.localeCompare(a.le));
    for (const c of copies.slice(1)) await remove("instantanes", c.id);
  } else {
    // Les mails écartés et les « pas pour ce fil » ; les choix « ne plus proposer ce dossier d'après … » restent.
    await put("reglages", { cle: CLE_ECARTES, valeur: {} });
    await put("reglages", { cle: CLE_SUGGESTIONS_ECARTEES, valeur: (await lireSuggestionsEcartees()).filter((x) => !x.fil) });
  }
  return etatStockage();
}

/** Lundi (AAAA-MM-JJ, local) de la semaine d'une date. */
function lundiDe(d: Date): string {
  const l = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return jourLocalIso(l);
}

/** Début de l'année scolaire en cours (1er septembre, AAAA-MM-JJ). */
function debutAnneeScolaire(aujourdhui: string): string {
  const a = Number(aujourdhui.slice(0, 4));
  return Number(aujourdhui.slice(5, 7)) >= 9 ? `${a}-09-01` : `${a - 1}-09-01`;
}

/**
 * Statistiques sur une période (4 ou 12 semaines, par semaine ; depuis la rentrée, par mois) et
 * éventuellement un domaine. Les états (dossiers, conversations, tâches à faire, échéances à venir)
 * sont ceux d'aujourd'hui ; l'activité, le classement, les délais et les déplacements portent sur la période.
 */
async function statistiques(periode: PeriodeStatistiques = "12s", domaineId = ""): Promise<Statistiques> {
  const tousDomaines = await getAll("domaines");
  if (domaineId && !tousDomaines.some((d) => d.id === domaineId)) domaineId = "";
  const domaines = tousDomaines.filter((d) => !domaineId || d.id === domaineId);
  const generaux = new Set(tousDomaines.map((d) => d.dossierGeneralId));
  const dossiers = (await getAll("dossiers")).filter((d) => !domaineId || d.domaineId === domaineId);
  const parId = new Map(dossiers.map((d) => [d.id, d]));
  const archives = new Set(dossiers.filter((d) => d.etat === "archive").map((d) => d.id));
  const rattachements = (await getAll("rattachements")).filter((r) => parId.has(r.dossierId) && !archives.has(r.dossierId));
  const conversations = new Map((await getAll("conversations")).map((c) => [c.id, c]));
  const aujourdhui = jourLocalIso();

  // Tranches : semaines (lundi) ou mois (le 1er) ; chaque date tombe dans la dernière tranche commencée.
  const pas: "semaine" | "mois" = periode === "annee" ? "mois" : "semaine";
  let debuts: string[];
  if (pas === "mois") {
    debuts = [];
    const d = new Date(`${debutAnneeScolaire(aujourdhui)}T12:00`);
    while (jourLocalIso(d) <= aujourdhui) {
      debuts.push(jourLocalIso(d));
      d.setMonth(d.getMonth() + 1);
    }
  } else {
    const n = periode === "4s" ? 4 : 12;
    debuts = Array.from({ length: n }, (_, i) => lundiDe(new Date(Date.now() - (n - 1 - i) * 7 * JOUR_MS)));
  }
  const debut = debuts[0];
  const tranches = debuts.map((d) => ({ debut: d, classees: 0, faites: 0, tachesFaites: 0, echeancesFaites: 0, deplacements: 0, km: 0 }));
  /** Tranche d'une date (ISO complète ou AAAA-MM-JJ, jour local), ou undefined hors période. */
  const tranche = (iso: string | undefined) => {
    if (!iso) return undefined;
    const jour = iso.length === 10 ? iso : jourLocalIso(new Date(iso));
    if (jour < debut || jour > aujourdhui) return undefined;
    let t = tranches[0];
    for (const x of tranches) if (x.debut <= jour) t = x;
    return t;
  };

  const parEtat = { actif: 0, veille: 0, clos: 0, archive: 0 };
  for (const d of dossiers) if (!generaux.has(d.id)) parEtat[d.etat]++;
  const convs = { a_traiter: 0, en_attente: 0, pour_info: 0, fait: 0 } as Record<EtatRattachement, number>;
  for (const r of rattachements) convs[r.etat]++;
  const taches = { aFaire: 0, enRetard: 0, faites: 0 };
  let rendezVous = 0;
  for (const d of dossiers) {
    if (d.etat === "archive") continue;
    rendezVous += d.rendezVous?.length ?? 0;
    for (const t of d.taches ?? []) {
      if (t.faiteLe) {
        const w = tranche(t.faiteLe);
        if (w) {
          taches.faites++;
          w.tachesFaites++;
        }
      } else {
        taches.aFaire++;
        if (t.echeance && t.echeance < aujourdhui) taches.enRetard++;
      }
    }
  }

  const parDomaine = domaines
    .sort((a, b) => a.ordre - b.ordre)
    .map((domaine) => {
      const ds = dossiers.filter((d) => d.domaineId === domaine.id && d.etat !== "archive");
      const ids = new Set(ds.map((d) => d.id));
      const rs = rattachements.filter((r) => ids.has(r.dossierId));
      return {
        domaine,
        dossiers: ds.filter((d) => !generaux.has(d.id)).length,
        aTraiter: rs.filter((r) => r.etat === "a_traiter").length,
        enAttente: rs.filter((r) => r.etat === "en_attente").length,
        taches: ds.reduce((n, d) => n + (d.taches ?? []).filter((t) => !t.faiteLe).length, 0),
      };
    });

  // Activité : classements (journal, 90 jours), passages à Fait (état actuel seulement), tâches et échéances faites.
  const journal = (await lireJournal()).filter((e) => parId.has(e.dossierId));
  const classements = journal.filter((e) => e.type === "classement" && tranche(e.le));
  for (const e of classements) tranche(e.le)!.classees++;
  for (const r of rattachements) if (r.etat === "fait") tranche(r.etatDepuis) && tranche(r.etatDepuis)!.faites++;

  // Échéances : à venir et dépassées comme dans Aujourd'hui ; faites (jour de la validation) dans la période.
  const delai = (await get("reglages", "delaiEcheanceJours"))?.valeur;
  const delaiEcheance = typeof delai === "number" && delai >= 1 ? delai : DELAI_ECHEANCE_JOURS_DEFAUT;
  const lignesEcheances = (await echeances(delaiEcheance)).filter((l) => parId.has(l.dossier.id));
  let echeancesFaites = 0;
  for (const d of dossiers) {
    if (d.etat === "archive") continue;
    for (const f of Object.values(d.echeancesFaites ?? {})) {
      const w = tranche(f.faiteLe);
      if (!w) continue;
      echeancesFaites++;
      w.echeancesFaites++;
    }
  }

  // Déplacements : ceux de la période, archivés compris (comme les synthèses), comptés une fois.
  let nbDeplacements = 0;
  let km = 0;
  for (const d of dossiers) {
    for (const dep of d.deplacements ?? []) {
      const w = tranche(dep.date);
      if (!w) continue;
      nbDeplacements++;
      km += dep.km ?? 0;
      w.deplacements++;
      w.km += dep.km ?? 0;
    }
  }
  const avecDeplacements = domaines.some((d) => d.deplacements) || dossiers.some((d) => d.deplacements?.length);

  const regles = (await lireRegles()).filter((r) => !domaineId || parId.has(r.dossierId));

  // Délais de réponse : « En attente » remplacé par le suivi automatique à l'arrivée d'une réponse, dans la période.
  const delais: number[] = [];
  for (const r of rattachements) {
    for (const c of r.suiviAuto ?? []) {
      if (c.etat !== "en_attente" || c.relance || !tranche(c.depuis)) continue;
      const jours = (new Date(c.depuis).getTime() - new Date(c.etatDepuis).getTime()) / JOUR_MS;
      if (jours >= 0 && jours < 365) delais.push(jours);
    }
  }
  delais.sort((a, b) => a - b);
  const domaineDe = new Map(tousDomaines.map((d) => [d.id, d]));
  const attentes = rattachements
    .filter((r) => r.etat === "en_attente")
    .sort((a, b) => a.etatDepuis.localeCompare(b.etatDepuis))
    .slice(0, 5)
    .flatMap((r) => {
      const d = parId.get(r.dossierId);
      const dom = d ? domaineDe.get(d.domaineId) : undefined;
      if (!d || !dom) return [];
      return [{ conversationId: r.conversationId, sujet: conversations.get(r.conversationId)?.sujet ?? "", dossierId: d.id, dossier: generaux.has(d.id) ? dom.nom : d.nom, domaine: dom, depuis: r.etatDepuis }];
    });

  return {
    periode,
    domaineId,
    tousDomaines: [...tousDomaines].sort((a, b) => a.ordre - b.ordre),
    debut,
    journalDepuis: jourLocalIso(new Date(Date.now() - JOURS_JOURNAL * JOUR_MS)),
    pas,
    dossiers: parEtat,
    conversations: convs,
    conversationsSuivies: new Set(rattachements.map((r) => r.conversationId)).size,
    taches,
    echeances: {
      aVenir: lignesEcheances.filter((l) => l.jours >= 0).length,
      depassees: lignesEcheances.filter((l) => l.jours < 0).length,
      faites: echeancesFaites,
      delai: delaiEcheance,
    },
    deplacements: avecDeplacements ? { nombre: nbDeplacements, km: Math.round(km) } : null,
    rendezVous,
    contacts: (await getAll("contacts")).filter((c) => !c.ignore).length,
    domaines: parDomaine,
    tranches: tranches.map((t) => ({ ...t, km: Math.round(t.km) })),
    classement: {
      aLaMain: classements.filter((e) => !e.par).length,
      parRegle: classements.filter((e) => e.par).length,
      corrections: classements.filter((e) => e.corrige).length,
      suggestions: statsSuggestions(classements.concat(journal.filter((e) => e.type === "refus" && tranche(e.le)))),
      regles: {
        total: regles.length,
        actives: regles.filter((r) => r.active).length,
        automatiques: regles.filter((r) => r.active && r.action === "classer").length,
        enPause: regles.filter((r) => !r.active && r.pauseAuto).length,
      },
    },
    delais: {
      reponseMoyenne: delais.length ? delais.reduce((a, b) => a + b, 0) / delais.length : null,
      reponseMediane: delais.length ? delais[Math.floor(delais.length / 2)] : null,
      echantillon: delais.length,
      attentes,
    },
  };
}

// ---------------------------------------------------------------------------
// Établissements de l'académie (Annuaire de l'éducation, données publiques)
//
// Exception à « aucun envoi vers un service externe » (décidée le 29/11/2026) : on télécharge
// le jeu public « fr-en-annuaire-education » filtré sur l'académie. Rien de l'utilisateur
// n'est envoyé ; la recherche se fait en local.
// ---------------------------------------------------------------------------

const URL_ANNUAIRE_EDUCATION =
  "https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-annuaire-education/exports/json";
/** Périmètre : second degré et services (décision du 29/11/2026). */
const TYPES_ETABLISSEMENTS = ["Collège", "Lycée", "EREA", "Service Administratif", "Information et orientation"];
const CHAMPS_ANNUAIRE = [
  "identifiant_de_l_etablissement", "nom_etablissement", "type_etablissement", "libelle_nature",
  "statut_public_prive", "adresse_1", "adresse_2", "code_postal", "nom_commune", "libelle_departement",
  "telephone", "web", "mail", "latitude", "longitude", "appartenance_education_prioritaire", "ulis", "segpa",
  "voie_generale", "voie_technologique", "voie_professionnelle", "post_bac", "hebergement",
  "section_europeenne", "section_internationale", "section_sport", "lycee_des_metiers",
  "libelle_bassin_formation", "fiche_onisep",
];
const MOIS_MS = 30 * 24 * 60 * 60 * 1000;

/** Adresse d'un établissement de l'académie (« ce.0450049X@ac-orleans-tours.fr ») → UAI. */
function uaiDeAdresse(email: string): string | undefined {
  const m = email.match(/^ce\.(\d{7}[a-z])@ac-orleans-tours\.fr$/i);
  return m ? m[1].toUpperCase() : undefined;
}

/** Une ligne de l'annuaire de l'éducation → établissement Argos. */
function versEtablissement(r: Record<string, unknown>): Etablissement | undefined {
  const t = (k: string) => (r[k] == null ? "" : String(r[k]).trim());
  const oui = (k: string) => r[k] === 1 || r[k] === "1";
  const uai = t("identifiant_de_l_etablissement").toUpperCase();
  if (!uai) return undefined;
  const nature = t("libelle_nature");
  const caracteristiques = [
    oui("voie_generale") && "Voie générale",
    oui("voie_technologique") && "Voie technologique",
    oui("voie_professionnelle") && "Voie professionnelle",
    oui("post_bac") && "Post-bac",
    oui("lycee_des_metiers") && "Lycée des métiers",
    oui("segpa") && "SEGPA",
    oui("ulis") && "ULIS",
    oui("section_europeenne") && "Section européenne",
    oui("section_internationale") && "Section internationale",
    oui("section_sport") && "Section sportive",
    oui("hebergement") && "Internat",
  ].filter((x): x is string => !!x);
  const lat = typeof r.latitude === "number" ? r.latitude : undefined;
  const lon = typeof r.longitude === "number" ? r.longitude : undefined;
  return {
    uai,
    nom: t("nom_etablissement"),
    type: t("type_etablissement"),
    nature,
    section: /^SECTION/i.test(nature),
    statut: t("statut_public_prive"),
    adresse: [t("adresse_1"), t("adresse_2")].filter(Boolean).join(", "),
    codePostal: t("code_postal"),
    commune: t("nom_commune"),
    departement: t("libelle_departement"),
    telephone: t("telephone"),
    mail: t("mail").toLowerCase(),
    web: t("web"),
    lat,
    lon,
    educationPrioritaire: t("appartenance_education_prioritaire"),
    caracteristiques,
    bassin: t("libelle_bassin_formation"),
    onisep: t("fiche_onisep"),
  };
}

/** Télécharge les établissements de l'académie et remplace la liste locale. */
async function telechargerEtablissements(): Promise<ListeEtablissements> {
  const types = TYPES_ETABLISSEMENTS.map((x) => `"${x}"`).join(",");
  const params = new URLSearchParams({
    where: `libelle_academie="Orléans-Tours" and type_etablissement in (${types})`,
    select: CHAMPS_ANNUAIRE.join(","),
  });
  const rep = await fetch(`${URL_ANNUAIRE_EDUCATION}?${params}`, { credentials: "omit" });
  if (!rep.ok) throw new Error(`Annuaire de l'éducation indisponible (HTTP ${rep.status}).`);
  const lignes: unknown = await rep.json();
  if (!Array.isArray(lignes)) throw new Error("Réponse inattendue de l'annuaire de l'éducation.");
  const etablissements = lignes.map((l) => versEtablissement(l as Record<string, unknown>)).filter((e) => e !== undefined);
  // Garde-fou : une réponse vide ou tronquée ne doit pas effacer la liste existante.
  if (etablissements.length < 100) throw new Error(`Réponse incomplète (${etablissements.length} établissements) : liste conservée.`);
  await remplacerStore("etablissements", etablissements);
  const majLe = new Date().toISOString();
  await put("reglages", { cle: "etablissementsMajLe", valeur: majLe });
  await reconnaitreEtablissements();
  console.info(`Argos : ${etablissements.length} établissements téléchargés`);
  return { etablissements, majLe };
}

/**
 * Contacts créés avant le 29/11/2026 pour une adresse d'établissement (ce.UAI@…) : le nom
 * affiché (« Collège Pasteur ») avait été découpé en prénom « Collège » / nom « Pasteur ».
 * On efface ce découpage tant que l'utilisateur n'a pas modifié la fiche.
 */
async function nettoyerContactsEtablissements(): Promise<void> {
  for (const c of await getAll("contacts")) {
    if (uaiDeAdresse(c.email) && c.modifieLe === c.creeLe && (c.nom || c.prenom)) {
      await put("contacts", { ...c, nom: "", prenom: "" });
    }
  }
}

/** Télécharge les établissements s'il n'y en a pas, ou si la liste a plus d'un mois. */
async function etablissementsAJour(): Promise<void> {
  const majLe = (await get("reglages", "etablissementsMajLe"))?.valeur;
  const age = typeof majLe === "string" ? Date.now() - new Date(majLe).getTime() : Infinity;
  if (age > MOIS_MS) await telechargerEtablissements();
}

async function ficheEtablissement(uai: string): Promise<FicheEtablissement> {
  const etablissement = await get("etablissements", uai.toUpperCase());
  if (!etablissement) throw new Error("Établissement introuvable (liste à mettre à jour ?)");
  const contacts = (await getAll("contacts")).filter(
    (c) => !c.ignore && (c.roles.some((r) => r.uai === etablissement.uai) || uaiDeAdresse(c.email) === etablissement.uai),
  );
  const domaines = await getAll("domaines");
  const dossiers: FicheEtablissement["dossiers"] = [];
  for (const d of await getAll("dossiers")) {
    if (d.etat === "archive") continue;
    const dom = domaines.find((x) => x.id === d.domaineId);
    const champs = (dom?.champs ?? []).filter((c) => c.type === "etablissement" && !c.masque);
    if (champs.some((c) => d.valeurs[c.id] === etablissement.uai)) dossiers.push({ id: d.id, nom: d.nom, domaineId: d.domaineId });
  }
  return { etablissement, contacts, dossiers };
}

/** Texte comparable : sans accents, casse, ponctuation ni mots vides. */
function normaliserNom(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(college|lycee|le|la|les|de|du|des|d|l|general|et|technologique|professionnel|polyvalent)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Remplace par leur UAI les valeurs d'un champ « Établissement » qui désignent sans ambiguïté
 * un établissement (UAI tapé, ou nom [+ commune]). Les valeurs déjà reconnues sont laissées ;
 * les autres restent en texte : la fiche les signale « à revoir ».
 * Sert à la conversion d'un champ texte (modifierDomaine) et à reconnaitreEtablissements.
 */
async function convertirEnEtablissement(domaineId: string, champ: ChampPropre): Promise<DomaineModifie["conversion"]> {
  const etabs = (await getAll("etablissements")).filter((e) => !e.section);
  const connus = new Set(etabs.map((e) => e.uai));
  let reconnus = 0;
  let aRevoir = 0;
  for (const d of await getByIndex("dossiers", "domaineId", domaineId)) {
    const brut = (d.valeurs[champ.id] ?? "").trim();
    if (!brut || connus.has(brut)) continue;
    const uaiTape = brut.toUpperCase().match(/\b\d{7}[A-Z]\b/)?.[0];
    let trouves = uaiTape ? etabs.filter((e) => e.uai === uaiTape) : [];
    if (!trouves.length) {
      const cible = normaliserNom(brut);
      trouves = etabs.filter((e) => {
        const nom = normaliserNom(e.nom);
        return cible === nom || cible === normaliserNom(`${e.nom} ${e.commune}`) || cible === normaliserNom(`${e.commune} ${e.nom}`);
      });
    }
    if (trouves.length === 1) {
      d.valeurs[champ.id] = trouves[0].uai;
      d.modifieLe = new Date().toISOString();
      await put("dossiers", d);
      reconnus++;
    } else {
      aRevoir++;
    }
  }
  return { champ: champ.label, reconnus, aRevoir };
}

/**
 * Champ « Personne » devenu « Liste de personnes » : chaque valeur (une adresse) devient
 * une liste d'une personne, sans rôle. Une valeur déjà en liste (JSON) n'est pas touchée.
 */
async function convertirEnListeDePersonnes(domaineId: string, champId: string): Promise<void> {
  for (const d of await getByIndex("dossiers", "domaineId", domaineId)) {
    const brut = (d.valeurs[champId] ?? "").trim();
    if (!brut || brut.startsWith("[")) continue;
    d.valeurs[champId] = JSON.stringify([{ email: brut, role: "" }]);
    d.modifieLe = new Date().toISOString();
    await put("dossiers", d);
  }
}

/**
 * Reconnaît les valeurs encore en texte de tous les champs « Établissement » (champs convertis
 * par la migration vers le format 2, sauvegarde importée…). Appelée au démarrage, après un
 * import ou une restauration, et après chaque téléchargement de la liste des établissements :
 * une valeur « à revoir » peut être reconnue plus tard. Sans liste, ne fait rien.
 */
async function reconnaitreEtablissements(): Promise<void> {
  if (!(await getAll("etablissements")).length) return;
  for (const dom of await getAll("domaines")) {
    for (const c of dom.champs.filter((x) => x.type === "etablissement" && !x.masque)) {
      const res = await convertirEnEtablissement(dom.id, c);
      if (res?.reconnus) console.info(`Argos : ${dom.nom} / ${c.label} : ${res.reconnus} établissement(s) reconnu(s), ${res.aRevoir} à revoir`);
    }
  }
}

// ---------------------------------------------------------------------------
// Domaines
// ---------------------------------------------------------------------------

/** Date au jour près : AAAA-MM-JJ. */
const DATE_JOUR = /^\d{4}-\d{2}-\d{2}$/;

/** Réglages, avec leurs valeurs par défaut. */
async function lireReglages(): Promise<Reglages> {
  const delai = (await get("reglages", "delaiRelanceJours"))?.valeur;
  const delaiEcheance = (await get("reglages", "delaiEcheanceJours"))?.valeur;
  const seuil = (await get("reglages", "seuilDiffusion"))?.valeur;
  const apparence = (await get("reglages", "apparence"))?.valeur;
  const jours = (await get("reglages", "joursAClasser"))?.valeur;
  const debut = (await get("reglages", "debutAClasser"))?.valeur;
  const rappel = (await get("reglages", "rappelSauvegardeJours"))?.valeur;
  const derniere = (await get("reglages", "derniereSauvegarde"))?.valeur;
  const integrees = (await get("reglages", "reglesIntegrees"))?.valeur as Partial<Record<RegleIntegree, boolean>> | undefined;
  const modeOptions = (await get("reglages", "modeOptions"))?.valeur;
  return {
    modeOptions: modeOptions === "simple" ? "simple" : "expert",
    reglesIntegrees: Object.fromEntries(REGLES_INTEGREES.map((r) => [r.id, integrees?.[r.id] !== false])) as Record<RegleIntegree, boolean>,
    rappelSauvegardeJours:
      typeof rappel === "number" && Number.isInteger(rappel) && rappel >= 0 && rappel <= 90 ? rappel : RAPPEL_SAUVEGARDE_JOURS_DEFAUT,
    derniereSauvegarde: typeof derniere === "string" ? derniere : "",
    debutAClasser: typeof debut === "string" && DATE_JOUR.test(debut) ? debut : "",
    joursAClasser:
      typeof jours === "number" && jours >= 1 && jours <= JOURS_A_CLASSER_MAX ? jours : JOURS_A_CLASSER_DEFAUT,
    apparence: APPARENCES.some((a) => a.id === apparence) ? (apparence as Apparence) : APPARENCE_DEFAUT,
    delaiRelanceJours: typeof delai === "number" && delai >= 1 ? delai : DELAI_RELANCE_JOURS_DEFAUT,
    delaiEcheanceJours: typeof delaiEcheance === "number" && delaiEcheance >= 1 ? delaiEcheance : DELAI_ECHEANCE_JOURS_DEFAUT,
    seuilDiffusion: typeof seuil === "number" && seuil >= 2 ? seuil : SEUIL_DIFFUSION_DEFAUT,
  };
}

// ---------------------------------------------------------------------------
// Mises à jour d'Argos et format des données
// ---------------------------------------------------------------------------

/** Liste des versions publiées (même adresse que update_url dans le manifest). */
const URL_MISES_A_JOUR = "https://raw.githubusercontent.com/arnaud-lierville/argos-thunderbird/main/updates.json";

function versionArgos(): string {
  return messenger.runtime.getManifest().version as string;
}

async function reglage(cle: string): Promise<unknown> {
  return (await get("reglages", cle))?.valeur;
}

/** Copie complète des données, gardée dans la base (les 5 dernières). */
async function prendreInstantane(raison: string, schema = SCHEMA_DONNEES): Promise<string> {
  const i: Instantane = {
    id: newId(),
    le: new Date().toISOString(),
    raison,
    versionArgos: versionArgos(),
    schema,
    donnees: await toutLire(),
  };
  await ajouterInstantane(i);
  return i.id;
}

/**
 * Au démarrage : met la base locale au format actuel des données, après une copie.
 * Une base sans marque de format est au format 1 (antérieure aux migrations, ou toute neuve).
 */
async function migrerSiBesoin(): Promise<void> {
  const marque = await reglage(CLE_SCHEMA);
  const depuis = typeof marque === "number" ? marque : 1;
  if (depuis === SCHEMA_DONNEES) {
    if (marque === undefined) await put("reglages", { cle: CLE_SCHEMA, valeur: SCHEMA_DONNEES });
    return;
  }
  if (depuis > SCHEMA_DONNEES) {
    // Retour à une version plus ancienne d'Argos : on ne touche à rien.
    console.error(`Argos : données au format ${depuis}, plus récent que cette version (${SCHEMA_DONNEES}).`);
    return;
  }
  await prendreInstantane(`avant la migration des données (format ${depuis} → ${SCHEMA_DONNEES})`);
  // Remplacement atomique : si une écriture échoue, la base reste au format précédent.
  await toutRemplacer(migrerDonnees(await toutLire(), depuis));
}

/** Nouvelle version téléchargée par Thunderbird : copie des données, puis attente du redémarrage. */
async function preparerMiseAJour(nouvelle: string): Promise<void> {
  await donneesPretes;
  if ((await reglage("majEnAttente")) === nouvelle) return; // déjà préparée
  // D'abord le fichier, hors de la base : si la mise à jour tourne mal (désinstallation, 12/12/2026),
  // la copie automatique disparaît avec la base, pas lui.
  await telechargerSauvegardeAvantMaj(nouvelle).catch((e) => console.error("Argos : sauvegarde avant mise à jour", e));
  await prendreInstantane(`avant la mise à jour ${versionArgos()} → ${nouvelle}`);
  await put("reglages", { cle: "majEnAttente", valeur: nouvelle });
}

/** Réglage (local) : télécharger une sauvegarde quand une mise à jour est annoncée. Absent = oui. */
const CLE_SAUVEGARDE_AVANT_MAJ = "sauvegardeAvantMaj";

/** Toutes les données, comme « Exporter » : sans les réglages propres à cet ordinateur (adresses d'agendas…). */
async function construireSauvegarde(): Promise<Sauvegarde> {
  const sauvegarde: Sauvegarde = {
    format: "argos",
    version: SCHEMA_DONNEES,
    exporteLe: new Date().toISOString(),
    donnees: await toutLire(),
  };
  sauvegarde.donnees.reglages = sauvegarde.donnees.reglages.filter((r) => !REGLAGES_LOCAUX.includes((r as { cle: string }).cle));
  return sauvegarde;
}

/**
 * Mise à jour annoncée : télécharge une sauvegarde complète dans le dossier des téléchargements,
 * sans rien demander (« argos-avant-mise-a-jour-<version>-<date>.json »). Seulement si la permission
 * facultative « downloads » est accordée (elle ne peut être demandée qu'après un clic : Options)
 * et que le réglage n'a pas été décoché. Renvoie true si le téléchargement a démarré.
 */
async function telechargerSauvegardeAvantMaj(nouvelle: string): Promise<boolean> {
  if ((await reglage(CLE_SAUVEGARDE_AVANT_MAJ)) === false) return false;
  if (!(await messenger.permissions.contains({ permissions: ["downloads"] }).catch(() => false))) {
    console.warn("Argos : mise à jour annoncée, pas de sauvegarde téléchargée (permission « Téléchargements » non accordée)");
    return false;
  }
  const sauvegarde = await construireSauvegarde();
  const d = new Date();
  const deux = (n: number) => String(n).padStart(2, "0");
  const horodatage = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}${deux(d.getMinutes())}`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(sauvegarde, null, 2)], { type: "application/json" }));
  try {
    await messenger.downloads.download({
      url,
      filename: `argos-avant-mise-a-jour-${nouvelle}-${horodatage}.json`,
      conflictAction: "uniquify",
      saveAs: false,
    });
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  await put("reglages", { cle: "derniereSauvegarde", valeur: sauvegarde.exporteLe });
  console.info(`Argos : sauvegarde téléchargée avant la mise à jour vers ${nouvelle}`);
  await telechargerReglagesAvantMaj(nouvelle, horodatage).catch((e) => console.error("Argos : réglages de l'ordinateur avant mise à jour", e));
  return true;
}

// ---------------------------------------------------------------------------
// Sauvegarde par mail (décidé le 19/12/2026) : la page prépare un mail au compte par défaut, avec
// l'export chiffré en pièce jointe (chiffrement.ts) et l'en-tête X-Argos-Sync ; c'est l'utilisateur
// qui envoie. Sur un autre ordinateur, le mail est repéré à l'arrivée (et au démarrage, 30 jours) :
// Aujourd'hui propose de restaurer (remplacement complet, comme un import). Ces mails ne sont jamais
// suivis, classés ni proposés. Réglages locaux (hors sauvegardes) : l'ordinateur, les sauvegardes reçues.
// ---------------------------------------------------------------------------

/** Identifiant et nom de cet ordinateur (créés au premier besoin ; jamais dans une sauvegarde). */
const CLE_MACHINE = "machineArgos";
/** Sauvegardes repérées dans les mails, par Message-ID. */
const CLE_SAUVEGARDES_MAIL = "sauvegardesMail";
/** Objet des mails de sauvegarde : seul repère sans relire les en-têtes complets. */
const OBJET_SAUVEGARDE = "[Argos] Sauvegarde";
const ENTETE_SAUVEGARDE = "x-argos-sync";

function estMailSauvegarde(m: { subject?: string }): boolean {
  return !!m.subject?.startsWith(OBJET_SAUVEGARDE);
}

async function machineArgos(): Promise<{ id: string; nom: string }> {
  const v = (await reglage(CLE_MACHINE)) as { id?: string; nom?: string } | undefined;
  if (v?.id && v.nom) return { id: v.id, nom: v.nom };
  const os = ((await messenger.runtime.getPlatformInfo().catch(() => ({}))) as { os?: string }).os ?? "";
  const machine = { id: crypto.randomUUID(), nom: ({ mac: "Mac", win: "Windows", linux: "Linux" } as Record<string, string>)[os] ?? "Ordinateur" };
  await put("reglages", { cle: CLE_MACHINE, valeur: machine });
  return machine;
}

async function lireSauvegardesMail(): Promise<Record<string, InfoSauvegardeMail>> {
  const v = await reglage(CLE_SAUVEGARDES_MAIL);
  return v && typeof v === "object" ? (v as Record<string, InfoSauvegardeMail>) : {};
}

/** « v=1; machine=…; nom=…; le=…; schema=…; empreinte=… » → ses champs. */
function lireEnteteSauvegarde(valeur: string): Record<string, string> {
  const res: Record<string, string> = {};
  for (const morceau of valeur.split(";")) {
    const i = morceau.indexOf("=");
    if (i > 0) res[morceau.slice(0, i).trim()] = decodeURIComponent(morceau.slice(i + 1).trim());
  }
  return res;
}

/**
 * Un mail de sauvegarde : retenu s'il vient d'un autre ordinateur (en-tête lisible). Renvoie true si
 * c'est une nouvelle sauvegarde à proposer.
 */
async function noterSauvegardeMail(m: EnteteMail, machine: { id: string }, connues: Record<string, InfoSauvegardeMail>): Promise<boolean> {
  if (connues[m.headerMessageId]) return false;
  const full = await messenger.messages.getFull(m.id);
  const brut = (full.headers?.[ENTETE_SAUVEGARDE] ?? [])[0];
  if (!brut) return false;
  const e = lireEnteteSauvegarde(brut);
  if (e.v !== "1" || !e.machine || !e.le || e.machine === machine.id) return false;
  connues[m.headerMessageId] = {
    headerMessageId: m.headerMessageId,
    exporteLe: e.le,
    schema: Number(e.schema) || 0,
    machine: { id: e.machine, nom: e.nom || "Autre ordinateur" },
    recueLe: new Date(m.date).toISOString(),
  };
  return true;
}

/** Mails de sauvegarde arrivés (onNewMailReceived). */
async function sauvegardesArrivees(mails: EnteteMail[]): Promise<void> {
  const machine = await machineArgos();
  const connues = await lireSauvegardesMail();
  let nouvelles = 0;
  for (const m of mails) {
    try {
      if (await noterSauvegardeMail(m, machine, connues)) nouvelles++;
    } catch (e) {
      console.warn("Argos : mail de sauvegarde illisible", m.headerMessageId, e);
    }
  }
  if (nouvelles) await put("reglages", { cle: CLE_SAUVEGARDES_MAIL, valeur: connues });
}

/** Cherche les mails de sauvegarde (tous les comptes) depuis `jours` jours. */
async function chercherSauvegardesMail(jours: number): Promise<void> {
  const liste = await messenger.messages.query({ subject: OBJET_SAUVEGARDE, fromDate: new Date(Date.now() - jours * JOUR_MS) });
  const mails: EnteteMail[] = [];
  await pourChaqueMessage<EnteteMail>(liste, async (m) => {
    if (estMailSauvegarde(m) && !m.folder?.specialUse?.some((u) => u === "trash" || u === "junk")) mails.push(m);
  });
  await sauvegardesArrivees(mails);
}

async function etatSauvegardesMail(chercher: boolean): Promise<EtatSauvegardesMail> {
  if (chercher) await chercherSauvegardesMail(90);
  const recues = Object.values(await lireSauvegardesMail()).sort((a, b) => b.exporteLe.localeCompare(a.exporteLe));
  return { machine: await machineArgos(), recues };
}

/** Aujourd'hui : la plus récente, si rien de plus récent n'a déjà été restauré ou ignoré ici. */
async function sauvegardeAProposer(): Promise<InfoSauvegardeMail | undefined> {
  const recues = Object.values(await lireSauvegardesMail()).sort((a, b) => b.exporteLe.localeCompare(a.exporteLe));
  const premiere = recues[0];
  return premiere && !premiere.statut ? premiere : undefined;
}

async function preparerSauvegardeMail(): Promise<PreparationSauvegardeMail> {
  let destinataire: PreparationSauvegardeMail["destinataire"] = null;
  const compte = await messenger.accounts.getDefault().catch(() => null);
  if (compte) {
    const identite = await messenger.identities.getDefault(compte.id).catch(() => null);
    if (identite?.email) destinataire = { identityId: identite.id, email: identite.email };
  }
  const sauvegarde = await construireSauvegarde();
  // Comme « Exporter » : le rappel de sauvegarde repart de maintenant.
  await put("reglages", { cle: "derniereSauvegarde", valeur: sauvegarde.exporteLe });
  return { sauvegarde, machine: await machineArgos(), destinataire };
}

/** Texte du fichier joint « .argos » d'un mail de sauvegarde. */
async function lireSauvegardeMail(headerMessageId: string): Promise<string> {
  const liste = await messenger.messages.query({ headerMessageId });
  const m = enTableau<EnteteMail>(liste)[0];
  if (!m) throw new Error("Le mail de cette sauvegarde est introuvable (supprimé, ou dans un compte retiré).");
  const pieces: { name: string; partName: string }[] = await messenger.messages.listAttachments(m.id);
  const piece = pieces.find((p) => p.name.endsWith(".argos"));
  if (!piece) throw new Error("Ce mail n'a plus sa pièce jointe « .argos ».");
  const fichier: File = await messenger.messages.getAttachmentFile(m.id, piece.partName);
  return fichier.text();
}

async function marquerSauvegardeMail(headerMessageId: string, statut: "restauree" | "ignoree"): Promise<void> {
  const connues = await lireSauvegardesMail();
  const cible = connues[headerMessageId];
  if (!cible) return;
  // Celles d'avant comptent comme vues : l'encart ne propose jamais une sauvegarde plus ancienne.
  for (const s of Object.values(connues)) if (!s.statut && s.exporteLe <= cible.exporteLe) s.statut = "ignoree";
  cible.statut = statut;
  await put("reglages", { cle: CLE_SAUVEGARDES_MAIL, valeur: connues });
}

/** Phrase de passe des sauvegardes chiffrées, retenue sur cet ordinateur à la demande (case non cochée par défaut). */
const CLE_PHRASE = "phraseSauvegarde";

/** Réglages de cet ordinateur, à chiffrer par la page (ou avant une mise à jour). */
async function reglagesOrdinateur(): Promise<ReglagesOrdinateur> {
  const reglages = (await Promise.all(REGLAGES_ORDINATEUR.map((cle) => get("reglages", cle)))).filter((r) => r !== undefined);
  return { format: "argos-reglages-ordinateur", version: 1, exporteLe: new Date().toISOString(), reglages, machine: await machineArgos() };
}

/**
 * Remplace les réglages de cet ordinateur par ceux d'un fichier (déchiffré par la page). Seules les clés
 * prévues sont lues ; une clé absente du fichier est retirée. Les autorisations facultatives ne se
 * transfèrent pas : la page les redemande (clic) d'après `aAutoriser`.
 */
async function importerReglagesOrdinateur(contenu: unknown): Promise<BilanReglagesOrdinateur> {
  const c = contenu as Partial<ReglagesOrdinateur> | null;
  if (c?.format !== "argos-reglages-ordinateur" || c.version !== 1 || !Array.isArray(c.reglages)) {
    throw new Error("Ce fichier ne contient pas les réglages d'un ordinateur Argos.");
  }
  const lus = new Map<string, unknown>();
  for (const r of c.reglages as { cle?: unknown; valeur?: unknown }[]) {
    if (typeof r?.cle === "string" && REGLAGES_ORDINATEUR.includes(r.cle)) lus.set(r.cle, r.valeur);
  }
  await prendreInstantane("avant l'import des réglages de l'ordinateur");
  for (const cle of REGLAGES_ORDINATEUR) {
    if (lus.has(cle)) await put("reglages", { cle, valeur: lus.get(cle) });
    else await remove("reglages", cle);
  }
  // Agendas : la copie locale ne correspond plus.
  await remove("reglages", CLE_CACHE_AGENDAS);
  await synchroniserEspacesMessageries().catch((e) => console.warn("Argos : messageries web", e));
  const aAutoriser: BilanReglagesOrdinateur["aAutoriser"] = [];
  const manque = async (origine: string) => !(await messenger.permissions.contains({ origins: [origine] }).catch(() => false));
  const agendas = lus.get(CLE_AGENDAS);
  if (Array.isArray(agendas) && agendas.length && (await manque(ORIGINE_GOOGLE_AGENDA))) aAutoriser.push("agendas");
  if ((lus.get("assistant") as { actif?: boolean } | undefined)?.actif && (await manque(ORIGINE_ALBERT))) aAutoriser.push("albert");
  if (lus.get("itinerairesIgn") === true && (await manque(ORIGINE_IGN))) aAutoriser.push("ign");
  if (lus.get("sauvegardeAvantMaj") !== false && !(await messenger.permissions.contains({ permissions: ["downloads"] }).catch(() => false))) {
    aAutoriser.push("telechargements");
  }
  return { remplaces: [...lus.keys()], aAutoriser };
}

/**
 * Avec la sauvegarde d'avant une mise à jour : les réglages de cet ordinateur, chiffrés. Sans clic,
 * donc seulement si une phrase de passe est retenue (sinon Options le signale).
 */
async function telechargerReglagesAvantMaj(nouvelle: string, horodatage: string): Promise<void> {
  const phrase = await reglage(CLE_PHRASE);
  if (typeof phrase !== "string" || !phrase) {
    console.warn("Argos : réglages de l'ordinateur non téléchargés avant la mise à jour (aucune phrase de passe retenue)");
    return;
  }
  const r = await reglagesOrdinateur();
  const texte = await chiffrerSauvegarde(r, phrase, r.machine, "reglages-ordinateur");
  const url = URL.createObjectURL(new Blob([texte], { type: "application/json" }));
  try {
    await messenger.downloads.download({
      url,
      filename: `argos-reglages-ordinateur-avant-mise-a-jour-${nouvelle}-${horodatage}.json`,
      conflictAction: "uniquify",
      saveAs: false,
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

/** Juste après l'installation d'une nouvelle version. */
async function noterMiseAJour(precedente: string): Promise<void> {
  await donneesPretes;
  await put("reglages", {
    cle: "derniereMiseAJour",
    valeur: { de: precedente, vers: versionArgos(), le: new Date().toISOString() },
  });
  await remove("reglages", "majEnAttente");
  console.info(`Argos : mis à jour de ${precedente} en ${versionArgos()}`);
  // Une fois : l'onglet s'ouvre sur « Quoi de neuf ». Pas quand la version ne change pas (module
  // temporaire rechargé pendant le débogage). Retenu dans les réglages : si l'onglet ne peut pas
  // s'ouvrir maintenant (Thunderbird qui démarre, arrière-plan déchargé ensuite), il s'ouvrira dessus
  // la prochaine fois.
  if (precedente === versionArgos()) return;
  await put("reglages", { cle: CLE_NOUVEAUTES_A_VOIR, valeur: versionArgos() });
  await montrerNouveautes();
}

const CLE_NOUVEAUTES_A_VOIR = "nouveautesAVoir";

/** Ouvre l'onglet sur « Quoi de neuf », après la création de l'espace et dès qu'une fenêtre existe. */
async function montrerNouveautes(): Promise<void> {
  await demarrage;
  const fenetres: unknown[] = await messenger.windows.getAll({ windowTypes: ["normal"] }).catch(() => []);
  if (!fenetres.length) {
    // Thunderbird démarre : on attend sa fenêtre principale.
    const quandFenetre = (w: { type?: string }) => {
      if (w.type && w.type !== "normal") return;
      messenger.windows.onCreated.removeListener(quandFenetre);
      void montrerNouveautes().catch((e) => console.error("Argos : Quoi de neuf", e));
    };
    messenger.windows.onCreated.addListener(quandFenetre);
    return;
  }
  ficheDemandee = "nouveautes";
  await ouvrirOnglet();
  await messenger.runtime.sendMessage({ type: "avis:ficheDemandee" } satisfies Avis).catch(() => {});
}

async function infosMiseAJour(): Promise<InfosMiseAJour> {
  const version = versionArgos();
  const derniere = (await reglage("derniereMiseAJour")) as InfosMiseAJour["derniere"] | undefined;
  const attente = await reglage("majEnAttente");
  const instantanes = (await getAll("instantanes"))
    .sort((a, b) => b.le.localeCompare(a.le))
    .map(({ id, le, raison, versionArgos }) => ({ id, le, raison, versionArgos }));
  return {
    version,
    derniere: derniere ?? null,
    // Une marque restée d'avant (import, version installée à la main) ne compte plus.
    enAttente: typeof attente === "string" && comparerVersions(attente, version) > 0 ? attente : null,
    instantanes,
  };
}

/**
 * Lit la liste des versions publiées. Thunderbird fait la même vérification chaque jour ;
 * l'installation reste la sienne (une extension ne peut pas la déclencher).
 */
async function verifierMiseAJour(): Promise<VerificationMiseAJour> {
  const installee = versionArgos();
  const rep = await fetch(URL_MISES_A_JOUR, { credentials: "omit", cache: "no-store" });
  if (!rep.ok) throw new Error(`Liste des versions inaccessible (${rep.status}).`);
  const json = (await rep.json()) as {
    addons?: Record<string, { updates?: { version: string; applications?: { gecko?: { strict_min_version?: string } } }[] }>;
  };
  const id = messenger.runtime.id as string;
  const tb = ((await messenger.runtime.getBrowserInfo()) as { version: string }).version;
  const compatibles = (json.addons?.[id]?.updates ?? []).filter((u) => {
    const min = u.applications?.gecko?.strict_min_version;
    return !min || comparerVersions(tb, min) >= 0;
  });
  const plusRecente = compatibles.map((u) => u.version).sort(comparerVersions).at(-1);
  return { installee, disponible: plusRecente && comparerVersions(plusRecente, installee) > 0 ? plusRecente : null };
}

/** Revient à une copie automatique (après une copie de l'état actuel). */
async function restaurerInstantane(id: string): Promise<BilanImport> {
  const i = await get("instantanes", id);
  if (!i) throw new Error("Copie introuvable");
  const donnees = migrerDonnees(i.donnees, i.schema);
  await prendreInstantane("avant une restauration");
  await garderReglagesLocaux(donnees);
  await toutRemplacer(donnees);
  await preparerDonnees();
  await reconnaitreEtablissements();
  return {
    domaines: donnees.domaines.length,
    dossiers: donnees.dossiers.length,
    conversations: donnees.conversations.length,
    rattachements: donnees.rattachements.length,
  };
}

// ---------------------------------------------------------------------------
// Import d'une sauvegarde
// ---------------------------------------------------------------------------

/** Réglages liés aux données (règles, journaux, écartés, associations) : toujours effacés en repartant de zéro. */
const REGLAGES_DE_DONNEES = [
  CLE_REGLES, CLE_JOURNAL_REGLES, CLE_JOURNAL_CLASSEMENT, CLE_PROPOSITIONS_REGLES, CLE_SUGGESTIONS_ECARTEES, CLE_ECARTES,
  CLE_DETACHES_A_CLASSER, CLE_CORRESPONDANCES_TB, "derniereSauvegarde", "rappelSauvegardeReporte", "nouveautesAVoir",
];
/** Gardés dans tous les cas : format des données, premier lancement, date de la liste des établissements (gardée). */
const REGLAGES_TOUJOURS = [CLE_SCHEMA, "initialise", "etablissementsMajLe"];

/**
 * Repartir d'une base neuve : copie automatique (Options → copies : « Restaurer » annule), puis domaines,
 * dossiers, conversations, rattachements et annuaire effacés en une transaction. Restent : établissements,
 * copies automatiques et, si demandé, les préférences de cet ordinateur (apparence, comptes, agendas,
 * clés, délais…). Les mails ne sont pas touchés.
 */
async function repartirDeZero(garderReglages: boolean): Promise<void> {
  await prendreInstantane("avant de repartir de zéro");
  const reglages = (await getAll("reglages")).filter((r) =>
    REGLAGES_TOUJOURS.includes(r.cle) || (garderReglages && !REGLAGES_DE_DONNEES.includes(r.cle)),
  );
  // Sans les réglages : comme une installation neuve, Options en mode simple.
  if (!garderReglages) reglages.push({ cle: "modeOptions", valeur: "simple" });
  await toutRemplacer({ domaines: [], dossiers: [], conversations: [], rattachements: [], contacts: [], reglages });
  // Caches de la session : plus rien ne s'y rapporte.
  annoncerMailsArrives();
  rafraichirBandeaux();
}

/** Vérifie une sauvegarde et la met au format de la base ; lève une erreur lisible sinon. */
function verifierSauvegarde(contenu: unknown): Donnees {
  const s = contenu as Partial<Sauvegarde> | null;
  if (!s || typeof s !== "object" || s.format !== "argos") {
    throw new Error("Ce fichier n'est pas une sauvegarde Argos.");
  }
  if (typeof s.version !== "number" || !Number.isInteger(s.version) || s.version < 1) {
    throw new Error(`Version de sauvegarde non prise en charge : ${String(s.version)}.`);
  }
  if (s.version > SCHEMA_DONNEES) {
    throw new Error("Cette sauvegarde vient d'une version plus récente d'Argos. Mettez Argos à jour avant de l'importer.");
  }
  const d = s.donnees;
  const tableau = (nom: string, v: unknown): Record<string, unknown>[] => {
    if (!Array.isArray(v)) throw new Error(`Sauvegarde incomplète : « ${nom} » manque.`);
    for (const x of v) {
      if (!x || typeof x !== "object") throw new Error(`Sauvegarde abîmée : « ${nom} » contient une entrée invalide.`);
    }
    return v as Record<string, unknown>[];
  };
  if (!d) throw new Error("Sauvegarde vide.");
  const domaines = tableau("domaines", d.domaines);
  const dossiers = tableau("dossiers", d.dossiers);
  const conversations = tableau("conversations", d.conversations);
  const rattachements = tableau("rattachements", d.rattachements);
  const reglages = tableau("reglages", d.reglages ?? []);
  // Sauvegardes antérieures à l'annuaire : pas de contacts.
  const contacts = tableau("contacts", (d as { contacts?: unknown[] }).contacts ?? []);

  const ids = (liste: Record<string, unknown>[], nom: string, cle = "id") => {
    const vus = new Set<string>();
    for (const x of liste) {
      if (typeof x[cle] !== "string" || !x[cle]) throw new Error(`Sauvegarde abîmée : une entrée de « ${nom} » n'a pas d'identifiant.`);
      vus.add(x[cle] as string);
    }
    return vus;
  };
  const idsDomaines = ids(domaines, "domaines");
  const idsDossiers = ids(dossiers, "dossiers");
  const idsConv = ids(conversations, "conversations");
  ids(rattachements, "rattachements");
  ids(reglages, "reglages", "cle");
  ids(contacts, "contacts", "email");
  for (const x of dossiers) {
    if (!idsDomaines.has(x.domaineId as string)) throw new Error(`Sauvegarde incohérente : le dossier « ${String(x.nom)} » n'a pas de domaine.`);
  }
  for (const x of conversations) {
    if (!Array.isArray(x.messageIds)) throw new Error("Sauvegarde abîmée : une conversation n'a pas de Message-ID.");
  }
  for (const x of rattachements) {
    if (!idsConv.has(x.conversationId as string)) throw new Error("Sauvegarde incohérente : un rattachement vise une conversation absente.");
    // Les anciens rattachements au domaine seul (sans dossier) sont admis : repris au démarrage.
    if (x.dossierId && !idsDossiers.has(x.dossierId as string)) throw new Error("Sauvegarde incohérente : un rattachement vise un dossier absent.");
  }
  return { domaines, dossiers, conversations, rattachements, reglages, contacts } as unknown as Donnees;
}

/**
 * Aperçu d'un import : la sauvegarde est vérifiée et mise au format actuel comme pour l'import, puis
 * comparée aux données actuelles telles qu'un export les donnerait (sans les réglages de cet ordinateur,
 * que l'import garde). Rien n'est écrit. Une sauvegarde illisible lève la même erreur que l'import.
 */
async function comparerSauvegarde(contenu: unknown): Promise<Comparaison> {
  const la = migrerDonnees(verifierSauvegarde(contenu), (contenu as Sauvegarde).version);
  const ici = (await construireSauvegarde()).donnees;
  return comparerDonnees(ici as unknown as Donnees, la, (contenu as Sauvegarde).exporteLe);
}

async function importer(contenu: unknown): Promise<BilanImport> {
  // Les vérifications portent sur le format actuel : quand le format changera, migrer d'abord
  // les données brutes, puis vérifier (voir migrations.ts).
  const donnees = migrerDonnees(verifierSauvegarde(contenu), (contenu as Sauvegarde).version);
  // Les données importées remplacent tout : ne pas recréer les domaines initiaux ensuite.
  if (!donnees.reglages.some((r) => r.cle === "initialise")) {
    donnees.reglages.push({ cle: "initialise", valeur: new Date().toISOString() });
  }
  await prendreInstantane("avant un import");
  await garderReglagesLocaux(donnees);
  await toutRemplacer(donnees);
  // Mise à niveau éventuelle d'une sauvegarde ancienne (dossier Général, rattachements au domaine seul).
  await preparerDonnees();
  await reconnaitreEtablissements();
  return {
    domaines: donnees.domaines.length,
    dossiers: donnees.dossiers.length,
    conversations: donnees.conversations.length,
    rattachements: donnees.rattachements.length,
  };
}

/**
 * Supprime un dossier. Ses conversations passent dans le dossier Général du domaine
 * (avec leur état) : rien n'est perdu, sauf les champs et les notes du dossier.
 */
async function supprimerDossier(dossierId: string): Promise<BilanSuppression> {
  const d = await get("dossiers", dossierId);
  if (!d) throw new Error("Dossier introuvable");
  const dom = await get("domaines", d.domaineId);
  if (!dom) throw new Error("Domaine introuvable");
  if (dom.dossierGeneralId === d.id) throw new Error("Le dossier Général ne se supprime qu'avec son domaine.");
  const general = await assurerDossierGeneral(dom);
  const ratts = await getByIndex("rattachements", "dossierId", d.id);
  for (const r of ratts) {
    const autres = await getByIndex("rattachements", "conversationId", r.conversationId);
    if (autres.some((x) => x.dossierId === general.id)) await remove("rattachements", r.id);
    else await put("rattachements", { ...r, dossierId: general.id });
  }
  await transmettreDeplacements(d);
  await remove("dossiers", d.id);
  return { dossiers: 1, rattachements: ratts.length, conversationsOubliees: 0 };
}

/**
 * Supprime un domaine, tous ses dossiers (Général compris) et leurs rattachements.
 * Une conversation qui n'est plus dans aucun dossier n'est plus suivie. Les mails ne sont pas touchés.
 */
async function supprimerDomaine(domaineId: string): Promise<BilanSuppression> {
  const dom = await get("domaines", domaineId);
  if (!dom) throw new Error("Domaine introuvable");
  const dossiers = await getByIndex("dossiers", "domaineId", domaineId);
  const ratts = (await getAll("rattachements")).filter((r) => r.domaineId === domaineId);
  for (const r of ratts) await remove("rattachements", r.id);
  let conversationsOubliees = 0;
  for (const convId of new Set(ratts.map((r) => r.conversationId))) {
    if (!(await getByIndex("rattachements", "conversationId", convId)).length) {
      await remove("conversations", convId);
      conversationsOubliees++;
    }
  }
  for (const d of dossiers) await remove("dossiers", d.id);
  await remove("domaines", domaineId);
  return { dossiers: dossiers.length, rattachements: ratts.length, conversationsOubliees };
}

/** Vérifie et nettoie un domaine saisi ; lève une erreur lisible par l'utilisateur. */
async function validerDomaine(d: DomaineSaisi, autres: Domaine[]): Promise<DomaineSaisi> {
  const nom = d.nom.trim();
  if (!nom) throw new Error("Le domaine doit avoir un nom.");
  if (autres.some((x) => x.nom.toLowerCase() === nom.toLowerCase())) {
    throw new Error(`Un domaine « ${nom} » existe déjà.`);
  }
  if (!/^#[0-9a-f]{6}$/i.test(d.couleur)) throw new Error("Couleur invalide.");
  const champs = d.champs.map((c) => {
    const label = c.label.trim();
    // Règle du 01/12/2026 : un champ « Établissement » est toujours de type Établissement
    // (un champ texte existant renommé ainsi est converti par modifierDomaine).
    const type = c.type === "texte" && idDeLibelle(label) === "etablissement" ? "etablissement" : c.type;
    const liste = type === "choix" || type === "choix_multiple";
    const options = [...new Set((c.options ?? []).map((o) => o.trim()).filter(Boolean))];
    return {
      ...c,
      label,
      type,
      // Liste : au moins une option (vérifié ci-dessous). Liste de personnes : rôles suggérés, facultatifs.
      options: liste ? options : type === "personnes" && options.length ? options : undefined,
      echeance: type === "date" && c.echeance ? true : undefined,
      apresEcheance: type === "date" && c.echeance && (c.apresEcheance === "suivante" || c.apresEcheance === "clore") ? c.apresEcheance : undefined,
    };
  });
  for (const c of champs) {
    if (!c.label) throw new Error("Chaque champ doit avoir un libellé.");
    if (!TYPES_CHAMP.includes(c.type)) throw new Error(`Type de champ inconnu : ${c.type}`);
    if (c.options && !c.options.length) throw new Error(`Le champ « ${c.label} » (liste) doit avoir au moins une option.`);
  }
  const libelles = champs.map((c) => c.label.toLowerCase());
  if (new Set(libelles).size !== libelles.length) throw new Error("Deux champs ont le même libellé.");
  return {
    nom,
    couleur: d.couleur.toLowerCase(),
    champs,
    ...(d.description !== undefined ? { description: d.description.trim() } : {}),
    ...(d.compteHabituel !== undefined ? { compteHabituel: d.compteHabituel } : {}),
    // Icône inconnue (sauvegarde d'une version plus récente, par exemple) : aucune.
    ...(d.icone !== undefined ? { icone: d.icone in ICONES_DOMAINES ? d.icone : "" } : {}),
    ...(d.deplacements !== undefined ? { deplacements: !!d.deplacements } : {}),
  };
}

/** « Date du bilan » → « date_du_bilan » (identifiant stable d'un champ). */
function idDeLibelle(label: string): string {
  return (
    label
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "champ"
  );
}

/**
 * Donne un id aux nouveaux champs ; les champs existants gardent le leur.
 * Un nouveau champ qui porte le libellé d'un champ masqué (retiré puis remis) reprend
 * l'id de celui-ci, donc ses anciennes valeurs. Les champs renvoyés sont tous visibles.
 */
function champsAvecIds(champs: DomaineSaisi["champs"], anciens: ChampPropre[]): ChampPropre[] {
  const connu = (id?: string) => !!id && anciens.some((a) => a.id === id);
  // Ids réservés : ceux de tous les anciens champs (même masqués) et ceux gardés tels quels.
  const pris = new Set(anciens.map((a) => a.id));
  const repris = new Set<string>();
  return champs.map((c) => {
    const propre = (id: string): ChampPropre => ({
      id,
      label: c.label,
      type: c.type,
      ...(c.options ? { options: c.options } : {}),
      ...(c.echeance ? { echeance: true } : {}),
      ...(c.echeance && c.apresEcheance ? { apresEcheance: c.apresEcheance } : {}),
    });
    if (connu(c.id)) return propre(c.id!);
    // Même libellé et même type : sinon les anciennes valeurs ne seraient pas lisibles.
    const masque = anciens.find(
      (a) => a.masque && !repris.has(a.id) && a.type === c.type && a.label.toLowerCase() === c.label.toLowerCase(),
    );
    if (masque) {
      repris.add(masque.id);
      return propre(masque.id);
    }
    const base = idDeLibelle(c.label);
    let id = base;
    for (let i = 2; pris.has(id); i++) id = `${base}_${i}`;
    pris.add(id);
    return propre(id);
  });
}

/** Rattache la conversation d'un mail à un dossier (toujours un dossier : le domaine en est déduit). */
async function rattacherMail(messageId: number, d: Dossier, etat: Rattachement["etat"]): Promise<Rattachement> {
  const conv = await creerOuCompleterConversation(messageId);
  const existants = await getByIndex("rattachements", "conversationId", conv.id);
  const r: Rattachement = existants.find((x) => x.dossierId === d.id) ?? {
    id: newId(),
    conversationId: conv.id,
    dossierId: d.id,
    domaineId: d.domaineId,
    etat,
    etatDepuis: new Date().toISOString(),
  };
  r.etat = etat;
  r.etatDepuis = new Date().toISOString();
  await put("rattachements", r);
  return r;
}

/** Dossier dont la fiche a été demandée depuis le bandeau, en attendant que l'onglet la lise. */
let ficheDemandee: string | undefined;
/** Règle pré-remplie par la popup (« Toujours classer ainsi… »), en attendant que l'onglet l'ouvre. */
let regleDemandee: Partial<Omit<Regle, "id" | "creeLe">> | undefined;

/** Ouvre (ou affiche) l'onglet « Mes dossiers ». */
async function ouvrirOnglet(): Promise<void> {
  // spaces.open attend l'id numérique de l'espace, pas son nom.
  const espace = await notreEspace().catch(() => undefined);
  if (espace) await messenger.spaces.open(espace.id);
  else await messenger.tabs.create({ url: messenger.runtime.getURL("dossiers.html") });
}

messenger.runtime.onMessage.addListener((req: Requete, sender: { tab?: { id: number } }) => {
  // Mode et choix de la base : sans attendre les données (elles attendent ce choix).
  const modeBase = traiterModeBase(req);
  if (modeBase) return modeBase;
  return donneesPretes.then(() => traiter(req, sender));
});

function traiterModeBase(req: Requete): Promise<unknown> | null {
  switch (req.type) {
    case "etatModeBase":
      return Promise.resolve({ ...etatMode });
    case "effacerBaseIllisible":
      if (!etatMode.illisible) return Promise.reject(new Error("La base n'est pas illisible."));
      return effacerBaseIllisible().then(() => {
        setTimeout(() => messenger.runtime.reload(), 300);
        return null;
      });
    default:
      return null;
  }
}
