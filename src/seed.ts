// Domaines créés au premier lancement, avec leurs champs propres (validés le 29/11/2026).

import { get, getAll, newId, put, remove } from "./db";
import type { Domaine, Dossier } from "./types";

const DOMAINES_INITIAUX: Domaine[] = [
  {
    id: "rpdm2",
    nom: "RPDM2",
    couleur: "#1D6FD8",
    ordre: 1,
    champs: [
      { id: "etablissement", label: "Établissement", type: "etablissement" },
      { id: "contacts", label: "Contacts (coordonnateur, chef d'établissement)", type: "texte" },
      { id: "prochaine", label: "Prochaine réunion ou visite", type: "date" },
      { id: "bilan", label: "Date du bilan", type: "date" },
      { id: "ia_ipr", label: "Point IA-IPR", type: "date" },
    ],
  },
  {
    id: "labomaths",
    nom: "Labomaths",
    couleur: "#C2410C",
    ordre: 2,
    champs: [
      { id: "etablissement", label: "Établissement", type: "etablissement" },
      { id: "referent", label: "Référent du labo", type: "texte" },
      { id: "niveau", label: "Niveau du labo", type: "texte" },
      { id: "axes", label: "Axes travaillés", type: "texte" },
    ],
  },
  {
    id: "ppcr",
    nom: "PPCR",
    couleur: "#7C3AED",
    ordre: 3,
    champs: [
      { id: "personne", label: "Personne", type: "texte" },
      { id: "etablissement", label: "Établissement", type: "etablissement" },
      { id: "date_rdv", label: "Date du rendez-vous", type: "date" },
      {
        id: "etape",
        label: "Étape",
        type: "choix",
        options: ["À planifier", "Planifié", "Réalisé", "Compte rendu rédigé"],
      },
    ],
  },
];

/** Nom du dossier créé dans chaque domaine pour les mails qui ne visent aucun dossier particulier. */
export const NOM_DOSSIER_GENERAL = "Général";

/**
 * À chaque démarrage : domaines initiaux (premier lancement), dossier « Général » de
 * chaque domaine, et reprise des anciens rattachements au domaine seul.
 * Tout est idempotent : relancer ne crée rien en double.
 */
export async function preparerDonnees(): Promise<void> {
  // Les domaines initiaux ne sont créés qu'au tout premier lancement : si l'utilisateur
  // supprime ensuite tous ses domaines, ils ne reviennent pas.
  if (!(await get("reglages", "initialise"))) {
    if ((await getAll("domaines")).length === 0) {
      for (const d of DOMAINES_INITIAUX) await put("domaines", d);
    }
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
