// Mode développement et base illisible, côté onglet (voir src/mode-base.ts) : bandeau rouge de la
// version de développement, message quand la base ne s'ouvre pas. Appelé avant le premier chargement.

import { envoyer, type EtatModeBase } from "./messages";
import { alerte, confirmer } from "./ui";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

/** Bandeau permanent de la version de développement, sous la barre de l'onglet. */
function bandeauDev(): void {
  const b = el("div", "bandeau-dev");
  b.setAttribute("role", "status");
  b.append(
    el("strong", "", "Version de développement"),
    document.createTextNode(
      " : un module à part, avec sa propre base. La version installée et ses données ne sont pas touchées. Pour partir de vos données : exporter une sauvegarde depuis la version installée, puis Options → Sauvegarde → Importer ici. Pensez à désactiver la version installée pendant les essais (sinon tout est en double).",
    ),
  );
  document.querySelector("header.barre")?.after(b);
}

/** Base illisible (structure modifiée par une version plus récente) : rien d'autre ne marche. */
async function baseIllisible(etat: EtatModeBase): Promise<never> {
  const message =
    etat.illisible === "structure"
      ? "La base d'Argos a été modifiée par une version plus récente : cette version ne peut pas l'ouvrir.\n\nSolutions : installer la version plus récente ; ou effacer cette base, puis importer une sauvegarde (Options → Sauvegarde → Importer)."
      : `La base d'Argos ne s'ouvre pas : ${etat.illisible}.`;
  for (;;) {
    const effacer = await confirmer(message, { titre: "Base illisible", ok: "Effacer la base…", annuler: "Plus tard", danger: true });
    if (!effacer) {
      // Rien ne peut fonctionner : l'onglet reste sur ce message.
      document.querySelector(".cadre")?.replaceChildren(el("p", "conv-erreur base-illisible", message.split("\n\n")[0]));
      return new Promise<never>(() => {});
    }
    if (
      await confirmer("Toutes les données d'Argos de ce profil seront effacées (dossiers, notes, tâches, copies automatiques). Les mails ne sont pas touchés. Vous pourrez ensuite importer une sauvegarde.", {
        titre: "Effacer la base ?",
        ok: "Effacer",
        annuler: "Annuler",
        danger: true,
      })
    ) {
      await envoyer({ type: "effacerBaseIllisible" });
      await alerte("Base effacée : Argos redémarre. Importez ensuite votre sauvegarde dans Options → Sauvegarde.");
    }
  }
}

/** À appeler avant le premier chargement des données de l'onglet. */
export async function verifierModeBase(): Promise<void> {
  const etat = await envoyer<EtatModeBase | null>({ type: "etatModeBase" }).catch(() => null);
  if (!etat) return;
  if (etat.dev) bandeauDev();
  if (etat.illisible) await baseIllisible(etat);
}
