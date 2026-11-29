// Bandeau injecté en haut de chaque mail affiché.
// Construit à part en IIFE (vite.banner.config.ts) : pas d'import de module à l'exécution
// (les imports ci-dessous sont intégrés au fichier par le build).
// Styles en ligne : le bandeau vit dans le document du mail, sans notre feuille de style.

import type { Avis, InfoRattachement, Requete } from "./messages";
import { ETATS_RATTACHEMENT, type Contact, type EtatRattachement } from "./types";

const ID = "argos-bandeau";

const BOUTON =
  "padding:3px 10px;border:1px solid #D0D4D9;border-radius:6px;background:#fff;color:#1F2328;cursor:pointer;font:inherit";

function envoyer<T = unknown>(req: Requete): Promise<T> {
  return messenger.runtime.sendMessage(req);
}

async function afficher(): Promise<void> {
  const info: InfoRattachement = await envoyer({ type: "rattachementDuMailAffiche" });

  const bandeau = document.createElement("div");
  bandeau.id = ID;
  bandeau.setAttribute("role", "region");
  bandeau.setAttribute("aria-label", "Argos");
  bandeau.style.cssText = [
    "display:flex",
    "align-items:center",
    "gap:8px 14px",
    "flex-wrap:wrap",
    "padding:8px 14px",
    "margin:0 0 12px",
    "font:13px/1.4 system-ui,-apple-system,sans-serif",
    "border-radius:6px",
    "background:#F4F5F7",
    "color:#1F2328",
  ].join(";");

  if (info.rattachements.length === 0) {
    bandeau.append(texte("Argos · Aucun dossier", "color:#57606A"));
    // TODO V2 : afficher ici le dossier suggéré par les règles.
  } else {
    for (const r of info.rattachements) bandeau.append(rattachement(r));
  }

  // L'expéditeur, tel que renseigné dans l'annuaire Argos.
  if (info.expediteur) bandeau.append(expediteur(info.expediteur));
  // Sinon, si l'adresse est celle d'un établissement de l'académie (ce.UAI@…) : l'établissement.
  else if (info.etablissementExpediteur) {
    const e = info.etablissementExpediteur;
    const bloc = document.createElement("span");
    bloc.style.cssText = "display:inline-flex;align-items:center;gap:6px;color:#57606A";
    const lien = bouton(`${e.nom} (${e.commune})`, "Ouvrir la fiche de l'établissement", () =>
      envoyer({ type: "ouvrirEtablissement", uai: e.uai }),
    );
    lien.style.cssText = "padding:0;border:0;background:none;color:#0B5CC2;font:inherit;font-weight:600;cursor:pointer;text-decoration:underline";
    bloc.append(texte("De :"), lien);
    bandeau.append(bloc);
  }

  const actions = document.createElement("span");
  actions.style.cssText = "display:flex;gap:6px;margin-left:auto";
  actions.append(
    bouton(info.rattachements.length ? "+ Autre dossier" : "+ Rattacher", "Rattacher cette conversation à un dossier", ouvrirPopup),
    bouton("Mes dossiers", "Ouvrir l'onglet Mes dossiers", () => envoyer({ type: "ouvrirMesDossiers" })),
  );
  bandeau.append(actions);

  // Remplace l'ancien bandeau d'un coup (pas de clignotement au rafraîchissement).
  const ancien = document.getElementById(ID);
  if (ancien) ancien.replaceWith(bandeau);
  else document.body.prepend(bandeau);
}

/** Un rattachement : pastille, « Domaine › Dossier » (lien vers la fiche), état modifiable. */
function rattachement(r: InfoRattachement["rattachements"][number]): HTMLElement {
  const bloc = document.createElement("span");
  bloc.style.cssText = "display:inline-flex;align-items:center;gap:6px";

  const pastille = document.createElement("span");
  pastille.style.cssText = `width:10px;height:10px;border-radius:3px;background:${r.domaine?.couleur ?? "#888"}`;

  // Le dossier Général n'est jamais nommé : il s'affiche comme le domaine lui-même.
  const general = r.domaine?.dossierGeneralId === r.dossierId;
  const nom = general ? (r.domaine?.nom ?? "") : [r.domaine?.nom, r.dossier?.nom].filter(Boolean).join(" › ");
  let titre: HTMLElement;
  // Le dossier peut manquer seulement si les données sont incohérentes : on affiche alors le nom sans lien.
  if (r.dossier) {
    const dossierId = r.dossier.id;
    titre = bouton(nom, general ? "Ouvrir la page du domaine" : "Ouvrir la fiche du dossier", () => envoyer({ type: "ouvrirFiche", dossierId }));
    titre.style.cssText =
      "padding:0;border:0;background:none;color:#0B5CC2;font:inherit;font-weight:600;cursor:pointer;text-decoration:underline";
  } else {
    titre = texte(nom, "font-weight:600");
  }

  // Liste native : accessible au clavier et compacte.
  const etat = document.createElement("select");
  etat.setAttribute("aria-label", `État pour ${nom}`);
  etat.style.cssText =
    "padding:2px 6px;border:1px solid #F0C48A;border-radius:10px;background:#FFF1E0;color:#8A4B00;font:inherit;font-weight:600;cursor:pointer";
  for (const e of ETATS_RATTACHEMENT) etat.append(new Option(e.label, e.id, false, e.id === r.etat));
  etat.addEventListener("change", async () => {
    etat.disabled = true;
    try {
      await envoyer({ type: "changerEtat", rattachementId: r.id, etat: etat.value as EtatRattachement });
    } catch (e) {
      console.error("Argos : changement d'état", e);
      etat.value = r.etat;
    }
    await afficher();
  });

  bloc.append(pastille, titre, etat);

  // Pas de confirm()/alert() ici : Thunderbird bloque les boîtes de dialogue dans le
  // document du mail. La confirmation se fait dans le bandeau lui-même.
  const retirer = bouton("×", `Retirer de ${nom}`, () => {
    const question = texte(`Retirer de ${nom} ? (les mails ne sont pas modifiés)`, "color:#B42318");
    const oui = bouton("Oui, retirer", `Retirer de ${nom}`, async () => {
      await envoyer({ type: "detacher", rattachementId: r.id });
      await afficher();
    });
    const non = bouton("Annuler", "Garder ce rattachement", () => confirmation.replaceWith(retirer));
    const confirmation = document.createElement("span");
    confirmation.style.cssText = "display:inline-flex;align-items:center;gap:6px";
    confirmation.append(question, oui, non);
    retirer.replaceWith(confirmation);
    oui.focus();
  });
  retirer.setAttribute("aria-label", `Retirer de ${nom}`);
  retirer.style.cssText = "padding:0 4px;border:0;background:none;color:#57606A;font:inherit;font-size:16px;line-height:1;cursor:pointer";
  bloc.append(retirer);
  return bloc;
}

/** « De : Marie Dupont — Principale, Collège Pasteur » ; un clic ouvre sa fiche dans l'annuaire. */
function expediteur(c: Contact): HTMLElement {
  const nom = [c.prenom, c.nom].filter(Boolean).join(" ") || c.nomAffiche || c.email;
  const roles = c.roles.map((r) => [r.fonction, r.lieu].filter(Boolean).join(", ")).join(" · ");
  const bloc = document.createElement("span");
  bloc.style.cssText = "display:inline-flex;align-items:center;gap:6px;color:#57606A";
  const lien = bouton(nom, "Ouvrir la fiche dans l'annuaire Argos", () => envoyer({ type: "ouvrirContact", email: c.email }));
  lien.style.cssText = "padding:0;border:0;background:none;color:#0B5CC2;font:inherit;font-weight:600;cursor:pointer;text-decoration:underline";
  bloc.append(texte("De :"), lien);
  if (roles) bloc.append(texte(`— ${roles}`));
  return bloc;
}

async function ouvrirPopup(): Promise<void> {
  const ok = await envoyer<boolean | undefined>({ type: "ouvrirPopupRattachement" });
  if (ok === false) {
    // Thunderbird n'a pas ouvert la popup : on indique le chemin manuel, dans le bandeau.
    const bandeau = document.getElementById(ID);
    if (bandeau && !bandeau.querySelector("[data-aide]")) {
      const aide = texte("Utilisez le bouton « Rattacher à un dossier » au-dessus du mail, ou Ctrl+Maj+D.", "flex-basis:100%;color:#57606A");
      aide.dataset.aide = "";
      bandeau.append(aide);
    }
  }
}

function bouton(contenu: string, aide: string, action: () => unknown): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = contenu;
  b.title = aide;
  b.style.cssText = BOUTON;
  b.addEventListener("click", () => {
    Promise.resolve(action()).catch((e) => console.error("Argos : bandeau", e));
  });
  return b;
}

function texte(contenu: string, style = ""): HTMLSpanElement {
  const s = document.createElement("span");
  s.textContent = contenu;
  if (style) s.style.cssText = style;
  return s;
}

// La popup prévient le bandeau après un rattachement (tabs.sendMessage).
messenger.runtime.onMessage.addListener((m: Avis) => {
  if (m?.type === "avis:rafraichirBandeau") void afficher().catch((e) => console.error("Argos : bandeau", e));
  return undefined;
});

// Le script peut être injecté deux fois dans le même document : un seul bandeau.
if (!document.getElementById(ID)) afficher().catch((e) => console.error("Argos : bandeau", e));
