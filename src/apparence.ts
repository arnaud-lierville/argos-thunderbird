// Apparence des pages d'Argos (onglet, popup, options) : attribut data-theme de <html>.
// public/apparence-init.js l'applique avant l'affichage depuis localStorage ; ici on la
// recale sur le réglage de la base, et on suit les changements faits dans une autre page.

import { envoyer, type Reglages } from "./messages";
import type { Apparence } from "./types";

const CLE = "argos.apparence";

export function appliquerApparence(a: Apparence): void {
  document.documentElement.dataset.theme = a;
  try {
    localStorage.setItem(CLE, a);
  } catch {
    /* stockage indisponible */
  }
}

/** À appeler une fois par page. */
export function installerApparence(): void {
  envoyer<Reglages>({ type: "lireReglages" })
    .then((r) => appliquerApparence(r.apparence))
    .catch((e) => console.debug("Argos : apparence non lue", e));
  // Changement fait dans la page Options : l'événement « storage » arrive dans les autres pages.
  window.addEventListener("storage", (ev) => {
    if (ev.key === CLE && ev.newValue) document.documentElement.dataset.theme = ev.newValue;
  });
}
