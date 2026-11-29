// Page Options : délai de relance, sauvegarde (export / import JSON).

import { envoyer, type Reglages } from "./messages";
import { exporter, importerFichier } from "./sauvegarde";

const delai = document.getElementById("delai") as HTMLInputElement;
const statut = document.getElementById("statut-delai") as HTMLElement;
const fichier = document.getElementById("fichier-import") as HTMLInputElement;

let minuteur: number | undefined;

async function charger(): Promise<void> {
  const r = await envoyer<Reglages>({ type: "lireReglages" });
  delai.value = String(r.delaiRelanceJours);
}

delai.addEventListener("input", () => {
  clearTimeout(minuteur);
  const n = Number(delai.value);
  if (!Number.isInteger(n) || n < 1 || n > 90) {
    statut.textContent = "Entre 1 et 90 jours";
    return;
  }
  statut.textContent = "…";
  minuteur = window.setTimeout(async () => {
    try {
      await envoyer({ type: "modifierReglages", reglages: { delaiRelanceJours: n } });
      statut.textContent = "Enregistré";
    } catch (e) {
      statut.textContent = "Erreur d'enregistrement : voir la console";
      console.error(e);
    }
  }, 500);
});

document.getElementById("exporter")?.addEventListener("click", () => {
  exporter().catch((e) => {
    alert("Export impossible : voir la console.");
    console.error(e);
  });
});
document.getElementById("importer")?.addEventListener("click", () => {
  fichier.value = "";
  fichier.click();
});
fichier.addEventListener("change", async () => {
  const f = fichier.files?.[0];
  if (f && (await importerFichier(f))) await charger();
});

charger().catch((e) => {
  statut.textContent = "Erreur : voir la console";
  console.error(e);
});
