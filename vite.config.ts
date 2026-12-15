import { defineConfig } from "vite";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { ICONES_MESSAGERIES, TEINTES_BARRE, cheminIconeBarre, svgMessagerie } from "./src/messageries";

/**
 * Version de développement (npm run build, npm run watch) : un **autre module** pour Thunderbird
 * (identifiant `argos-dev@arnaud.local`, sans adresse de mise à jour, icône rouge), avec son propre
 * stockage. Charger ou retirer cette version ne touche jamais la version installée ni sa base
 * (retirer un module temporaire qui porte l'identifiant d'Argos le désinstalle et efface sa base :
 * vécu le 03/12 et le 06/12/2026). Seuls `npm run xpi` et `npm run publier` (ARGOS_PUBLICATION=1)
 * gardent le manifest tel qu'il est dans public/.
 */
export const ID_DEVELOPPEMENT = "argos-dev@arnaud.local";
const publication = process.env.ARGOS_PUBLICATION === "1";

// Build principal : script d'arrière-plan + pages (popup, onglet « Mes dossiers »).
// Le script du bandeau est construit à part (vite.banner.config.ts) car un script
// injecté dans le mail affiché ne peut pas être un module ES.
export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "manifest-developpement",
      writeBundle(options) {
        if (publication) return;
        const fichier = resolve(options.dir ?? "dist", "manifest.json");
        const m = JSON.parse(readFileSync(resolve(__dirname, "public/manifest.json"), "utf8"));
        m.name = "Argos (développement)";
        m.browser_specific_settings.gecko.id = ID_DEVELOPPEMENT;
        delete m.browser_specific_settings.gecko.update_url;
        m.icons = { "32": "icons/argos-dev.svg", "64": "icons/argos-dev.svg" };
        if (m.message_display_action) m.message_display_action.default_icon = "icons/argos-dev.svg";
        writeFileSync(fichier, JSON.stringify(m, null, 2));
      },
    },
    {
      // Licence d'Argos et licences des composants inclus : jointes à l'extension (la licence des
      // polices, OFL, exige que son texte accompagne les fichiers).
      name: "licences",
      generateBundle() {
        for (const [source, nom] of [["LICENSE", "LICENSE.txt"], ["LICENCES-TIERS.md", "LICENCES-TIERS.md"]]) {
          this.emitFile({ type: "asset", fileName: nom, source: readFileSync(resolve(__dirname, source), "utf8") });
        }
      },
    },
    {
      // Icônes des messageries web pour la barre des espaces : Thunderbird n'y accepte que des
      // fichiers de l'extension (pas d'image fabriquée à la volée), une teinte par thème.
      name: "icones-messageries",
      generateBundle() {
        for (const cle of Object.keys(ICONES_MESSAGERIES)) {
          for (const [teinte, couleur] of Object.entries(TEINTES_BARRE)) {
            this.emitFile({ type: "asset", fileName: cheminIconeBarre(cle, teinte as keyof typeof TEINTES_BARRE), source: svgMessagerie(cle, couleur) });
          }
        }
      },
    },
    {
      // KaTeX déclare chaque police en woff2, woff et ttf : Thunderbird lit le woff2, on ne garde que lui
      // (≈ 300 Ko au lieu de 1,1 Mo dans l'extension).
      name: "katex-woff2-seulement",
      enforce: "pre",
      transform(code, id) {
        if (!/katex[\\/]dist[\\/]katex(\.min)?\.css/.test(id)) return null;
        return code.replace(/,\s*url\([^)]*\.(woff|ttf)\)\s*format\(["']?(woff|truetype)["']?\)/g, "");
      },
    },
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    modulePreload: false,
    rollupOptions: {
      input: {
        background: resolve(__dirname, "src/background.ts"),
        popup: resolve(__dirname, "popup.html"),
        dossiers: resolve(__dirname, "dossiers.html"),
        options: resolve(__dirname, "options.html"),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "background" ? "background.js" : "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});
