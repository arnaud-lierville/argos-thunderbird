// Prépare la publication d'une version d'Argos :
//   - vérifie que les versions du manifest et de package.json concordent ;
//   - construit argos-<version>.xpi ;
//   - ajoute (ou remplace) la version dans updates.json, lu chaque jour par Thunderbird.
// Ne commite, ne pousse et ne publie rien : les commandes à lancer sont affichées à la fin.
//
// Usage : npm run publier

import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const DEPOT = "arnaud-lierville/argos-thunderbird";

const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8"));
const paquet = JSON.parse(readFileSync("package.json", "utf8"));
const version = manifest.version;
const id = manifest.browser_specific_settings.gecko.id;
const tbMin = manifest.browser_specific_settings.gecko.strict_min_version;

// Convention (CLAUDE.md, « Versions ») : RC N = 0.99.N dans le manifest, 1.0.0-rc.N dans package.json.
const rc = /^0\.99\.(\d+)$/.exec(version);
const attendu = rc ? `1.0.0-rc.${rc[1]}` : version;
if (paquet.version !== attendu) {
  console.error(`Versions discordantes : manifest ${version}, package.json ${paquet.version} (attendu ${attendu}).`);
  process.exit(1);
}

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

execSync("npm run build", { stdio: "inherit" });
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

console.log(`
${xpi} construit, ${FICHIER_MAJ} mis à jour (sha256 ${empreinte.slice(0, 12)}…).

Pour publier, dans cet ordre (le .xpi doit être en ligne avant que Thunderbird lise updates.json) :
  1. git push                      # le code de la version
  2. GitHub → Releases → Draft a new release : tag v${version} (cible main), titre « Argos ${version} »,
     joindre ${xpi}, Publish release   (ou : gh release create v${version} ${xpi} --title "Argos ${version}")
  3. git add ${FICHIER_MAJ} && git commit -m "Publication ${version}" && git push
`);
