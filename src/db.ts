// Stockage local (IndexedDB). Utilisé uniquement par le script d'arrière-plan :
// les pages (popup, onglet, bandeau) passent par des messages (voir messages.ts).

import type { Conversation, Domaine, Dossier, Rattachement } from "./types";

const DB_NAME = "argos";
const DB_VERSION = 1;

type Stores = {
  domaines: Domaine;
  dossiers: Dossier;
  conversations: Conversation;
  rattachements: Rattachement;
};
export type StoreName = keyof Stores;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore("domaines", { keyPath: "id" });
      const dossiers = db.createObjectStore("dossiers", { keyPath: "id" });
      dossiers.createIndex("domaineId", "domaineId");
      const conv = db.createObjectStore("conversations", { keyPath: "id" });
      conv.createIndex("messageIds", "messageIds", { multiEntry: true });
      const ratt = db.createObjectStore("rattachements", { keyPath: "id" });
      ratt.createIndex("conversationId", "conversationId");
      ratt.createIndex("dossierId", "dossierId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll<S extends StoreName>(store: S): Promise<Stores[S][]> {
  const db = await open();
  return wrap(db.transaction(store).objectStore(store).getAll());
}

export async function get<S extends StoreName>(store: S, id: string): Promise<Stores[S] | undefined> {
  const db = await open();
  return wrap(db.transaction(store).objectStore(store).get(id));
}

export async function put<S extends StoreName>(store: S, value: Stores[S]): Promise<void> {
  const db = await open();
  await wrap(db.transaction(store, "readwrite").objectStore(store).put(value));
}

export async function remove(store: StoreName, id: string): Promise<void> {
  const db = await open();
  await wrap(db.transaction(store, "readwrite").objectStore(store).delete(id));
}

export async function getByIndex<S extends StoreName>(
  store: S,
  index: string,
  key: IDBValidKey,
): Promise<Stores[S][]> {
  const db = await open();
  return wrap(db.transaction(store).objectStore(store).index(index).getAll(key));
}

/** Conversation contenant ce Message-ID, s'il y en a une. */
export async function findConversationByMessageId(messageId: string): Promise<Conversation | undefined> {
  const res = await getByIndex("conversations", "messageIds", messageId);
  return res[0];
}

export function newId(): string {
  return crypto.randomUUID();
}
