// Stockage local (IndexedDB). Utilisé uniquement par le script d'arrière-plan :
// les pages (popup, onglet, bandeau) passent par des messages (voir messages.ts).

import type { Conversation, Domaine, Dossier, Rattachement } from "./types";

const DB_NAME = "argos";
const DB_VERSION = 2;

/** Réglages et marques internes (clé → valeur). */
export interface Reglage {
  cle: string;
  valeur: unknown;
}

type Stores = {
  domaines: Domaine;
  dossiers: Dossier;
  conversations: Conversation;
  rattachements: Rattachement;
  reglages: Reglage;
};
export type StoreName = keyof Stores;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      const avant = ev.oldVersion;
      if (avant < 1) {
        db.createObjectStore("domaines", { keyPath: "id" });
        const dossiers = db.createObjectStore("dossiers", { keyPath: "id" });
        dossiers.createIndex("domaineId", "domaineId");
        const conv = db.createObjectStore("conversations", { keyPath: "id" });
        conv.createIndex("messageIds", "messageIds", { multiEntry: true });
        const ratt = db.createObjectStore("rattachements", { keyPath: "id" });
        ratt.createIndex("conversationId", "conversationId");
        ratt.createIndex("dossierId", "dossierId");
      }
      // Version 2 (29/11/2026) : réglages (marque « premier lancement fait », délai de relance…).
      if (avant < 2) db.createObjectStore("reglages", { keyPath: "cle" });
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

export const STORES: StoreName[] = ["domaines", "dossiers", "conversations", "rattachements", "reglages"];

/** Toutes les données, store par store. */
export type Donnees = { [S in StoreName]: Stores[S][] };

/** Lit toutes les données en une transaction (instantané cohérent). */
export async function toutLire(): Promise<Donnees> {
  const db = await open();
  const tx = db.transaction(STORES);
  const res = await Promise.all(STORES.map((s) => wrap(tx.objectStore(s).getAll())));
  return Object.fromEntries(STORES.map((s, i) => [s, res[i]])) as Donnees;
}

/**
 * Remplace toutes les données en une seule transaction : si une écriture échoue,
 * la transaction est annulée et la base reste telle qu'elle était.
 */
export async function toutRemplacer(donnees: Donnees): Promise<void> {
  const db = await open();
  const tx = db.transaction(STORES, "readwrite");
  const fin = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Import annulé"));
  });
  try {
    for (const s of STORES) {
      const store = tx.objectStore(s);
      store.clear();
      for (const v of donnees[s]) store.put(v);
    }
  } catch (e) {
    tx.abort();
    throw e;
  }
  await fin;
}

/** Conversation contenant ce Message-ID, s'il y en a une. */
export async function findConversationByMessageId(messageId: string): Promise<Conversation | undefined> {
  const res = await getByIndex("conversations", "messageIds", messageId);
  return res[0];
}

export function newId(): string {
  return crypto.randomUUID();
}
