// Bandeau injecté en haut de chaque mail affiché.
// Construit à part en IIFE (vite.banner.config.ts) : pas d'import de module à l'exécution
// (les imports ci-dessous sont intégrés au fichier par le build).
// Styles en ligne : le bandeau vit dans le document du mail, sans notre feuille de style.

import type { Avis, BilanDetachement, Detachement, InfoRattachement, Reglages, Requete, ResultatAnnulation, SuggestionAffichee } from "./messages";
import { ETATS_RATTACHEMENT, type Apparence, type Contact, type Domaine, type EtatRattachement } from "./types";
import { iconeDomaine } from "./icones-domaines";

const ID = "argos-bandeau";

/** Couleurs du bandeau selon l'apparence choisie (le document du mail reste clair). */
interface Palette {
  police: string;
  fond: string;
  texte: string;
  gris: string;
  accent: string;
  bord: string;
  rayon: string;
  pilule: string;
}
const PALETTES: Partial<Record<Apparence, Palette>> & { native: Palette } = {
  native: { police: "system-ui,-apple-system,'Segoe UI',sans-serif", fond: "#F0F0F4", texte: "#15141A", gris: "#5B5B66", accent: "#0061E0", bord: "#8F8F9D", rayon: "4px", pilule: "4px" },
  dsfr: { police: "'Source Sans 3','Source Sans Pro',system-ui,sans-serif", fond: "#F6F6F6", texte: "#161616", gris: "#666666", accent: "#000091", bord: "#000091", rayon: "0", pilule: "16px" },
  moderne: { police: "Inter,system-ui,sans-serif", fond: "#F5F5F4", texte: "#1C1917", gris: "#57534E", accent: "#0F766E", bord: "#D6D3D1", rayon: "8px", pilule: "20px" },
};
/** [texte, fond, bord] de chaque état. */
const COULEURS_ETAT: Record<EtatRattachement, [string, string, string]> = {
  a_traiter: ["#B2001F", "#FDECEE", "#F2B8C0"],
  en_attente: ["#8A4B00", "#FFF1E0", "#F0C48A"],
  pour_info: ["#0250BB", "#DEEAFC", "#A9C8F5"],
  fait: ["#1A7F37", "#E3F4E8", "#A7DDB6"],
};
let P: Palette = PALETTES.native;

const bouton_style = () =>
  `padding:3px 10px;border:1px solid ${P.bord};border-radius:${P.rayon};background:#fff;color:${P.texte};cursor:pointer;font:inherit`;
const lien_style = () =>
  `padding:0;border:0;background:none;color:${P.accent};font:inherit;font-weight:600;cursor:pointer;text-decoration:underline`;

function envoyer<T = unknown>(req: Requete): Promise<T> {
  return messenger.runtime.sendMessage(req);
}

async function afficher(): Promise<void> {
  const [info, reglages] = await Promise.all([
    envoyer<InfoRattachement>({ type: "rattachementDuMailAffiche" }),
    envoyer<Reglages>({ type: "lireReglages" }).catch(() => undefined),
  ]);
  P = PALETTES[reglages?.apparence ?? "native"] ?? PALETTES.native;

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
    `font:13px/1.4 ${P.police}`,
    `border-radius:${P.rayon}`,
    `background:${P.fond}`,
    `color:${P.texte}`,
  ].join(";");

  if (info.rattachements.length === 0) {
    const suggestions = (info.suggestions ?? []).slice(0, 2);
    if (suggestions.length) {
      const bloc = document.createElement("span");
      bloc.style.cssText = "display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap";
      bloc.append(texte("Argos · Classer dans", `color:${P.gris}`), ...suggestions.map(suggestion));
      bandeau.append(bloc);
    } else {
      bandeau.append(texte("Argos · Aucun dossier", `color:${P.gris}`));
    }
  } else {
    for (const r of info.rattachements) bandeau.append(rattachement(r));
  }

  // L'expéditeur, tel que renseigné dans l'annuaire Argos.
  if (info.expediteur) bandeau.append(expediteur(info.expediteur));
  // Sinon, si l'adresse est celle d'un établissement de l'académie (ce.UAI@…) : l'établissement.
  else if (info.etablissementExpediteur) {
    const e = info.etablissementExpediteur;
    const bloc = document.createElement("span");
    bloc.style.cssText = `display:inline-flex;align-items:center;gap:6px;color:${P.gris}`;
    const lien = bouton(`${e.nom} (${e.commune})`, "Ouvrir la fiche de l'établissement", () =>
      envoyer({ type: "ouvrirEtablissement", uai: e.uai }),
    );
    lien.style.cssText = lien_style();
    bloc.append(texte("De :"), lien);
    bandeau.append(bloc);
  }

  const actions = document.createElement("span");
  actions.style.cssText = "display:flex;gap:6px;margin-left:auto";
  const detachable = info.detachable;
  if (detachable) {
    actions.append(
      bouton("Détacher ce mail…", "Ce mail parle d'autre chose : le retirer de cette conversation", () =>
        proposerDetachement(bandeau, actions, detachable.headerMessageId),
      ),
    );
  }
  // Une tâche dans un dossier de ce mail (avec un lien vers lui).
  const mail = info.mail;
  if (mail && info.rattachements.some((r) => r.dossier)) {
    actions.append(bouton("Tâche…", "Créer une tâche dans un dossier de ce mail", () => proposerTache(bandeau, actions, info, mail)));
  }
  actions.append(
    bouton(
      info.rattachements.length ? "+ Autre dossier" : info.suggestions?.length ? "Autre…" : "+ Rattacher",
      "Rattacher cette conversation à un dossier",
      () => ouvrirPopup(),
    ),
    bouton("Mes dossiers", "Ouvrir l'onglet Mes dossiers", () => envoyer({ type: "ouvrirMesDossiers" })),
  );
  bandeau.append(actions);

  // Remplace l'ancien bandeau d'un coup (pas de clignotement au rafraîchissement).
  const ancien = document.getElementById(ID);
  if (ancien) ancien.replaceWith(bandeau);
  else document.body.prepend(bandeau);
}

/**
 * « Détacher ce mail… » : confirmation dans le bandeau (confirm() n'y marche pas), avec la liste des
 * réponses qui partent avec lui. Ensuite : classer ailleurs (popup) ou laisser dans « À classer ».
 */
async function proposerDetachement(bandeau: HTMLElement, actions: HTMLElement, headerMessageId: string): Promise<void> {
  const d = await envoyer<Detachement | null>({ type: "preparerDetachement", headerMessageId });
  if (!d) return;
  const bloc = document.createElement("div");
  bloc.style.cssText = `flex-basis:100%;display:flex;flex-direction:column;gap:6px;padding:8px 10px;border:1px solid ${P.bord};border-radius:${P.rayon};background:#fff`;
  const fermer = () => {
    bloc.remove();
    actions.style.display = "flex";
  };
  if (d.toutLeFil) {
    bloc.append(texte("Ce mail et ses réponses forment toute la conversation : retirez-la plutôt de son dossier (×)."));
    bloc.append(ligneBoutons(bouton("Fermer", "Fermer", fermer)));
  } else {
    const reponses = d.mails.length - 1;
    bloc.append(
      texte(
        reponses
          ? `Détacher ce mail et ${reponses === 1 ? "la réponse qu'il a reçue" : `les ${reponses} réponses qu'il a reçues`} de « ${d.sujet || "(sans objet)"} » ?`
          : `Détacher ce mail de « ${d.sujet || "(sans objet)"} » ?`,
        "font-weight:600",
      ),
    );
    if (reponses) {
      const liste = document.createElement("ul");
      liste.style.cssText = `margin:0;padding-left:18px;color:${P.gris}`;
      for (const m of d.mails.slice(1)) {
        const li = document.createElement("li");
        li.textContent = `${m.deMoi ? "Moi" : nomCourt(m.auteur)}, ${new Date(m.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
        liste.append(li);
      }
      bloc.append(liste);
    }
    bloc.append(texte("Les mails ne sont pas modifiés. Les réponses à venir ne rejoindront plus cette conversation.", `color:${P.gris}`));
    const detacher = async (ailleurs: boolean) => {
      const ids = d.mails.map((m) => m.headerMessageId);
      const b = await envoyer<BilanDetachement>({ type: "detacherMails", conversationId: d.conversationId, headerMessageIds: ids });
      await afficher();
      const n = d.mails.length;
      annoncer(
        `${n === 1 ? "Mail détaché" : `${n} mails détachés`} de « ${d.sujet || "(sans objet)"} »` +
          (ailleurs ? "." : `. ${n === 1 ? "Il attend" : "Ils attendent"} dans « À classer ».`) +
          (b.etatRendu ? " L'état d'avant de la conversation est rendu." : ""),
        b.annulation,
      );
      if (ailleurs) await ouvrirPopup();
    };
    bloc.append(
      ligneBoutons(
        bouton("Détacher et classer ailleurs…", "Détacher, puis choisir un autre dossier", () => detacher(true)),
        bouton("Détacher (à classer plus tard)", "Détacher ; ces mails reviennent dans « À classer »", () => detacher(false)),
        bouton("Annuler", "Ne rien changer", fermer),
      ),
    );
  }
  actions.style.display = "none"; // (hidden ne gagne pas contre le style en ligne)
  bandeau.append(bloc);
}

/** « Tâche… » : petit formulaire dans le bandeau (texte, échéance, dossier). */
function proposerTache(bandeau: HTMLElement, actions: HTMLElement, info: InfoRattachement, mail: { headerMessageId: string; sujet: string }): void {
  // Pas de <form> : l'envoi d'un formulaire dans le document du mail peut être bloqué par Thunderbird.
  const bloc = document.createElement("div");
  bloc.setAttribute("role", "group");
  bloc.setAttribute("aria-label", "Nouvelle tâche");
  bloc.style.cssText = `flex-basis:100%;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border:1px solid ${P.bord};border-radius:${P.rayon};background:#fff`;
  const champ = `padding:3px 6px;border:1px solid ${P.bord};border-radius:${P.rayon};font:inherit;color:${P.texte};background:#fff`;
  const texteTache = document.createElement("input");
  texteTache.value = mail.sujet ? `Répondre : ${mail.sujet}` : "";
  texteTache.placeholder = "Tâche";
  texteTache.setAttribute("aria-label", "Texte de la tâche");
  texteTache.style.cssText = `${champ};flex:1;min-width:16em`;
  const echeance = document.createElement("input");
  echeance.type = "date";
  echeance.title = "Échéance (facultative)";
  echeance.setAttribute("aria-label", "Échéance");
  echeance.style.cssText = champ;
  const dossier = document.createElement("select");
  dossier.setAttribute("aria-label", "Dossier");
  dossier.style.cssText = champ;
  for (const r of info.rattachements) {
    if (!r.dossier) continue;
    const general = r.domaine?.dossierGeneralId === r.dossierId;
    dossier.append(new Option(general ? (r.domaine?.nom ?? "") : `${r.domaine?.nom ?? ""} › ${r.dossier.nom}`, r.dossier.id));
  }
  if (dossier.options.length < 2) dossier.style.display = "none";
  const fermer = () => {
    bloc.remove();
    actions.style.display = "flex";
  };
  const erreur = texte("", "color:#B42318");
  const valider = async () => {
    if (!texteTache.value.trim()) return texteTache.focus();
    creer.disabled = true;
    try {
      await envoyer({
        type: "ajouterTache",
        dossierId: dossier.value,
        texte: texteTache.value,
        ...(echeance.value ? { echeance: echeance.value } : {}),
        mail,
      });
    } catch (e) {
      console.error("Argos : tâche depuis le bandeau", e);
      erreur.textContent = `Tâche non créée : ${e instanceof Error ? e.message : String(e)}`;
      creer.disabled = false;
      return;
    }
    fermer();
    annoncer(`Tâche ajoutée à « ${dossier.selectedOptions[0]?.text ?? ""} ».`);
  };
  // Entrée dans le texte ou la date crée la tâche ; Échap ferme.
  const creer = bouton("Créer", "Créer la tâche", valider);
  bloc.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target instanceof HTMLInputElement) {
      ev.preventDefault();
      void valider();
    } else if (ev.key === "Escape") fermer();
  });
  bloc.append(texte("Tâche :", "font-weight:600"), texteTache, echeance, dossier, creer, bouton("Annuler", "Ne rien créer", fermer), erreur);
  actions.style.display = "none";
  bandeau.append(bloc);
  texteTache.focus();
  texteTache.select();
}

/**
 * Ce qui vient d'être fait, dans le bandeau (pas de toast possible dans le document du mail),
 * pendant 8 secondes (plus si la souris est dessus), avec « Annuler ».
 */
function annoncer(message: string, jeton?: string, opts: { aideAnnuler?: string; dossierId?: string } = {}): void {
  const bandeau = document.getElementById(ID);
  if (!bandeau) return;
  const bloc = document.createElement("div");
  bloc.setAttribute("role", "status");
  bloc.style.cssText = `flex-basis:100%;display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:${P.gris}`;
  bloc.append(texte(message));
  const dossierId = opts.dossierId;
  if (dossierId) bloc.append(bouton("Ouvrir", "Ouvrir ce dossier dans l'onglet Argos", () => envoyer({ type: "ouvrirFiche", dossierId })));
  if (jeton) {
    const annuler = bouton("Annuler", opts.aideAnnuler ?? "Défaire ce détachement", async () => {
      annuler.disabled = true;
      const res = await envoyer<ResultatAnnulation>({ type: "annuler", jeton });
      await afficher();
      annoncer(res.message);
    });
    bloc.append(annuler);
  }
  bandeau.append(bloc);
  let minuterie = window.setTimeout(() => bloc.remove(), 8000);
  bloc.addEventListener("mouseenter", () => window.clearTimeout(minuterie));
  bloc.addEventListener("mouseleave", () => (minuterie = window.setTimeout(() => bloc.remove(), 8000)));
}

function ligneBoutons(...boutons: HTMLElement[]): HTMLElement {
  const l = document.createElement("span");
  l.style.cssText = "display:flex;gap:6px;flex-wrap:wrap";
  l.append(...boutons);
  return l;
}

/** « Prénom Nom <adresse> » → « Prénom Nom » (sinon l'adresse). */
function nomCourt(brut: string): string {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(brut);
  return (m?.[1] || m?.[2] || brut).trim();
}

/** Icône du domaine à sa couleur, ou pastille de couleur. */
function marque(domaine: Domaine | undefined): HTMLElement {
  const svg = iconeDomaine(domaine?.icone, 14);
  if (svg && domaine) {
    const s = document.createElement("span");
    s.style.cssText = `display:inline-flex;color:${domaine.couleur}`;
    s.append(svg);
    return s;
  }
  const pastille = document.createElement("span");
  pastille.style.cssText = `width:10px;height:10px;border-radius:3px;background:${domaine?.couleur ?? "#888"}`;
  return pastille;
}

/**
 * Dossier proposé : un clic ouvre la popup, ce dossier présélectionné (rien n'est rattaché
 * sans validation). Pleine : suggestion sûre ; pointillés : probable.
 */
function suggestion(sg: SuggestionAffichee): HTMLElement {
  const nom = sg.general ? `${sg.domaine.nom} (à attribuer plus tard)` : `${sg.domaine.nom} › ${sg.nom}`;
  const b = bouton("", `Suggestion (${sg.force === "sure" ? "sûre" : "probable"}) : ${sg.raison}. Ouvre la fenêtre de rattachement avec ce dossier choisi.`, () =>
    ouvrirPopup(sg.dossierId),
  );
  b.style.cssText = `display:inline-flex;align-items:center;gap:6px;padding:2px 10px;border:1px ${sg.force === "sure" ? "solid" : "dashed"} ${sg.domaine.couleur};border-radius:${P.pilule};background:#fff;color:${P.texte};cursor:pointer;font:inherit;font-weight:${sg.force === "sure" ? 600 : 400}`;
  b.append(marque(sg.domaine), texte(`${nom} ?`));
  b.setAttribute("aria-label", `Classer dans ${nom} ? (${sg.raison})`);
  return b;
}

/** Un rattachement : pastille, « Domaine › Dossier » (lien vers la fiche), état modifiable. */
function rattachement(r: InfoRattachement["rattachements"][number]): HTMLElement {
  const bloc = document.createElement("span");
  bloc.style.cssText = "display:inline-flex;align-items:center;gap:6px";

  const pastille = marque(r.domaine);

  // Le dossier Général n'est jamais nommé : il s'affiche comme le domaine lui-même.
  const general = r.domaine?.dossierGeneralId === r.dossierId;
  const nom = general ? (r.domaine?.nom ?? "") : [r.domaine?.nom, r.dossier?.nom].filter(Boolean).join(" › ");
  let titre: HTMLElement;
  // Le dossier peut manquer seulement si les données sont incohérentes : on affiche alors le nom sans lien.
  if (r.dossier) {
    const dossierId = r.dossier.id;
    titre = bouton(nom, general ? "Ouvrir la page du domaine" : "Ouvrir la fiche du dossier", () => envoyer({ type: "ouvrirFiche", dossierId }));
    titre.style.cssText =
      lien_style();
  } else {
    titre = texte(nom, "font-weight:600");
  }

  // Liste native : accessible au clavier et compacte.
  const etat = document.createElement("select");
  etat.setAttribute("aria-label", `État pour ${nom}`);
  const [cTexte, cFond, cBord] = COULEURS_ETAT[r.etat] ?? COULEURS_ETAT.en_attente;
  etat.style.cssText = `padding:2px 6px;border:1px solid ${cBord};border-radius:${P.pilule};background:${cFond};color:${cTexte};font:inherit;font-weight:600;cursor:pointer`;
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
  retirer.style.cssText = `padding:0 4px;border:0;background:none;color:${P.gris};font:inherit;font-size:16px;line-height:1;cursor:pointer`;
  bloc.append(retirer);
  return bloc;
}

/** « De : Marie Dupont — Principale, Collège Pasteur » ; un clic ouvre sa fiche dans l'annuaire. */
function expediteur(c: Contact): HTMLElement {
  const nom = [c.prenom, c.nom].filter(Boolean).join(" ") || c.nomAffiche || c.email;
  const roles = c.roles.map((r) => [r.fonction, r.lieu].filter(Boolean).join(", ")).join(" · ");
  const bloc = document.createElement("span");
  bloc.style.cssText = `display:inline-flex;align-items:center;gap:6px;color:${P.gris}`;
  const lien = bouton(nom, "Ouvrir la fiche dans l'annuaire Argos", () => envoyer({ type: "ouvrirContact", email: c.email }));
  lien.style.cssText = lien_style();
  bloc.append(texte("De :"), lien);
  if (roles) bloc.append(texte(`— ${roles}`));
  return bloc;
}

async function ouvrirPopup(dossierId?: string): Promise<void> {
  const ok = await envoyer<boolean | undefined>({ type: "ouvrirPopupRattachement", ...(dossierId ? { dossierId } : {}) });
  if (ok === false) {
    // Thunderbird n'a pas ouvert la popup : on indique le chemin manuel, dans le bandeau.
    const bandeau = document.getElementById(ID);
    if (bandeau && !bandeau.querySelector("[data-aide]")) {
      const aide = texte("Utilisez le bouton « Rattacher à un dossier » au-dessus du mail, ou Ctrl+Maj+D.", `flex-basis:100%;color:${P.gris}`);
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
  b.style.cssText = bouton_style();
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
  if (m?.type === "avis:rafraichirBandeau") {
    const classe = m.classe;
    void afficher()
      .then(() => classe && annoncer(classe.message, classe.annulation, { aideAnnuler: "Défaire ce classement", dossierId: classe.dossierId }))
      .catch((e) => console.error("Argos : bandeau", e));
  }
  return undefined;
});

// Le script peut être injecté deux fois dans le même document : un seul bandeau.
if (!document.getElementById(ID)) afficher().catch((e) => console.error("Argos : bandeau", e));
