// Stockage local (IndexedDB). Utilisé uniquement par le script d'arrière-plan :
// les pages (popup, onglet, bandeau) passent par des messages (voir messages.ts).

import type { Contact, Conversation, Domaine, Dossier, Etablissement, Rattachement } from "./types";

/** Base réelle (la seule que la version installée ouvre) et base de test (mode développement). */
export const BASE_REELLE = "argos";
export const BASE_TEST = "argos-dev";
const DB_VERSION = 5;
/** Base ouverte : choisie au démarrage (mode-base.ts), avant tout accès. */
let nomBase = BASE_REELLE;

/** Choisit la base avant la première ouverture (mode développement). */
export function utiliserBase(nom: string): void {
  if (dbPromise) throw new Error("Base déjà ouverte : choisir la base avant tout accès");
  nomBase = nom;
}

export function baseUtilisee(): string {
  return nomBase;
}

/** Ouvre la base choisie ; rejette (ex. VersionError) si elle ne peut pas l'être. */
export async function verifierOuverture(): Promise<void> {
  await open();
}

/** Supprime une base entière (base de test à vider, ou base illisible après confirmation). */
export function supprimerBase(nom: string): Promise<void> {
  if (nom === nomBase) dbPromise = null;
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(nom);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("Base encore ouverte"));
  });
}

/**
 * Lit les données d'une autre base **sans la modifier** : ouverture sans numéro de version
 * (pas de mise à niveau de structure), stores absents ignorés. null si elle n'existe pas.
 */
export function lireAutreBase(nom: string): Promise<Donnees | null> {
  return new Promise((resolve, reject) => {
    let creee = false;
    const req = indexedDB.open(nom);
    req.onupgradeneeded = () => {
      // Elle n'existait pas : on annule la création.
      creee = true;
      req.transaction?.abort();
    };
    req.onerror = () => (creee ? resolve(null) : reject(req.error));
    req.onsuccess = async () => {
      const db = req.result;
      try {
        const presents = STORES.filter((s) => db.objectStoreNames.contains(s));
        const tx = db.transaction(presents);
        const res = await Promise.all(presents.map((s) => wrap(tx.objectStore(s).getAll())));
        const d = Object.fromEntries(STORES.map((s) => [s, []])) as unknown as Donnees;
        presents.forEach((s, i) => ((d as Record<string, unknown[]>)[s] = res[i]));
        resolve(d);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}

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
  contacts: Contact;
  etablissements: Etablissement;
  instantanes: Instantane;
};
export type StoreName = keyof Stores;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(nomBase, DB_VERSION);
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
      // Version 3 (29/11/2026) : annuaire (une fiche par adresse e-mail).
      if (avant < 3) db.createObjectStore("contacts", { keyPath: "email" });
      // Version 4 (29/11/2026) : établissements de l'académie (données publiques, retéléchargeables).
      if (avant < 4) db.createObjectStore("etablissements", { keyPath: "uai" });
      // Version 5 (30/11/2026) : copies automatiques des données (avant une mise à jour, une migration…).
      if (avant < 5) db.createObjectStore("instantanes", { keyPath: "id" });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Une autre ouverture demande une version plus récente (ou une suppression) : on cède.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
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

/**
 * Stores des sauvegardes (export / import). Les établissements n'en font pas partie :
 * ce sont des données publiques qu'on retélécharge, et l'import ne doit pas les effacer.
 */
export const STORES = ["domaines", "dossiers", "conversations", "rattachements", "reglages", "contacts"] as const;
type StoreSauvegarde = (typeof STORES)[number];

/** Toutes les données sauvegardées, store par store. */
export type Donnees = { [S in StoreSauvegarde]: Stores[S][] };

/** Lit toutes les données en une transaction (instantané cohérent). */
export async function toutLire(): Promise<Donnees> {
  const db = await open();
  const tx = db.transaction([...STORES]);
  const res = await Promise.all(STORES.map((s) => wrap(tx.objectStore(s).getAll())));
  return Object.fromEntries(STORES.map((s, i) => [s, res[i]])) as Donnees;
}

/**
 * Remplace toutes les données en une seule transaction : si une écriture échoue,
 * la transaction est annulée et la base reste telle qu'elle était.
 */
export async function toutRemplacer(donnees: Donnees): Promise<void> {
  const db = await open();
  const tx = db.transaction([...STORES], "readwrite");
  const fin = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Import annulé"));
  });
  try {
    for (const s of STORES) {
      const store = tx.objectStore(s);
      store.clear();
      for (const v of donnees[s] as unknown[]) store.put(v);
    }
  } catch (e) {
    tx.abort();
    throw e;
  }
  await fin;
}

/** Remplace tout le contenu d'un store en une transaction (ex. établissements retéléchargés). */
export async function remplacerStore<S extends StoreName>(store: S, valeurs: Stores[S][]): Promise<void> {
  const db = await open();
  const tx = db.transaction(store, "readwrite");
  const fin = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Écriture annulée"));
  });
  const os = tx.objectStore(store);
  os.clear();
  for (const v of valeurs) os.put(v);
  await fin;
}

/**
 * Copie complète des données, prise automatiquement avant une opération risquée
 * (mise à jour d'Argos, migration des données, restauration). Hors sauvegardes exportées.
 */
export interface Instantane {
  id: string;
  /** Date de la copie (ISO). */
  le: string;
  /** Pourquoi elle a été prise, en clair (« avant la mise à jour 0.99.3 → 0.99.4 »). */
  raison: string;
  /** Version d'Argos qui l'a prise. */
  versionArgos: string;
  /** Format des données copiées (voir migrations.ts). */
  schema: number;
  donnees: Donnees;
}

/** Nombre de copies automatiques gardées (les plus anciennes sont effacées). */
const INSTANTANES_GARDES = 5;

/** Enregistre une copie automatique et efface les plus anciennes au-delà de INSTANTANES_GARDES. */
export async function ajouterInstantane(i: Instantane): Promise<void> {
  await put("instantanes", i);
  const tous = (await getAll("instantanes")).sort((a, b) => b.le.localeCompare(a.le));
  for (const vieux of tous.slice(INSTANTANES_GARDES)) await remove("instantanes", vieux.id);
}

/** Conversation contenant ce Message-ID, s'il y en a une. */
export async function findConversationByMessageId(messageId: string): Promise<Conversation | undefined> {
  const res = await getByIndex("conversations", "messageIds", messageId);
  return res[0];
}

export function newId(): string {
  return crypto.randomUUID();
}
