import { defineConfig } from "vite";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

// Build principal : script d'arrière-plan + pages (popup, onglet « Mes dossiers »).
// Le script du bandeau est construit à part (vite.banner.config.ts) car un script
// injecté dans le mail affiché ne peut pas être un module ES.
export default defineConfig({
  base: "./",
  plugins: [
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
