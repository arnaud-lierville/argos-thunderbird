// Mode développement et base utilisée (arrière-plan seulement).
//
// Une version chargée en débogage (« Charger un module temporaire ») a le même identifiant que la
// version installée : elle voit la même base. Au premier lancement en développement, l'onglet demande
// quelle base utiliser : la base réelle (copie automatique d'abord, sauvegarde proposée) ou une base de
// test à part (vide ou recopiée depuis la base réelle), que la version installée n'ouvre jamais.
// Le choix et les traces du passage sont gardés dans une petite base à part, « argos-mode », lisible
// par toutes les versions (sa structure ne change pas) : la version installée y voit qu'une version de
// développement a utilisé la base réelle, et propose de continuer ou de revenir à la copie d'avant.

import { BASE_REELLE, BASE_TEST, lireAutreBase, supprimerBase, toutRemplacer, utiliserBase, verifierOuverture } from "./db";

export type BaseChoisie = "reelle" | "test";
/** Base de test : la garder telle quelle, la vider, ou la recopier depuis la base réelle. */
export type PreparationTest = "garder" | "vide" | "copie";

export interface ChoixDev {
  base: BaseChoisie;
  /** À faire au prochain démarrage, puis oublié (« garder » ensuite). */
  test?: PreparationTest;
}

/** Une version de développement a utilisé la base réelle. */
export interface PassageDev {
  version: string;
  depuis: string;
  jusqua: string;
  /** Copie automatique prise avant (dans la base réelle). */
  copieId?: string;
  /** Format des données de la version de développement (SCHEMA_DONNEES). */
  schema: number;
}

/** Ce que l'onglet doit savoir (requête `etatModeBase`, qui n'attend pas les données). */
export interface EtatModeBase {
  dev: boolean;
  /** Mode développement, premier lancement : l'onglet doit demander la base (les données attendent). */
  choixAttendu: boolean;
  base: BaseChoisie;
  /** Base réelle prise en développement à l'instant (entrée en mode développement) : proposer une sauvegarde. */
  sauvegardeAProposer: boolean;
  /** Version installée : une version de développement a utilisé la base réelle. */
  retour: PassageDev | null;
  /** La base réelle ne s'ouvre pas (structure modifiée par une version plus récente). */
  illisible: string | null;
  /** Base de test existante (pour « garder »). */
  testExiste: boolean;
}

// ---------------------------------------------------------------------------
// Petite base « argos-mode » (clé → valeur), version 1 pour toujours
// ---------------------------------------------------------------------------

function ouvrirMode(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("argos-mode", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function lireMode<T>(cle: string): Promise<T | undefined> {
  const db = await ouvrirMode();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const r = db.transaction("kv").objectStore("kv").get(cle);
      r.onsuccess = () => resolve(r.result as T | undefined);
      r.onerror = () => reject(r.error);
    });
  } finally {
    db.close();
  }
}

async function ecrireMode(cle: string, valeur: unknown): Promise<void> {
  const db = await ouvrirMode();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("kv", "readwrite");
      if (valeur === undefined) tx.objectStore("kv").delete(cle);
      else tx.objectStore("kv").put(valeur, cle);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function baseExiste(nom: string): Promise<boolean> {
  const liste = await indexedDB.databases?.().catch(() => undefined);
  if (liste) return liste.some((b) => b.name === nom);
  return (await lireAutreBase(nom)) !== null;
}

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------

export async function estDeveloppement(): Promise<boolean> {
  try {
    const moi = await messenger.management.getSelf();
    return moi?.installType === "development";
  } catch {
    return false;
  }
}

export const etatMode: EtatModeBase = {
  dev: false,
  choixAttendu: false,
  base: "reelle",
  sauvegardeAProposer: false,
  retour: null,
  illisible: null,
  testExiste: false,
};

let recevoirChoix: ((c: ChoixDev) => void) | null = null;

/** Réponse de l'onglet au premier lancement en développement. */
export function choixRecu(c: ChoixDev): void {
  recevoirChoix?.(c);
  recevoirChoix = null;
}

/** Changer de base pendant le mode développement : gardé, puis rechargement du module. */
export async function changerDeBase(c: ChoixDev): Promise<void> {
  await ecrireMode("choixDev", c);
}

/**
 * Choisit la base avant toute lecture des données. En développement sans choix gardé : attend la
 * réponse de l'onglet (`ouvrirOnglet` est appelé pour la demander). Renvoie true si la base réelle
 * vient d'être prise en développement (entrée en mode développement : copie à prendre).
 */
export async function preparerBase(ouvrirOnglet: () => Promise<void>, version: string, schema: number): Promise<{ entreeDev: boolean }> {
  etatMode.dev = await estDeveloppement();
  if (!etatMode.dev) {
    utiliserBase(BASE_REELLE);
    etatMode.retour = (await lireMode<PassageDev>("passageDev").catch(() => undefined)) ?? null;
    await verifierOuverture().catch((e: DOMException) => {
      etatMode.illisible = e?.name === "VersionError" ? "structure" : String(e?.message ?? e);
    });
    return { entreeDev: false };
  }

  etatMode.testExiste = await baseExiste(BASE_TEST).catch(() => false);
  let choix = await lireMode<ChoixDev>("choixDev").catch(() => undefined);
  if (!choix) {
    etatMode.choixAttendu = true;
    const attente = new Promise<ChoixDev>((resolve) => (recevoirChoix = resolve));
    await ouvrirOnglet().catch((e) => console.warn("Argos : onglet non ouvert", e));
    choix = await attente;
    etatMode.choixAttendu = false;
  }
  await ecrireMode("choixDev", { base: choix.base });
  etatMode.base = choix.base;

  if (choix.base === "test") {
    if (choix.test === "vide" || choix.test === "copie") await supprimerBase(BASE_TEST);
    const copie = choix.test === "copie" ? await lireAutreBase(BASE_REELLE) : null;
    utiliserBase(BASE_TEST);
    // Copie au format de la base réelle : la migration du démarrage la met au format de cette version.
    if (copie) {
      // Les établissements ne sont pas copiés : sans leur date, la liste est retéléchargée.
      copie.reglages = copie.reglages.filter((r) => r.cle !== "etablissementsMajLe");
      await toutRemplacer(copie);
    }
    return { entreeDev: false };
  }

  utiliserBase(BASE_REELLE);
  const maintenant = new Date().toISOString();
  const passage = await lireMode<PassageDev>("passageDev");
  if (passage) {
    await ecrireMode("passageDev", { ...passage, version, schema, jusqua: maintenant });
    return { entreeDev: false };
  }
  await ecrireMode("passageDev", { version, schema, depuis: maintenant, jusqua: maintenant } satisfies PassageDev);
  etatMode.sauvegardeAProposer = true;
  return { entreeDev: true };
}

/** Copie prise à l'entrée en mode développement : notée pour la proposer au retour. */
export async function noterCopieAvantDev(copieId: string): Promise<void> {
  const passage = await lireMode<PassageDev>("passageDev");
  if (passage) await ecrireMode("passageDev", { ...passage, copieId });
}

/** Retour à la version installée traité (continuer ou copie restaurée). */
export async function oublierPassageDev(): Promise<void> {
  await ecrireMode("passageDev", undefined);
  etatMode.retour = null;
}

/** Base réelle illisible : l'effacer (après confirmation dans l'onglet) pour repartir d'une sauvegarde. */
export async function effacerBaseReelle(): Promise<void> {
  await supprimerBase(BASE_REELLE);
  await oublierPassageDev();
}
