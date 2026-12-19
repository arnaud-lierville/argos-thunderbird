// Modèles de domaine proposés à la création (validés le 01/12/2026).
// Un modèle ne fait que pré-remplir le formulaire « Nouveau domaine » : nom, description, champs.
// Tout reste modifiable avant de créer le domaine (champs décochés, dupliqués, renommés…),
// et le domaine créé ne garde aucun lien avec son modèle.

import type { ChampPropre } from "./types";

export interface ModeleDomaine {
  id: string;
  /** Nom du modèle dans la liste « Partir de ». */
  titre: string;
  /** Nom proposé pour le domaine. */
  nom: string;
  description: string;
  /** Icône proposée (clé de `ICONES_DOMAINES`). */
  icone: string;
  /** Les dossiers comportent des déplacements (case cochée d'office). */
  deplacements?: boolean;
  champs: (Omit<ChampPropre, "id"> & {
    /** Proposé mais décoché dans le formulaire : à cocher pour le créer. */
    decoche?: boolean;
  })[];
}

/** Couleurs proposées pour un domaine. */
export const PALETTE = [
  { couleur: "#1d6fd8", nom: "Bleu" },
  { couleur: "#c2410c", nom: "Orange" },
  { couleur: "#7c3aed", nom: "Violet" },
  { couleur: "#15803d", nom: "Vert" },
  { couleur: "#be123c", nom: "Framboise" },
  { couleur: "#0e7490", nom: "Bleu canard" },
  { couleur: "#a16207", nom: "Ocre" },
  { couleur: "#4b5563", nom: "Gris" },
];

export const MODELES_DOMAINE: ModeleDomaine[] = [
  {
    id: "rpdm2",
    icone: "ecole",
    deplacements: true,
    titre: "RPDM2",
    nom: "RPDM2",
    description: "Accompagnement d'établissement : un dossier par collège ou équipe accompagnée (visites, bilan, interlocuteurs).",
    champs: [
      { label: "Établissement", type: "etablissement" },
      { label: "Référent", type: "personne" },
      { label: "Chef d'établissement", type: "personne" },
      { label: "Prochaine visite", type: "date", echeance: true, apresEcheance: "suivante", decoche: true },
      { label: "Date du bilan", type: "date", echeance: true, decoche: true },
      { label: "Étape", type: "choix", options: ["À lancer", "En cours", "Bilan fait"] },
    ],
  },
  {
    id: "labomaths",
    icone: "calculatrice",
    titre: "Labomaths",
    nom: "Labomaths",
    description: "Un dossier par laboratoire de mathématiques : référents, niveaux, axes de travail, séances.",
    champs: [
      { label: "Établissement", type: "etablissement" },
      { label: "Référents", type: "personnes" },
      { label: "Niveaux", type: "choix_multiple", options: ["Collège", "Lycée"] },
      { label: "Axes travaillés", type: "texte_long", decoche: true },
      { label: "Prochaine séance", type: "date", echeance: true, apresEcheance: "suivante", decoche: true },
    ],
  },
  {
    id: "ppcr",
    icone: "calendrier",
    deplacements: true,
    titre: "PPCR",
    nom: "PPCR",
    description: "Rendez-vous de carrière : un dossier par rendez-vous (personne, date, étapes jusqu'au compte rendu).",
    champs: [
      { label: "Personne", type: "personne" },
      { label: "Établissement", type: "etablissement" },
      { label: "Date du rendez-vous", type: "date", echeance: true, apresEcheance: "clore" },
      { label: "Étape", type: "choix", options: ["À planifier", "Planifié", "Réalisé", "Compte rendu rédigé"] },
      { label: "Compte rendu transmis le", type: "date" },
    ],
  },
  {
    id: "inspection",
    icone: "medaille",
    deplacements: true,
    titre: "Inspection individuelle",
    nom: "Inspections",
    description: "Un dossier par inspection : motif, visite, rapport et suites.",
    champs: [
      { label: "Personne inspectée", type: "personne" },
      { label: "Établissement", type: "etablissement" },
      {
        label: "Motif",
        type: "choix",
        options: [
          "Titularisation",
          "Demande de l'intéressé",
          "Demande du chef d'établissement",
          "Accompagnement",
          "Contractuel",
          "Autre",
        ],
      },
      { label: "Date de la visite", type: "date", echeance: true, apresEcheance: "clore" },
      { label: "Étape", type: "choix", options: ["À planifier", "Prévenu", "Visite faite", "Rapport rédigé", "Rapport transmis"] },
      { label: "Rapport transmis le", type: "date" },
      { label: "Suite prévue", type: "texte_long" },
    ],
  },
  {
    id: "stagiaires",
    icone: "toque",
    deplacements: true,
    titre: "Suivi des stagiaires et néo-titulaires",
    nom: "Stagiaires",
    description: "Un dossier par stagiaire ou néo-titulaire : tuteur, visites, avis.",
    champs: [
      { label: "Stagiaire", type: "personne" },
      { label: "Tuteur", type: "personne" },
      { label: "Chargé de mission", type: "personne" },
      { label: "Établissement", type: "etablissement" },
      { label: "Prochaine visite", type: "date", echeance: true, apresEcheance: "suivante", decoche: true },
      { label: "Avis", type: "choix", options: ["Favorable", "Réservé", "Défavorable"] },
      { label: "Espace partagé", type: "lien", decoche: true },
    ],
  },
  {
    id: "formation",
    icone: "tableau",
    titre: "Mes formations",
    nom: "Mes formations",
    description: "Un dossier par formation suivie ou animée : sessions, lieu, frais.",
    champs: [
      { label: "Intitulé", type: "texte" },
      { label: "Code du dispositif", type: "texte" },
      { label: "Lieu", type: "etablissement" },
      { label: "Prochaine session", type: "date", echeance: true, apresEcheance: "suivante" },
      { label: "Frais", type: "choix", options: ["À faire", "En cours", "Fait"] },
      { label: "Lien", type: "lien" },
    ],
  },
  {
    id: "projet",
    icone: "groupe",
    titre: "Groupe de travail ou projet",
    nom: "Groupes de travail",
    description: "Un dossier par groupe ou projet : pilote, objectif, réunions, livrable.",
    champs: [
      { label: "Pilote", type: "personne" },
      { label: "Objectif", type: "texte_long" },
      { label: "Prochaine réunion", type: "date", echeance: true, apresEcheance: "suivante" },
      { label: "Livrable attendu le", type: "date", echeance: true },
      { label: "Participants", type: "personnes", options: ["Pilote", "Membre", "Relecteur"] },
      { label: "Espace partagé", type: "lien" },
    ],
  },
  {
    id: "examens",
    icone: "liste",
    titre: "Examens et concours",
    nom: "Examens et concours",
    description: "Un dossier par session ou épreuve : rôle tenu, participants, échéances.",
    champs: [
      { label: "Intitulé", type: "texte" },
      { label: "Session", type: "texte" },
      { label: "Mon rôle", type: "choix", options: ["Concepteur", "Relecteur", "Jury", "Commission"] },
      { label: "Échéance", type: "date", echeance: true },
      { label: "Participants", type: "personnes", options: ["Président", "Membre du jury", "Correcteur", "Concepteur"] },
      { label: "Lien", type: "lien" },
    ],
  },
  {
    id: "evenement",
    icone: "annonce",
    titre: "Événement",
    nom: "Événements",
    description: "Un dossier par événement (Semaine des maths, olympiades…) : date, participants.",
    champs: [
      { label: "Date de l'événement", type: "date", echeance: true, apresEcheance: "clore" },
      { label: "Établissements participants", type: "texte_long" },
      { label: "Lien", type: "lien" },
    ],
  },
  {
    id: "rmd",
    icone: "lieu",
    titre: "RMD",
    nom: "RMD",
    description: "Un dossier par référent mathématiques : son secteur (circonscription de l'annuaire).",
    champs: [
      { label: "Référent", type: "personne" },
      // Les circonscriptions du 1er degré sont dans l'annuaire (Service Administratif).
      { label: "Secteur (circonscription)", type: "etablissement" },
    ],
  },
  {
    id: "inspe",
    icone: "livre",
    titre: "Inspé",
    nom: "Inspé",
    description: "Interventions à l'Inspé Centre-Val de Loire : un dossier par module ou intervention.",
    champs: [
      { label: "Site", type: "choix", options: ["Orléans", "Tours", "Blois", "Bourges", "Chartres", "Châteauroux"] },
      { label: "Public", type: "choix_multiple", options: ["L1", "M1", "M2"] },
    ],
  },
];
