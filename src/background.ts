// Script d'arrière-plan d'Argos : seul accès au stockage, points d'entrée de l'UI,
// suivi automatique des conversations.

import {
  findConversationByMessageId,
  get,
  getAll,
  getByIndex,
  newId,
  put,
} from "./db";
import type { DomainesEtDossiers, InfoRattachement, Requete } from "./messages";
import { seedIfEmpty } from "./seed";
import type { Conversation, Dossier, Rattachement } from "./types";

const SPACE_NAME = "argos-dossiers";
const MENU_RATTACHER = "argos-rattacher";

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------

async function demarrer(): Promise<void> {
  await seedIfEmpty();
  await creerEspace();
  await enregistrerBandeau();
}

/** Bouton « Dossiers » dans la barre d'espaces, qui ouvre l'onglet « Mes dossiers ». */
async function creerEspace(): Promise<void> {
  try {
    await messenger.spaces.create(SPACE_NAME, messenger.runtime.getURL("dossiers.html"), {
      title: "Dossiers",
      defaultIcons: "icons/argos.svg",
    });
  } catch (e) {
    // Déjà créé pendant cette session : rien à faire.
    console.debug("Argos : espace non créé", e);
  }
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

messenger.menus.onClicked.addListener(async (info: { menuItemId: string }) => {
  if (info.menuItemId !== MENU_RATTACHER) return;
  // V1 : ouvre la popup de rattachement sur le mail affiché.
  // TODO : rattacher toute la sélection (info.selectedMessages) en une fois.
  try {
    await messenger.messageDisplayAction.openPopup();
  } catch (e) {
    console.warn("Argos : ouvrez le mail pour le rattacher", e);
  }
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
        dossier: r.dossierId ? await get("dossiers", r.dossierId) : undefined,
      })),
    ),
  };
}

/** Mail affiché dans un onglet donné (le premier, s'il y en a plusieurs). */
async function mailAffiche(tabId: number): Promise<number | undefined> {
  const res = await messenger.messageDisplay.getDisplayedMessages(tabId);
  return enTableau<{ id: number }>(res)[0]?.id;
}

// Suivi automatique : une réponse dans une conversation suivie la rejoint,
// et une conversation « En attente » repasse « À traiter ».
messenger.messages.onNewMailReceived.addListener(async (_folder: unknown, liste: unknown) => {
  let page: any = liste;
  while (page) {
    for (const msg of enTableau<{ id: number }>(page)) {
      const conv = await conversationDuMail(msg.id);
      if (!conv) continue;
      await creerOuCompleterConversation(msg.id);
      for (const r of await getByIndex("rattachements", "conversationId", conv.id)) {
        if (r.etat === "en_attente") {
          r.etat = "a_traiter";
          r.etatDepuis = new Date().toISOString();
          await put("rattachements", r);
        }
      }
    }
    page = page.id ? await messenger.messages.continueList(page.id) : null;
  }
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
      const conv = await creerOuCompleterConversation(req.messageId);
      const existants = await getByIndex("rattachements", "conversationId", conv.id);
      const meme = existants.find(
        (r) => r.domaineId === req.domaineId && r.dossierId === req.dossierId,
      );
      const r: Rattachement = meme ?? {
        id: newId(),
        conversationId: conv.id,
        domaineId: req.domaineId,
        dossierId: req.dossierId,
        etat: req.etat,
        etatDepuis: new Date().toISOString(),
      };
      r.etat = req.etat;
      r.etatDepuis = new Date().toISOString();
      await put("rattachements", r);
      return r;
    }

    case "creerDossier": {
      const maintenant = new Date().toISOString();
      const d: Dossier = {
        id: newId(),
        domaineId: req.domaineId,
        nom: req.nom,
        etat: "actif",
        valeurs: {},
        notes: "",
        creeLe: maintenant,
        modifieLe: maintenant,
      };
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

    case "ouvrirMesDossiers":
      await messenger.spaces.open(SPACE_NAME).catch(() =>
        messenger.tabs.create({ url: messenger.runtime.getURL("dossiers.html") }),
      );
      return null;
  }
}

messenger.runtime.onMessage.addListener((req: Requete, sender: { tab?: { id: number } }) =>
  traiter(req, sender),
);
