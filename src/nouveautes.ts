// « Quoi de neuf » : les notes du CHANGELOG des versions installées depuis la précédente.
// Le CHANGELOG est intégré à l'extension au build (rien n'est téléchargé).

import { comparerVersions } from "./migrations";

/** Rubriques montrées, avec leur titre à l'écran. « Données » est remplacée par une phrase simple. */
const RUBRIQUES: Record<string, string> = {
  Ajouté: "Nouveau",
  Modifié: "Changé",
  Corrigé: "Corrigé",
  Retiré: "Retiré",
  Confidentialité: "Confidentialité",
};

/** Une ligne d'« En bref » : `- [icone] **Titre** : phrase.` */
export interface Nouveaute {
  icone: string;
  titre: string;
  texte: string;
}

export interface NotesVersion {
  /** Version de package.json (« 1.1.0-rc.1 »), ou null pour « Non publié ». */
  version: string | null;
  date?: string;
  /** Résumé en tête de section (Markdown), s'il y en a un. */
  resume: string;
  /** Rubrique « En bref » (écrite pour cet écran), vide si la version n'en a pas. */
  enBref: Nouveaute[];
  rubriques: { titre: string; markdown: string }[];
}

/** « - [ciseaux] **Détacher un mail** : une réponse… » → { icone, titre, texte }. */
export function lireEnBref(markdown: string): Nouveaute[] {
  const res: Nouveaute[] = [];
  for (const ligne of markdown.split("\n")) {
    const m = /^- \[([a-zA-Z]+)\] \*\*(.+?)\*\*\s*:\s*(.+)$/.exec(ligne.trim());
    if (m) res.push({ icone: m[1], titre: m[2], texte: m[3] });
  }
  return res;
}

/** Découpe le CHANGELOG en sections de version, de la plus récente à la plus ancienne. */
function sections(journal: string): (NotesVersion & { manifest?: string })[] {
  const res: (NotesVersion & { manifest?: string })[] = [];
  const blocs = journal.split(/^## /m).slice(1);
  for (const bloc of blocs) {
    const [entete, ...lignes] = bloc.split("\n");
    const m = /^\[([^\]]+)\](?: — (\d{4}-\d{2}-\d{2}))?(?: \(manifest ([\d.]+)\))?/.exec(entete);
    if (!m) continue;
    const nonPublie = m[1] === "Non publié";
    const corps = lignes.join("\n");
    const [resume, ...parties] = corps.split(/^### /m);
    const enBref = lireEnBref(parties.find((p) => p.startsWith("En bref"))?.slice("En bref".length) ?? "");
    const rubriques = parties
      .map((p) => {
        const [titre, ...reste] = p.split("\n");
        return { titre: RUBRIQUES[titre.trim()], markdown: reste.join("\n").trim() };
      })
      .filter((r) => r.titre && r.markdown);
    res.push({
      version: nonPublie ? null : m[1],
      ...(m[2] ? { date: m[2] } : {}),
      ...(nonPublie ? {} : { manifest: m[3] ?? m[1] }),
      // « Format des données inchangé (2). » : remplacé à l'écran par une phrase simple.
      resume: resume.replace(/\s*Format des données[^.]*\./g, "").trim(),
      enBref,
      rubriques,
    });
  }
  return res;
}

/** Version lisible (celle du CHANGELOG, « 1.1.0-rc.1 ») d'une version du manifest (« 1.0.99.1 »). */
export function versionLisible(journal: string, manifest: string): string {
  return sections(journal).find((s) => s.manifest && comparerVersions(s.manifest, manifest) === 0)?.version ?? manifest;
}

/**
 * Notes des versions installées après `de` jusqu'à `vers` comprise (versions du manifest).
 * Version en développement (aucune section pour `vers`) : la section « Non publié » en tête.
 */
export function notesDepuis(journal: string, de: string | null, vers: string): NotesVersion[] {
  const toutes = sections(journal);
  const publiees = toutes.filter(
    (s) => s.manifest && comparerVersions(s.manifest, vers) <= 0 && (!de || comparerVersions(s.manifest, de) > 0),
  );
  const connue = toutes.some((s) => s.manifest && comparerVersions(s.manifest, vers) === 0);
  const enCours = connue ? [] : toutes.filter((s) => s.version === null && (s.resume || s.enBref.length || s.rubriques.length));
  // Sans version précédente connue : seulement la version installée.
  const choisies = de ? [...enCours, ...publiees] : [...enCours, ...publiees.slice(0, enCours.length ? 0 : 1)];
  return choisies.map(({ manifest: _m, ...n }) => n);
}
