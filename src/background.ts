// Script d'arrière-plan d'Argos : seul accès au stockage, points d'entrée de l'UI,
// suivi automatique des conversations.

import {
  findConversationByMessageId,
  get,
  getAll,
  getByIndex,
  newId,
  put,
  remove,
  toutLire,
  toutRemplacer,
  type Donnees,
} from "./db";
import type {
  Avis,
  BilanImport,
  BilanSuppression,
  DomaineSaisi,
  DomainesEtDossiers,
  FilConversation,
  Reglages,
  ResumeDossier,
  Sauvegarde,
  InfoRattachement,
  LigneConversation,
  Requete,
  VueAujourdhui,
} from "./messages";
import { assurerDossierGeneral, preparerDonnees } from "./seed";
import { DELAI_RELANCE_JOURS_DEFAUT } from "./types";
import type { ChampPropre, Conversation, Domaine, Dossier, Rattachement } from "./types";

// Nom d'espace : lettres, chiffres et « _ » uniquement (sinon spaces.create échoue).
const SPACE_NAME = "argos_dossiers";
const MENU_RATTACHER = "argos-rattacher";

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------

async function demarrer(): Promise<void> {
  await preparerDonnees();
  await creerEspace();
  await enregistrerBandeau();
}

/** Bouton « Dossiers » dans la barre d'espaces, qui ouvre l'onglet « Mes dossiers ». */
async function creerEspace(): Promise<void> {
  try {
    if (await notreEspace()) return; // déjà créé pendant cette session
    await messenger.spaces.create(SPACE_NAME, messenger.runtime.getURL("dossiers.html"), {
      title: "Dossiers",
      defaultIcons: "icons/argos.svg",
    });
  } catch (e) {
    console.error("Argos : impossible de créer l'espace « Dossiers »", e);
  }
}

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

messenger.runtime.onInstalled.addListener(() => {
  messenger.menus.create({
    id: MENU_RATTACHER,
    title: "Rattacher à un dossier…",
    contexts: ["message_list"],
  });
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

demarrer();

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

/** Message-ID cités par un mail (In-Reply-To + References). */
async function idsReferences(messageId: number): Promise<string[]> {
  const full = await messenger.messages.getFull(messageId);
  const h = full.headers ?? {};
  const brut = [...(h["references"] ?? []), ...(h["in-reply-to"] ?? [])].join(" ");
  return (brut.match(/<[^>]+>/g) ?? []).map(nettoyerId);
}

/** Retrouve la conversation suivie d'un mail : par son propre Message-ID, puis par ses références. */
async function conversationDuMail(messageId: number): Promise<Conversation | undefined> {
  const header = await messenger.messages.get(messageId);
  const propre = await findConversationByMessageId(header.headerMessageId);
  if (propre) return propre;
  for (const ref of await idsReferences(messageId)) {
    const conv = await findConversationByMessageId(ref);
    if (conv) return conv;
  }
  return undefined;
}

async function creerOuCompleterConversation(messageId: number): Promise<Conversation> {
  const header = await messenger.messages.get(messageId);
  const refs = await idsReferences(messageId);
  const existante = await conversationDuMail(messageId);
  const date = new Date(header.date).toISOString();

  if (existante) {
    const ids = new Set([...existante.messageIds, header.headerMessageId, ...refs]);
    existante.messageIds = [...ids];
    if (date > existante.dernierMail) existante.dernierMail = date;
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
  };
  await put("conversations", conv);
  return conv;
}

async function infoRattachement(messageId: number): Promise<InfoRattachement> {
  const conv = await conversationDuMail(messageId);
  if (!conv) return { rattachements: [] };
  const ratts = await getByIndex("rattachements", "conversationId", conv.id);
  return {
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
    const conversation = await get("conversations", r.conversationId);
    if (!conversation) continue;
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

async function vueAujourdhui(): Promise<VueAujourdhui> {
  const delaiJours = (await lireReglages()).delaiRelanceJours;
  const limite = new Date(Date.now() - delaiJours * JOUR_MS).toISOString();
  const tous = await getAll("rattachements");
  // Un rattachement à un dossier clos ne remonte plus.
  const dossiersClos = new Set(
    (await getAll("dossiers")).filter((d) => d.etat === "clos").map((d) => d.id),
  );
  const ouverts = tous.filter((r) => !dossiersClos.has(r.dossierId));
  return {
    aTraiter: await lignes(ouverts.filter((r) => r.etat === "a_traiter")),
    // etatDepuis est remis à zéro quand une réponse arrive (elle repasse « À traiter »),
    // donc « en attente depuis plus de N jours » = « sans réponse depuis N jours ».
    relances: await lignes(ouverts.filter((r) => r.etat === "en_attente" && r.etatDepuis < limite)),
    delaiJours,
  };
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
  author: string;
  date: string | number;
  subject: string;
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

/** Les mails d'une conversation, du plus ancien au plus récent. */
async function filDeConversation(conversationId: string): Promise<FilConversation> {
  const conv = await get("conversations", conversationId);
  if (!conv) return { mails: [], introuvables: 0 };
  const trouves = await chercherMails(conv.messageIds);
  const moi = await adressesUtilisateur();
  const presents = trouves.filter((m) => m !== undefined);
  const apercus = await Promise.all(presents.map(apercuDuMail));
  const mails = presents
    .map((m, i) => ({
      headerMessageId: m.headerMessageId,
      auteur: m.author,
      date: new Date(m.date).toISOString(),
      sujet: m.subject,
      deMoi: moi.has(adresseDe(m.author)),
      apercu: apercus[i],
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
async function suivreMail(messageId: number, envoyeParMoi: boolean): Promise<void> {
  const conv = await conversationDuMail(messageId);
  if (!conv) return;
  await creerOuCompleterConversation(messageId);
  const header = await messenger.messages.get(messageId);
  const dateMail = new Date(header.date).toISOString();
  const maintenant = new Date().toISOString();

  for (const r of await getByIndex("rattachements", "conversationId", conv.id)) {
    if (r.etatDepuis >= dateMail) continue;
    let nouvel = r.etat;
    if (!envoyeParMoi) nouvel = "a_traiter";
    else if (r.etat === "a_traiter" || r.etat === "pour_info") nouvel = "en_attente";
    if (nouvel === r.etat) continue;
    r.etat = nouvel;
    r.etatDepuis = maintenant;
    await put("rattachements", r);
  }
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
  const moi = await adressesUtilisateur();
  await pourChaqueMessage<{ id: number; author: string }>(liste, (m) =>
    // Un mail de soi-même arrivé en réception (copie, liste de diffusion) compte comme un envoi.
    suivreMail(m.id, moi.has(adresseDe(m.author))),
  );
});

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
  await pourChaqueMessage<{ id: number; headerMessageId: string }>(liste, async (m) => {
    if (envoyesTraites.has(m.headerMessageId)) return;
    envoyesTraites.add(m.headerMessageId);
    await suivreMail(m.id, true);
  });
}

messenger.folders.onFolderInfoChanged.addListener((folder: { id: string; specialUse?: string[] }) => {
  if (!folder.specialUse?.includes("sent")) return;
  verifierEnvoyes(folder.id).catch((e) => console.error("Argos : suivi des envois", e));
});

// ---------------------------------------------------------------------------
// Requêtes des pages
// ---------------------------------------------------------------------------

async function traiter(req: Requete, sender: { tab?: { id: number } }): Promise<unknown> {
  switch (req.type) {
    case "listerDomainesEtDossiers": {
      const res: DomainesEtDossiers = {
        domaines: (await getAll("domaines")).sort((a, b) => a.ordre - b.ordre),
        dossiers: await getAll("dossiers"),
      };
      return res;
    }

    case "rattachementDuMailAffiche": {
      // Appelé par le bandeau : le mail est celui de l'onglet qui envoie la requête.
      const id = sender.tab ? await mailAffiche(sender.tab.id) : undefined;
      return id ? { messageId: id, ...(await infoRattachement(id)) } : { rattachements: [] };
    }

    case "rattachementDuMail":
      return infoRattachement(req.messageId);

    case "rattacher": {
      const d = await get("dossiers", req.dossierId);
      if (!d) throw new Error("Dossier introuvable");
      return rattacherMail(req.messageId, d, req.etat);
    }

    case "rattacherPlusieurs": {
      const d = await get("dossiers", req.dossierId);
      if (!d) throw new Error("Dossier introuvable");
      // Les mails d'une même conversation se regroupent : chaque mail complète la conversation
      // déjà créée par un autre mail du fil (même Message-ID ou référence commune).
      const conversations = new Set<string>();
      let erreurs = 0;
      for (const messageId of req.messageIds) {
        try {
          conversations.add((await rattacherMail(messageId, d, req.etat)).conversationId);
        } catch (e) {
          erreurs++;
          console.error("Argos : rattachement d'un mail de la sélection", messageId, e);
        }
      }
      return { conversations: conversations.size, erreurs };
    }

    case "creerDomaine": {
      const domaines = await getAll("domaines");
      const saisi = await validerDomaine(req.domaine, domaines);
      const dom: Domaine = {
        id: newId(),
        nom: saisi.nom,
        couleur: saisi.couleur,
        champs: champsAvecIds(saisi.champs, []),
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
        if (garde.type !== ancien.type) throw new Error(`Le type du champ « ${ancien.label} » ne peut pas changer.`);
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
      };
      await put("domaines", modifie);
      return modifie;
    }

    case "decrireDomaine": {
      const dom = await get("domaines", req.domaineId);
      if (!dom) throw new Error("Domaine introuvable");
      dom.description = req.description;
      await put("domaines", dom);
      return dom;
    }

    case "exporter": {
      const sauvegarde: Sauvegarde = {
        format: "argos",
        version: 1,
        exporteLe: new Date().toISOString(),
        donnees: await toutLire(),
      };
      return sauvegarde;
    }

    case "importer":
      return importer(req.contenu);

    case "lireReglages":
      return lireReglages();

    case "modifierReglages": {
      const n = req.reglages.delaiRelanceJours;
      if (n !== undefined) {
        if (!Number.isInteger(n) || n < 1 || n > 90) throw new Error("Le délai de relance doit être entre 1 et 90 jours.");
        await put("reglages", { cle: "delaiRelanceJours", valeur: n });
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
      const dom = await get("domaines", req.domaineId);
      // Le dossier « Général » n'est pas un dossier comme les autres : la page du domaine l'affiche à part.
      const dossiers = (await getByIndex("dossiers", "domaineId", req.domaineId)).filter(
        (d) => d.id !== dom?.dossierGeneralId,
      );
      const ratts = (await getAll("rattachements")).filter((r) => r.domaineId === req.domaineId);
      const res: ResumeDossier[] = dossiers.map((dossier) => {
        const siens = ratts.filter((r) => r.dossierId === dossier.id);
        return {
          dossier,
          aTraiter: siens.filter((r) => r.etat === "a_traiter").length,
          enAttente: siens.filter((r) => r.etat === "en_attente").length,
          total: siens.length,
        };
      });
      return res;
    }

    case "deplacer": {
      const r = await get("rattachements", req.rattachementId);
      const d = await get("dossiers", req.dossierId);
      if (!r || !d) throw new Error("Rattachement ou dossier introuvable");
      const autres = await getByIndex("rattachements", "conversationId", r.conversationId);
      const deja = autres.find((x) => x.id !== r.id && x.dossierId === d.id);
      if (deja) {
        // La conversation est déjà dans ce dossier : on garde ce rattachement-là.
        await remove("rattachements", r.id);
        return deja;
      }
      r.dossierId = d.id;
      r.domaineId = d.domaineId;
      await put("rattachements", r);
      return r;
    }

    case "detacher": {
      const r = await get("rattachements", req.rattachementId);
      if (!r) return null;
      await remove("rattachements", r.id);
      // Plus aucun dossier : la conversation n'est plus suivie (les mails ne sont pas touchés).
      const reste = await getByIndex("rattachements", "conversationId", r.conversationId);
      if (!reste.length) await remove("conversations", r.conversationId);
      return null;
    }

    case "creerDossier": {
      const maintenant = new Date().toISOString();
      const d: Dossier = {
        id: newId(),
        domaineId: req.domaineId,
        nom: req.nom.trim(),
        etat: "actif",
        valeurs: req.valeurs ?? {},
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
      if (m.etat && ["actif", "veille", "clos"].includes(m.etat)) d.etat = m.etat;
      if (m.notes !== undefined) d.notes = m.notes;
      if (m.valeurs) d.valeurs = { ...d.valeurs, ...m.valeurs };
      d.modifieLe = new Date().toISOString();
      await put("dossiers", d);
      return d;
    }

    case "changerEtat": {
      const r = await get("rattachements", req.rattachementId);
      if (!r) throw new Error("Rattachement introuvable");
      r.etat = req.etat;
      r.etatDepuis = new Date().toISOString();
      await put("rattachements", r);
      return r;
    }

    case "vueAujourdhui":
      return vueAujourdhui();

    case "conversationsDuDossier":
      return lignes(await getByIndex("rattachements", "dossierId", req.dossierId));

    case "ouvrirConversation":
      return ouvrirConversation(req.conversationId);

    case "filDeConversation":
      return filDeConversation(req.conversationId);

    case "ouvrirMail":
      return ouvrirMail(req.headerMessageId);

    case "ouvrirMesDossiers":
      await ouvrirOnglet();
      return null;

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
      const id = ficheDemandee;
      ficheDemandee = undefined;
      return id ?? null;
    }

    case "ouvrirPopupRattachement":
      // Renvoie false si Thunderbird refuse d'ouvrir la popup (le bandeau affiche alors une aide).
      return messenger.messageDisplayAction.openPopup().catch((e: unknown) => {
        console.warn("Argos : popup non ouverte", e);
        return false;
      });
  }
}

// ---------------------------------------------------------------------------
// Domaines
// ---------------------------------------------------------------------------

/** Réglages, avec leurs valeurs par défaut. */
async function lireReglages(): Promise<Reglages> {
  const delai = (await get("reglages", "delaiRelanceJours"))?.valeur;
  return {
    delaiRelanceJours: typeof delai === "number" && delai >= 1 ? delai : DELAI_RELANCE_JOURS_DEFAUT,
  };
}

// ---------------------------------------------------------------------------
// Import d'une sauvegarde
// ---------------------------------------------------------------------------

/** Vérifie une sauvegarde et la met au format de la base ; lève une erreur lisible sinon. */
function verifierSauvegarde(contenu: unknown): Donnees {
  const s = contenu as Partial<Sauvegarde> | null;
  if (!s || typeof s !== "object" || s.format !== "argos") {
    throw new Error("Ce fichier n'est pas une sauvegarde Argos.");
  }
  if (s.version !== 1) throw new Error(`Version de sauvegarde non prise en charge : ${String(s.version)}.`);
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
  return { domaines, dossiers, conversations, rattachements, reglages } as unknown as Donnees;
}

async function importer(contenu: unknown): Promise<BilanImport> {
  const donnees = verifierSauvegarde(contenu);
  // Les données importées remplacent tout : ne pas recréer les domaines initiaux ensuite.
  if (!donnees.reglages.some((r) => r.cle === "initialise")) {
    donnees.reglages.push({ cle: "initialise", valeur: new Date().toISOString() });
  }
  await toutRemplacer(donnees);
  // Mise à niveau éventuelle d'une sauvegarde ancienne (dossier Général, rattachements au domaine seul).
  await preparerDonnees();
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
  const champs = d.champs.map((c) => ({
    ...c,
    label: c.label.trim(),
    options: c.type === "choix" ? (c.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined,
  }));
  for (const c of champs) {
    if (!c.label) throw new Error("Chaque champ doit avoir un libellé.");
    if (!["texte", "date", "choix"].includes(c.type)) throw new Error(`Type de champ inconnu : ${c.type}`);
    if (c.type === "choix" && !c.options?.length) throw new Error(`Le champ « ${c.label} » (liste) doit avoir au moins une option.`);
  }
  const libelles = champs.map((c) => c.label.toLowerCase());
  if (new Set(libelles).size !== libelles.length) throw new Error("Deux champs ont le même libellé.");
  return { nom, couleur: d.couleur.toLowerCase(), champs };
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

/** Ouvre (ou affiche) l'onglet « Mes dossiers ». */
async function ouvrirOnglet(): Promise<void> {
  // spaces.open attend l'id numérique de l'espace, pas son nom.
  const espace = await notreEspace().catch(() => undefined);
  if (espace) await messenger.spaces.open(espace.id);
  else await messenger.tabs.create({ url: messenger.runtime.getURL("dossiers.html") });
}

messenger.runtime.onMessage.addListener((req: Requete, sender: { tab?: { id: number } }) =>
  traiter(req, sender),
);
