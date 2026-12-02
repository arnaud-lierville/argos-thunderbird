// Entrée « Options » du gestionnaire des modules de Thunderbird : les options sont une vue de
// l'onglet « Mes dossiers ». Cette page y renvoie, puis se ferme (sinon, un bouton pour y aller).

import { envoyer } from "./messages";
import { installerApparence } from "./apparence";

installerApparence();

const texte = document.getElementById("renvoi-texte") as HTMLElement;
const bouton = document.getElementById("renvoi-ouvrir") as HTMLButtonElement;
bouton.addEventListener("click", () => void envoyer({ type: "ouvrirOptions" }));

async function renvoyer(): Promise<void> {
  await envoyer({ type: "ouvrirOptions" });
  const onglet = await messenger.tabs.getCurrent();
  if (onglet?.id !== undefined) await messenger.tabs.remove(onglet.id);
}

renvoyer().catch((e) => {
  texte.textContent = "Les options d'Argos sont dans l'onglet « Mes dossiers ».";
  bouton.hidden = false;
  console.error(e);
});
