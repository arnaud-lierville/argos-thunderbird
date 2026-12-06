// Mode développement et base illisible (arrière-plan seulement).
//
// La version de développement (npm run build / watch) est un **autre module** pour Thunderbird :
// identifiant `argos-dev@arnaud.local` (vite.config.ts), donc son propre stockage. La charger ou la
// retirer ne touche jamais la version installée ni sa base. Pour travailler sur ses données : exporter
// une sauvegarde depuis la version installée, l'importer dans la version de développement.
//
// Base illisible : une version plus récente a changé la structure de la base (DB_VERSION) ; cette
// version ne peut pas l'ouvrir. L'onglet l'explique et propose de l'effacer pour importer une sauvegarde.

import { supprimerBase, verifierOuverture, BASE_REELLE } from "./db";

/** Identifiant de la version de développement (voir vite.config.ts). */
export const ID_DEVELOPPEMENT = "argos-dev@arnaud.local";

/** Ce que l'onglet doit savoir (requête `etatModeBase`, qui n'attend pas les données). */
export interface EtatModeBase {
  dev: boolean;
  /** La base ne s'ouvre pas (structure modifiée par une version plus récente). */
  illisible: string | null;
}

export const etatMode: EtatModeBase = { dev: false, illisible: null };

export function estDeveloppement(): boolean {
  return messenger.runtime.id === ID_DEVELOPPEMENT;
}

/** Avant toute lecture des données : la base s'ouvre-t-elle ? */
export async function preparerBase(): Promise<void> {
  etatMode.dev = estDeveloppement();
  await verifierOuverture().catch((e: DOMException) => {
    etatMode.illisible = e?.name === "VersionError" ? "structure" : String(e?.message ?? e);
  });
}

/** Base illisible : l'effacer (après double confirmation dans l'onglet) pour repartir d'une sauvegarde. */
export async function effacerBaseIllisible(): Promise<void> {
  await supprimerBase(BASE_REELLE);
}
