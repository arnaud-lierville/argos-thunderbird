// Captures d'écran de la page de présentation (docs/captures/<apparence>/<vue>.png), avec les
// données fictives de scripts/captures/donnees.js. Utilise Chrome (ou Chromium) sans fenêtre.
//   npm run build && npm run captures
// Chrome : variable CHROME, sinon l'emplacement habituel sur Mac, Windows ou Linux.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const CHROMES = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const chrome = CHROMES.find((c) => existsSync(c));
if (!chrome) throw new Error("Chrome introuvable : indiquer son chemin dans la variable CHROME.");
if (!existsSync("dist/dossiers.html")) throw new Error("Lancer d'abord npm run build.");

const APPARENCES = ["native", "dsfr", "moderne", "croquis"];
const VUES = { aujourdhui: "", "a-classer": "a-classer", dossier: "hugo", domaine: "g1", deplacements: "deplacements" };

const dossier = mkdtempSync(join(tmpdir(), "argos-captures-"));
cpSync("dist", dossier, { recursive: true });
cpSync("scripts/captures/donnees.js", join(dossier, "donnees.js"));
const page = join(dossier, "dossiers.html");
writeFileSync(page, readFileSync(page, "utf8").replace(/<script src="\.?\/apparence-init\.js"><\/script>/, '<script src="donnees.js"></script>$&'));

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".json": "application/json" };
const serveur = createServer((req, res) => {
  const chemin = join(dossier, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!existsSync(chemin)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(chemin)] ?? "application/octet-stream" }).end(readFileSync(chemin));
});
await new Promise((ok) => serveur.listen(0, "127.0.0.1", ok));
const port = serveur.address().port;
const profil = join(dossier, "profil");
try {
  for (const theme of APPARENCES) {
    mkdirSync(`docs/captures/${theme}`, { recursive: true });
    for (const [nom, vue] of Object.entries(VUES)) {
      const sortie = `docs/captures/${theme}/${nom}.png`;
      // Asynchrone : le serveur ci-dessus tourne dans ce même processus et doit pouvoir répondre.
      await promisify(execFile)(chrome, [
        "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-prefers-reduced-motion", "--force-device-scale-factor=1",
        `--user-data-dir=${profil}`, "--window-size=1200,760", "--virtual-time-budget=8000",
        `--screenshot=${join(process.cwd(), sortie)}`, `http://127.0.0.1:${port}/dossiers.html?theme=${theme}&vue=${vue}`,
      ], { timeout: 60000 });
      console.log(sortie);
      // Garde-fou : une requête inconnue des données fictives fait afficher l'erreur de la page
      // (captures publiées cassées en 1.2.0-rc.1). On relit la page rendue et on s'arrête.
      if (theme === "native") {
        const { stdout } = await promisify(execFile)(chrome, [
          "--headless=new", "--disable-gpu", `--user-data-dir=${profil}`, "--window-size=1200,760", "--virtual-time-budget=8000",
          "--dump-dom", `http://127.0.0.1:${port}/dossiers.html?theme=${theme}&vue=${vue}`,
        ], { timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
        if (stdout.includes("voir la console") || stdout.includes("data-erreur")) {
          throw new Error(`Capture « ${nom} » : la page affiche une erreur. Compléter scripts/captures/donnees.js (nouvelle requête ou nouveau champ ?).`);
        }
      }
    }
  }
} finally {
  serveur.close();
  rmSync(dossier, { recursive: true, force: true });
}
