import { defineConfig } from "vite";
import { resolve } from "node:path";

// Build principal : script d'arrière-plan + pages (popup, onglet « Mes dossiers »).
// Le script du bandeau est construit à part (vite.banner.config.ts) car un script
// injecté dans le mail affiché ne peut pas être un module ES.
export default defineConfig({
  base: "./",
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
