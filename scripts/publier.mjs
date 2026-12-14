// Prépare la publication d'une version d'Argos :
//   - vérifie que les versions du manifest et de package.json concordent ;
//   - vérifie que CHANGELOG.md a une section pour cette version (ses notes servent à la Release) ;
//   - construit argos-<version>.xpi ;
//   - ajoute (ou remplace) la version dans updates.json, lu chaque jour par Thunderbird ;
//   - régénère le site de présentation (docs/) avec la nouvelle version.
// Ne commite, ne pousse et ne publie rien : les commandes à lancer sont affichées à la fin.
//
// Usage : npm run publier

import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const DEPOT = "arnaud-lierville/argos-thunderbird";

const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8"));
const paquet = JSON.parse(readFileSync("package.json", "utf8"));
const version = manifest.version;
const id = manifest.browser_specific_settings.gecko.id;
const tbMin = manifest.browser_specific_settings.gecko.strict_min_version;

// Convention (CLAUDE.md, « Versions ») : la version du manifest qui correspond à celle de package.json.
function manifestAttendu(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/.exec(v);
  if (!m) return null;
  const [X, Y, Z, N] = [m[1], m[2], m[3], m[4]].map((x) => (x === undefined ? undefined : Number(x)));
  if (N === undefined) return `${X}.${Y}.${Z}`;
  if (Z !== 0) return null; // un correctif n'a pas de RC
  if (X === 1 && Y === 0) return `0.99.${N}`; // RC de la 1.0 (déjà publiées ainsi)
  if (Y > 0) return `${X}.${Y - 1}.99.${N}`;
  return `${X - 1}.99.99.${N}`;
}
const attendu = manifestAttendu(paquet.version);
if (!attendu) {
  console.error(`Version de package.json non conforme : ${paquet.version} (X.Y.Z ou X.Y.0-rc.N).`);
  process.exit(1);
}
if (version !== attendu) {
  console.error(`Versions discordantes : package.json ${paquet.version} → manifest attendu ${attendu}, trouvé ${version}.`);
  process.exit(1);
}
const rc = paquet.version.includes("-rc.");

// Notes de version : la section « ## [<version package.json>] » de CHANGELOG.md.
const journal = readFileSync("CHANGELOG.md", "utf8");
const echappee = paquet.version.replace(/[.]/g, "\\.");
const section = new RegExp(`^## \\[${echappee}\\][^\\n]*\\n([\\s\\S]*?)(?=^## \\[|(?![\\s\\S]))`, "m").exec(journal);
if (!section || !section[1].trim()) {
  console.error(
    `CHANGELOG.md n'a pas de section « ## [${paquet.version}] » (ou elle est vide).\n` +
      "Renommer « [Non publié] » en « [" + paquet.version + "] — <date> (manifest " + version + ") » avant de publier.",
  );
  process.exit(1);
}
// « En bref » (affiché dans Argos par « Quoi de neuf ») : obligatoire, une ligne par nouveauté.
if (!/^### En bref\n(- \[[a-zA-Z]+\] \*\*.+?\*\*\s*:.+\n?)+/m.test(section[1])) {
  console.error(
    `La section ${paquet.version} de CHANGELOG.md n'a pas de rubrique « ### En bref » (lue par « Quoi de neuf » dans Argos).\n` +
      "Format : « - [icone] **Titre** : une phrase. », icône de src/icones.ts.",
  );
  process.exit(1);
}
// Les icônes ([ciseaux]) ne servent qu'à Argos : retirées des notes de la Release.
const notes = section[1].trim().replace(/^- \[[a-zA-Z]+\] /gm, "- ");

function comparer(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

const FICHIER_MAJ = "updates.json";
const maj = existsSync(FICHIER_MAJ) ? JSON.parse(readFileSync(FICHIER_MAJ, "utf8")) : { addons: {} };
const versions = (maj.addons[id] ??= { updates: [] }).updates;
const plusHaute = versions.map((u) => u.version).sort(comparer).at(-1);
if (plusHaute && comparer(version, plusHaute) < 0) {
  console.error(`La version ${version} est plus ancienne que la dernière publiée (${plusHaute}).`);
  process.exit(1);
}

// dist/ ne doit jamais rester en version de publication (même id que la version installée :
// chargé en module temporaire puis retiré, il effacerait sa base). À la sortie, quelle qu'elle
// soit (fin normale, erreur, process.exit), dist/ est reconstruit en version de développement.
// Le .xpi est déjà fait : son empreinte ne change pas.
process.on("exit", () => {
  console.log("\nReconstruction de dist/ en version de développement (argos-dev@arnaud.local)…");
  try {
    execSync("npm run build", { stdio: ["ignore", "ignore", "inherit"] });
    console.log("dist/ : version de développement.");
  } catch {
    console.error("Attention : dist/ n'a pas été reconstruit. Lancer npm run build avant de charger dist/ dans Thunderbird.");
  }
});
execSync("npm run build:publication", { stdio: "inherit" });
// Garde-fou : jamais un .xpi avec l'identifiant de développement (autre module, autre base).
const construit = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
if (construit.browser_specific_settings?.gecko?.id !== id || !construit.browser_specific_settings?.gecko?.update_url) {
  console.error(`dist/manifest.json n'est pas celui de la publication (id ${construit.browser_specific_settings?.gecko?.id}). Rien n'est publié.`);
  process.exit(1);
}
const xpi = `argos-${version}.xpi`;
rmSync(xpi, { force: true });
execSync(`cd dist && zip -qr ../${xpi} .`, { stdio: "inherit" });
const empreinte = createHash("sha256").update(readFileSync(xpi)).digest("hex");

maj.addons[id].updates = [
  ...versions.filter((u) => u.version !== version),
  {
    version,
    update_link: `https://github.com/${DEPOT}/releases/download/v${version}/${xpi}`,
    update_hash: `sha256:${empreinte}`,
    applications: { gecko: { strict_min_version: tbMin } },
  },
].sort((a, b) => comparer(a.version, b.version));
writeFileSync(FICHIER_MAJ, JSON.stringify(maj, null, 2) + "\n");
// Captures du site (données fictives) : refaites sur cette version. Elles lisent dist/ sans le
// modifier : le .xpi et son empreinte ne changent pas. Sans Chrome : avertissement, on continue.
try {
  execFileSync(process.execPath, ["scripts/captures.mjs"], { stdio: ["ignore", "ignore", "inherit"] });
  console.log("Captures du site refaites (docs/captures/).");
} catch {
  console.warn("Attention : captures du site non refaites (Chrome introuvable ?). Lancer npm run captures à la main.");
}
// Site de présentation : version et lien de téléchargement (docs/, publié avec updates.json).
execFileSync(process.execPath, ["scripts/site.mjs"], { stdio: "inherit" });

console.log(`
${xpi} construit, ${FICHIER_MAJ} mis à jour (sha256 ${empreinte.slice(0, 12)}…).

Pour publier, dans cet ordre (le .xpi doit être en ligne avant que Thunderbird lise updates.json) :
  1. git push                      # le code de la version
  2. GitHub → Releases → Draft a new release : tag v${version} (cible main), titre « Argos ${paquet.version} »,
     description = les notes ci-dessous, joindre ${xpi}${rc ? ", cocher « Set as a pre-release »" : ""}, Publish release
     (pas « Save draft » : un brouillon n'est pas téléchargeable, Thunderbird échouerait)
  3. Seulement une fois la Release publiée (le lien du .xpi doit répondre) :
     git add ${FICHIER_MAJ} docs && git commit -m "Publication ${version}" && git push
     Ne pas reconstruire le .xpi entre-temps : son empreinte est dans ${FICHIER_MAJ}.

----- Notes de version (CHANGELOG.md) -----
${notes}
-------------------------------------------

À relire avant de publier : README.md, les pages du site (scripts/site.mjs → docs/) et
DEVELOPPEMENT.md décrivent-ils bien ces changements ? La page « Vos données » est obligatoire
si une connexion réseau ou une permission a changé.
${notes
  .split("\n")
  .filter((l) => /^- /.test(l))
  .map((l) => `  • ${l.slice(2, 90)}${l.length > 92 ? "…" : ""}`)
  .join("\n")}
`);
