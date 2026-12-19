// Aperçu local de l'onglet d'Argos, hors de Thunderbird, avec les données fictives des captures
// (scripts/captures/donnees.js) : pour voir la mise en page, les apparences et la navigation.
// Rien n'est enregistré : chaque requête reçoit une réponse préparée d'avance (une modification
// est ignorée, la console de la page le signale). Bandeau, popup et suivi des mails : dans Thunderbird.
//
//   npm run apercu                         construit dist/ puis ouvre http://127.0.0.1:4173/
//   npm run apercu -- --sans-build         sert dist/ tel quel (avec npm run watch dans un autre terminal)
//   npm run apercu -- --vue=options --theme=croquis --port=5000 --sans-navigateur
//
// Vues : options, a-classer, agenda, deplacements, statistiques, un id de dossier (hugo) ou de domaine (g1).
// Le serveur relit les fichiers à chaque requête : après un build, recharger la page suffit.

import { execSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [cle, valeur] = a.replace(/^--/, "").split("=");
    return [cle, valeur ?? true];
  }),
);
const port = Number(args.port) || 4173;

if (!args["sans-build"]) {
  console.log("Construction de dist/ (version de développement)…");
  execSync("npm run build", { stdio: ["ignore", "ignore", "inherit"] });
}
if (!existsSync("dist/dossiers.html")) {
  console.error("dist/dossiers.html introuvable : lancer d'abord npm run build.");
  process.exit(1);
}

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".png": "image/png", ".json": "application/json", ".md": "text/plain; charset=utf-8",
};
const racine = normalize("dist");

const serveur = createServer((req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let corps;
  let fichier;
  try {
    if (chemin === "/" || chemin === "/dossiers.html") {
      // La page de l'onglet, avec les données fictives chargées avant tout le reste.
      fichier = "dossiers.html";
      corps = readFileSync(join(racine, fichier), "utf8").replace(
        /<script src="\.?\/apparence-init\.js"><\/script>/,
        '<script src="/donnees-fictives.js"></script>$&',
      );
    } else if (chemin === "/donnees-fictives.js") {
      fichier = "donnees.js";
      corps = readFileSync("scripts/captures/donnees.js");
    } else {
      fichier = normalize(join(racine, chemin));
      if (!fichier.startsWith(racine)) throw new Error("hors de dist/");
      corps = readFileSync(fichier);
    }
  } catch {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "content-type": TYPES[extname(fichier)] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(corps);
});

serveur.on("error", (e) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${port} déjà pris : npm run apercu -- --port=…` : e.message);
  process.exit(1);
});

// Écoute sur 127.0.0.1 seulement : la page n'est pas visible depuis le réseau.
serveur.listen(port, "127.0.0.1", () => {
  const params = new URLSearchParams();
  if (typeof args.vue === "string") params.set("vue", args.vue);
  if (typeof args.theme === "string") params.set("theme", args.theme);
  const url = `http://127.0.0.1:${port}/${params.size ? `?${params}` : ""}`;
  console.log(`Aperçu d'Argos (données fictives) : ${url}`);
  console.log("Apparence : ?theme=native|dsfr|moderne|croquis ; vue de départ : ?vue=options… ; Ctrl+C pour arrêter.");
  if (!args["sans-navigateur"]) {
    const [cmd, ...opts] = process.platform === "darwin" ? ["open"] : process.platform === "win32" ? ["cmd", "/c", "start", ""] : ["xdg-open"];
    spawn(cmd, [...opts, url], { stdio: "ignore", detached: true }).unref();
  }
});
