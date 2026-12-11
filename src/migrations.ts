// Migrations des données Argos.
//
// Le « format des données » (schéma) est un numéro, distinct de la version d'Argos. Il ne change
// que si une nouvelle version d'Argos doit réorganiser les données (renommer un champ, scinder
// un store…). Chaque migration transforme les données du format précédent ; les mêmes
// migrations servent au démarrage (base locale) et à l'import d'une sauvegarde ancienne.
//
// Pour changer le format :
//   1. ajouter une migration { vers: SCHEMA_DONNEES + 1, … } à la fin de MIGRATIONS ;
//   2. augmenter SCHEMA_DONNEES ;
//   3. si la migration a besoin d'un nouveau store ou d'un index, l'ajouter aussi dans db.ts
//      (DB_VERSION, onupgradeneeded) : la structure de la base y est créée avant les migrations.
// Une migration reçoit une copie des données et ne doit pas dépendre de l'heure ni du réseau.

import type { Donnees } from "./db";

/**
 * Format actuel des données.
 * 1 = format des RC 1 à 4 (sauvegardes « version: 1 ») ;
 * 2 = champs « Établissement » toujours de type Établissement (1.0.0-rc.5) ;
 * 3 = dossiers importés de Grist sans rien d'Argos retirés (1.7).
 */
export const SCHEMA_DONNEES = 3;

/** Clé du réglage qui retient le format des données de la base locale. */
export const CLE_SCHEMA = "schemaDonnees";

interface Migration {
  /** Format obtenu après la migration. */
  vers: number;
  /** Ce qu'elle fait, en clair (affiché dans la console). */
  description: string;
  appliquer(d: Donnees): Donnees;
}

/** « Établissement » → « etablissement » (comparaison des libellés). */
function sansAccents(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Dans l'ordre des formats. */
const MIGRATIONS: Migration[] = [
  {
    vers: 2,
    description: "champs texte « Établissement » passés en type Établissement",
    // Décidé le 01/12/2026 : un champ « Établissement » désigne toujours un établissement de
    // l'annuaire (valeur = UAI). Seul le type change ici (pas de réseau dans une migration) ;
    // les valeurs sont reconnues ensuite par l'arrière-plan (reconnaitreEtablissements), dès
    // que la liste des établissements est disponible. Les autres restent « à revoir ».
    appliquer(d) {
      for (const dom of d.domaines) {
        for (const c of dom.champs) {
          if (c.type === "texte" && !c.masque && (c.id === "etablissement" || sansAccents(c.label) === "etablissement")) {
            c.type = "etablissement";
          }
        }
      }
      return d;
    },
  },
  {
    vers: 3,
    description: "dossiers importés de Grist sans conversation, note, tâche, rendez-vous ni rapport retirés",
    // Décidé le 11/12/2026 (1.7) : Grist a sa propre vue ; un dossier importé n'était qu'une copie de
    // sa ligne. Ceux qui portent quelque chose d'Argos restent, reliés à leur ligne (`source`).
    appliquer(d) {
      const rattaches = new Set(d.rattachements.map((r) => r.dossierId));
      const vide = (x: (typeof d.dossiers)[number]) =>
        !!x.source && !rattaches.has(x.id) && !x.notes?.trim() && !x.taches?.length && !x.rendezVous?.length && !x.rapports?.length;
      d.dossiers = d.dossiers.filter((x) => !vide(x));
      return d;
    },
  },
];

/** Met des données au format actuel. Lève une erreur si elles viennent d'une version plus récente. */
export function migrerDonnees(donnees: Donnees, depuis: number): Donnees {
  if (!Number.isInteger(depuis) || depuis < 1) throw new Error(`Format de données inconnu : ${String(depuis)}.`);
  if (depuis > SCHEMA_DONNEES) {
    throw new Error(
      `Ces données viennent d'une version plus récente d'Argos (format ${depuis}, ` +
        `cette version lit jusqu'au format ${SCHEMA_DONNEES}). Mettez Argos à jour.`,
    );
  }
  let d = structuredClone(donnees);
  for (const m of MIGRATIONS) {
    if (m.vers <= depuis) continue;
    console.info(`Argos : migration des données vers le format ${m.vers} (${m.description})`);
    d = m.appliquer(d);
  }
  return avecSchema(d);
}

/** Inscrit le format actuel dans les réglages des données. */
function avecSchema(d: Donnees): Donnees {
  d.reglages = d.reglages.filter((r) => r.cle !== CLE_SCHEMA);
  d.reglages.push({ cle: CLE_SCHEMA, valeur: SCHEMA_DONNEES });
  return d;
}

// Garde-fou : la dernière migration doit mener au format actuel.
const derniere = MIGRATIONS.at(-1)?.vers ?? 1;
if (derniere !== SCHEMA_DONNEES) {
  throw new Error(`migrations.ts : SCHEMA_DONNEES (${SCHEMA_DONNEES}) ≠ dernière migration (${derniere}).`);
}

/** Compare deux numéros de version « 0.99.3 », « 1.0.0 » (négatif si a < b). */
export function comparerVersions(a: string, b: string): number {
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}
