// Préparation des données au démarrage : dossier « Général » de chaque domaine, reprise
// des anciens rattachements au domaine seul.
//
// Depuis le 01/12/2026, aucun domaine n'est créé au premier lancement : l'accueil de l'onglet
// propose d'en créer un (libre ou à partir d'un modèle, voir modeles.ts). Les anciens domaines
// initiaux (RPDM2, Labomaths, PPCR) sont devenus des modèles.

import { get, getAll, newId, put, remove } from "./db";
import type { Domaine, Dossier } from "./types";

/** Nom du dossier créé dans chaque domaine pour les mails qui ne visent aucun dossier particulier. */
export const NOM_DOSSIER_GENERAL = "Général";

/**
 * À chaque démarrage : marque du premier lancement, dossier « Général » de
 * chaque domaine, et reprise des anciens rattachements au domaine seul.
 * Tout est idempotent : relancer ne crée rien en double.
 */
export async function preparerDonnees(): Promise<void> {
  // Marque du premier lancement (gardée pour les installations existantes et les sauvegardes).
  if (!(await get("reglages", "initialise"))) {
    await put("reglages", { cle: "initialise", valeur: new Date().toISOString() });
  }
  for (const dom of await getAll("domaines")) await assurerDossierGeneral(dom);
  await migrerRattachementsAuDomaineSeul();
}

/**
 * Crée le dossier « Général » d'un domaine s'il n'en a pas encore.
 * Une fois créé, c'est un dossier ordinaire : l'utilisateur peut le renommer ou le mettre en veille,
 * il n'est pas recréé (le domaine garde son id).
 */
export async function assurerDossierGeneral(dom: Domaine): Promise<Dossier> {
  const existant = dom.dossierGeneralId ? await get("dossiers", dom.dossierGeneralId) : undefined;
  if (existant) return existant;
  const maintenant = new Date().toISOString();
  const d: Dossier = {
    id: newId(),
    domaineId: dom.id,
    nom: NOM_DOSSIER_GENERAL,
    etat: "actif",
    valeurs: {},
    notes: "",
    creeLe: maintenant,
    modifieLe: maintenant,
  };
  await put("dossiers", d);
  await put("domaines", { ...dom, dossierGeneralId: d.id });
  return d;
}

/**
 * Avant le 29/11/2026, une conversation pouvait être rattachée à un domaine sans dossier.
 * Ces rattachements passent dans le dossier « Général » du domaine (en gardant leur état) ;
 * si la conversation y est déjà, le doublon est supprimé.
 */
async function migrerRattachementsAuDomaineSeul(): Promise<void> {
  const tous = await getAll("rattachements");
  const anciens = tous.filter((r) => !(r as { dossierId?: string }).dossierId);
  if (!anciens.length) return;
  const domaines = new Map((await getAll("domaines")).map((d) => [d.id, d]));
  for (const r of anciens) {
    const dom = domaines.get(r.domaineId);
    if (!dom?.dossierGeneralId) {
      console.warn("Argos : rattachement sans dossier ni domaine connu, ignoré", r);
      continue;
    }
    const deja = tous.some((x) => x.conversationId === r.conversationId && x.dossierId === dom.dossierGeneralId);
    if (deja) await remove("rattachements", r.id);
    else await put("rattachements", { ...r, dossierId: dom.dossierGeneralId });
  }
  console.info(`Argos : ${anciens.length} rattachement(s) au domaine seul repris dans « ${NOM_DOSSIER_GENERAL} »`);
}
