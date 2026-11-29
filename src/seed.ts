// Domaines créés au premier lancement, avec leurs champs propres (validés le 29/11/2026).

import { getAll, put } from "./db";
import type { Domaine } from "./types";

const DOMAINES_INITIAUX: Domaine[] = [
  {
    id: "rpdm2",
    nom: "RPDM2",
    couleur: "#1D6FD8",
    ordre: 1,
    champs: [
      { id: "etablissement", label: "Établissement", type: "texte" },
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
      { id: "etablissement", label: "Établissement", type: "texte" },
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
      { id: "etablissement", label: "Établissement", type: "texte" },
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

export async function seedIfEmpty(): Promise<void> {
  const existants = await getAll("domaines");
  if (existants.length > 0) return;
  for (const d of DOMAINES_INITIAUX) await put("domaines", d);
}
