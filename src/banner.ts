// Bandeau injecté en haut de chaque mail affiché.
// Construit à part en IIFE (vite.banner.config.ts) : pas d'import de module à l'exécution.

import type { InfoRattachement } from "./messages";
import { ETATS_RATTACHEMENT } from "./types";

const ID = "argos-bandeau";

function libelleEtat(etat: string): string {
  return ETATS_RATTACHEMENT.find((e) => e.id === etat)?.label ?? etat;
}

async function afficher(): Promise<void> {
  if (document.getElementById(ID)) return;
  const info: InfoRattachement = await messenger.runtime.sendMessage({
    type: "rattachementDuMailAffiche",
  });

  const bandeau = document.createElement("div");
  bandeau.id = ID;
  bandeau.style.cssText = [
    "display:flex",
    "align-items:center",
    "gap:8px",
    "flex-wrap:wrap",
    "padding:8px 14px",
    "margin:0 0 12px",
    "font:13px/1.4 system-ui,-apple-system,sans-serif",
    "border-radius:6px",
    "background:#F4F5F7",
    "color:#1F2328",
  ].join(";");

  if (info.rattachements.length === 0) {
    bandeau.append(texte("Argos · Aucun dossier"));
    // TODO V2 : afficher ici le dossier suggéré par les règles.
  } else {
    for (const r of info.rattachements) {
      const pastille = document.createElement("span");
      pastille.style.cssText = `width:10px;height:10px;border-radius:3px;background:${r.domaine?.couleur ?? "#888"}`;
      const nom = [r.domaine?.nom, r.dossier?.nom].filter(Boolean).join(" › ");
      const lien = texte(nom, "font-weight:600");
      const etat = texte(libelleEtat(r.etat), "padding:2px 8px;border-radius:10px;background:#FFF1E0;color:#8A4B00;font-weight:600");
      bandeau.append(pastille, lien, etat);
    }
  }

  const ouvrir = document.createElement("button");
  ouvrir.textContent = "Mes dossiers";
  ouvrir.style.cssText = "margin-left:auto;padding:4px 10px;border:1px solid #D0D4D9;border-radius:6px;background:#fff;cursor:pointer;font:inherit";
  ouvrir.addEventListener("click", () => messenger.runtime.sendMessage({ type: "ouvrirMesDossiers" }));
  bandeau.append(ouvrir);

  document.body.prepend(bandeau);
}

function texte(contenu: string, style = ""): HTMLSpanElement {
  const s = document.createElement("span");
  s.textContent = contenu;
  if (style) s.style.cssText = style;
  return s;
}

afficher().catch((e) => console.error("Argos : bandeau", e));
