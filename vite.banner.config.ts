import { defineConfig } from "vite";
import { resolve } from "node:path";

// Script du bandeau, injecté dans chaque mail affiché : un seul fichier IIFE.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: false,
    target: "es2022",
    lib: {
      entry: resolve(__dirname, "src/banner.ts"),
      formats: ["iife"],
      name: "ArgosBanner",
      fileName: () => "banner.js",
    },
  },
});
