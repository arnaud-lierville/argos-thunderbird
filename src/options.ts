// Page Options : délai de relance, sauvegarde (export / import JSON).

import { envoyer, type Reglages } from "./messages";
import { exporter, importerFichier } from "./sauvegarde";
import { alerte, confirmer, installerInfobulles } from "./ui";
import { appliquerApparence, installerApparence } from "./apparence";
import { APPARENCES, type Apparence } from "./types";

installerInfobulles();
installerApparence();

const delai = document.getElementById("delai") as HTMLInputElement;
const statut = document.getElementById("statut-delai") as HTMLElement;
const seuil = document.getElementById("seuil") as HTMLInputElement;
const statutSeuil = document.getElementById("statut-seuil") as HTMLElement;
const statutRecalcul = document.getElementById("statut-recalcul") as HTMLElement;
const fichier = document.getElementById("fichier-import") as HTMLInputElement;

const boiteApparences = document.getElementById("apparences") as HTMLFieldSetElement;
const statutApparence = document.getElementById("statut-apparence") as HTMLElement;

function afficherApparences(actuelle: Apparence): void {
  boiteApparences.replaceChildren(
    ...APPARENCES.map((a) => {
      const label = document.createElement("label");
      label.className = "apparence";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "apparence";
      radio.value = a.id;
      radio.checked = a.id === actuelle;
      radio.addEventListener("change", async () => {
        appliquerApparence(a.id);
        try {
          await envoyer({ type: "modifierReglages", reglages: { apparence: a.id } });
          statutApparence.textContent = "Enregistré";
        } catch (e) {
          statutApparence.textContent = "Erreur d'enregistrement : voir la console";
          console.error(e);
        }
      });
      const titre = document.createElement("span");
      titre.append(radio, document.createTextNode(a.label));
      const aide = document.createElement("small");
      aide.textContent = a.aide;
      label.append(titre, aide);
      return label;
    }),
  );
}

async function charger(): Promise<void> {
  const r = await envoyer<Reglages>({ type: "lireReglages" });
  afficherApparences(r.apparence);
  delai.value = String(r.delaiRelanceJours);
  seuil.value = String(r.seuilDiffusion);
}

/** Réglage numérique enregistré après une courte pause dans la saisie. */
function reglageNumerique(
  champ: HTMLInputElement,
  zoneStatut: HTMLElement,
  min: number,
  max: number,
  unite: string,
  versReglages: (n: number) => Partial<Reglages>,
): void {
  let minuteur: number | undefined;
  champ.addEventListener("input", () => {
    clearTimeout(minuteur);
    const n = Number(champ.value);
    if (!Number.isInteger(n) || n < min || n > max) {
      zoneStatut.textContent = `Entre ${min} et ${max} ${unite}`;
      return;
    }
    zoneStatut.textContent = "…";
    minuteur = window.setTimeout(async () => {
      try {
        await envoyer({ type: "modifierReglages", reglages: versReglages(n) });
        zoneStatut.textContent = "Enregistré";
      } catch (e) {
        zoneStatut.textContent = "Erreur d'enregistrement : voir la console";
        console.error(e);
      }
    }, 500);
  });
}

reglageNumerique(delai, statut, 1, 90, "jours", (n) => ({ delaiRelanceJours: n }));
reglageNumerique(seuil, statutSeuil, 2, 500, "destinataires", (n) => ({ seuilDiffusion: n }));

document.getElementById("recalculer")?.addEventListener("click", async () => {
  const ok = await confirmer(
    "Recalculer les protagonistes de toutes les conversations avec le seuil actuel ?\n\n" +
      "Les fiches de l'annuaire (noms, rôles, téléphones) sont conservées ; seuls les comptages sont refaits, à la prochaine consultation.",
    { titre: "Recalculer les protagonistes", ok: "Recalculer" },
  );
  if (!ok) return;
  statutRecalcul.textContent = "…";
  try {
    await envoyer({ type: "recalculerProtagonistes" });
    statutRecalcul.textContent = "Fait : les comptages seront refaits à la prochaine consultation";
  } catch (e) {
    statutRecalcul.textContent = "Erreur : voir la console";
    console.error(e);
  }
});

document.getElementById("exporter")?.addEventListener("click", () => {
  exporter().catch((e) => {
    void alerte("Voir la console pour le détail.", "Export impossible");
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
