// Popup de rattachement (bouton au-dessus du mail affiché, ou Ctrl+Maj+D).
// Aussi ouverte dans une petite fenêtre par le clic droit sur la liste des mails
// (popup.html?selection=1) : elle rattache alors tous les mails sélectionnés.

import { envoyer, type Avis, type DomainesEtDossiers } from "./messages";
import { ETATS_RATTACHEMENT, type EtatRattachement } from "./types";
import { installerInfobulles } from "./ui";
import { installerApparence } from "./apparence";
import { afficherDomaineRapide } from "./domaine-rapide";

installerInfobulles();
installerApparence();

interface Choix {
  libelle: string;
  sousLibelle?: string;
  couleur: string;
  action: () => Promise<void>;
}

const q = document.getElementById("q") as HTMLInputElement;
const liste = document.getElementById("resultats") as HTMLUListElement;
const etatsBox = document.getElementById("etats") as HTMLDivElement;
const message = document.getElementById("message") as HTMLParagraphElement;

let etat: EtatRattachement = "a_traiter";
let selection = 0;
let choix: Choix[] = [];
let donnees: DomainesEtDossiers = { domaines: [], dossiers: [] };
let messageId: number | undefined;
/** Mode « sélection » (clic droit) : les mails à rattacher. */
const modeSelection = new URLSearchParams(location.search).has("selection");
let selectionIds: number[] = [];

function normaliser(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Onglet du mail affiché, pour prévenir son bandeau après un rattachement. */
let tabId: number | undefined;

async function mailAffiche(): Promise<number | undefined> {
  const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
  if (!tab) return undefined;
  tabId = tab.id;
  const res = await messenger.messageDisplay.getDisplayedMessages(tab.id);
  const msgs = Array.isArray(res) ? res : res?.messages ?? [];
  return msgs[0]?.id;
}

async function rattacher(dossierId: string): Promise<void> {
  if (modeSelection) return rattacherSelection(dossierId);
  if (messageId === undefined) return;
  await envoyer({ type: "rattacher", messageId, dossierId, etat });
  message.textContent = "Rattaché.";
  if (tabId !== undefined) {
    const avis: Avis = { type: "avis:rafraichirBandeau" };
    // Le bandeau peut ne pas être là (mail ouvert avant le chargement de l'extension) : sans gravité.
    await messenger.tabs.sendMessage(tabId, avis).catch(() => {});
  }
  setTimeout(() => window.close(), 400);
}

function calculerChoix(): void {
  const t = normaliser(q.value.trim());
  const dom = new Map(donnees.domaines.map((d) => [d.id, d]));
  choix = [];

  const generaux = new Set(donnees.domaines.map((d) => d.dossierGeneralId));
  for (const d of donnees.dossiers) {
    if (d.etat === "clos" || d.etat === "archive" || generaux.has(d.id)) continue;
    const domaine = dom.get(d.domaineId);
    if (!domaine) continue;
    if (t && !normaliser(`${domaine.nom} ${d.nom}`).includes(t)) continue;
    choix.push({
      libelle: d.nom,
      sousLibelle: domaine.nom,
      couleur: domaine.couleur,
      action: () => rattacher(d.id),
    });
  }
  // Après les dossiers : le domaine lui-même (son dossier Général, jamais nommé ainsi),
  // pour une conversation pas encore attribuée à un dossier.
  for (const domaine of donnees.domaines) {
    const generalId = domaine.dossierGeneralId;
    if (!generalId) continue;
    if (t && !normaliser(domaine.nom).includes(t)) continue;
    choix.push({
      libelle: domaine.nom,
      sousLibelle: "à attribuer plus tard",
      couleur: domaine.couleur,
      action: () => rattacher(generalId),
    });
  }
  // Toujours un dossier : pas de rattachement au domaine seul (les mails généraux vont dans « Général »).
  // Taper le nom d'un domaine filtre ses dossiers : on ne propose pas de créer un dossier de ce nom.
  const nomDeDomaine = donnees.domaines.some((d) => normaliser(d.nom) === t);
  if (q.value.trim() && !nomDeDomaine) {
    for (const domaine of donnees.domaines) {
      const existe = donnees.dossiers.some((d) => d.domaineId === domaine.id && normaliser(d.nom) === t);
      if (existe) continue;
      choix.push({
        libelle: `+ Créer « ${q.value.trim()} »`,
        sousLibelle: `dans ${domaine.nom}`,
        couleur: domaine.couleur,
        action: async () => {
          const d = await envoyer<{ id: string }>({
            type: "creerDossier",
            domaineId: domaine.id,
            nom: q.value.trim(),
          });
          await rattacher(d.id);
        },
      });
    }
  }
  // En dernier : créer un domaine sans quitter la fenêtre.
  if (!nomDeDomaine) {
    const nom = q.value.trim();
    choix.push({
      libelle: nom ? `+ Créer le domaine « ${nom} »…` : "+ Nouveau domaine…",
      couleur: "transparent",
      action: async () => creerDomaine(nom),
    });
  }
  selection = Math.min(selection, Math.max(choix.length - 1, 0));
  afficherChoix();
}

const zoneChoix = document.getElementById("choix") as HTMLElement;
const zoneDomaine = document.getElementById("domaine") as HTMLElement;

/** Le formulaire de domaine remplace la liste ; « Retour » y ramène, état conservé. */
function creerDomaine(nom: string): void {
  zoneChoix.hidden = true;
  zoneDomaine.hidden = false;
  afficherDomaineRapide(zoneDomaine, {
    nom,
    domaines: donnees.domaines,
    annuler: () => {
      zoneDomaine.hidden = true;
      zoneChoix.hidden = false;
      void envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }).then((d) => {
        donnees = d;
        calculerChoix();
        q.focus();
      }, console.error);
    },
    classer: rattacher,
  });
}

function afficherChoix(): void {
  liste.replaceChildren(
    ...choix.map((c, i) => {
      const li = document.createElement("li");
      li.role = "option";
      li.ariaSelected = String(i === selection);
      li.className = i === selection ? "choix actif" : "choix";
      const pastille = document.createElement("span");
      pastille.className = "pastille";
      pastille.style.background = c.couleur;
      const lib = document.createElement("span");
      lib.textContent = c.libelle;
      li.append(pastille, lib);
      if (c.sousLibelle) {
        const sous = document.createElement("span");
        sous.className = "sous";
        sous.textContent = c.sousLibelle;
        li.append(sous);
      }
      li.addEventListener("click", () => c.action());
      return li;
    }),
  );
}

function afficherEtats(): void {
  etatsBox.replaceChildren(
    ...ETATS_RATTACHEMENT.map((e) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = e.label;
      b.className = e.id === etat ? "etat actif" : "etat";
      b.dataset.etat = e.id;
      b.setAttribute("aria-pressed", String(e.id === etat));
      b.addEventListener("click", () => {
        etat = e.id;
        afficherEtats();
        q.focus();
      });
      return b;
    }),
  );
}

q.addEventListener("input", () => {
  selection = 0;
  calculerChoix();
});

q.addEventListener("keydown", (ev) => {
  if (ev.key === "ArrowDown") {
    selection = Math.min(selection + 1, choix.length - 1);
    afficherChoix();
    ev.preventDefault();
  } else if (ev.key === "ArrowUp") {
    selection = Math.max(selection - 1, 0);
    afficherChoix();
    ev.preventDefault();
  } else if (ev.key === "Enter") {
    choix[selection]?.action();
    ev.preventDefault();
  }
});

async function rattacherSelection(dossierId: string): Promise<void> {
  q.disabled = true;
  message.textContent = "Rattachement en cours…";
  const res = await envoyer<{ conversations: number; erreurs: number }>({
    type: "rattacherPlusieurs",
    messageIds: selectionIds,
    dossierId,
    etat,
  });
  const n = res.conversations;
  message.textContent =
    (n === 1 ? "1 conversation rattachée." : `${n} conversations rattachées.`) +
    (res.erreurs ? ` ${res.erreurs} mail(s) en erreur : voir la console.` : "");
  if (!res.erreurs) setTimeout(() => window.close(), 900);
}

async function init(): Promise<void> {
  if (modeSelection) {
    selectionIds = await envoyer<number[]>({ type: "prendreSelection" });
    const aide = document.querySelector(".aide");
    if (!selectionIds.length) {
      message.textContent = "Aucun mail sélectionné.";
      q.disabled = true;
      return;
    }
    if (aide) {
      const n = selectionIds.length;
      aide.textContent = `${n === 1 ? "1 mail sélectionné" : `${n} mails sélectionnés`} : leurs conversations entières seront rattachées · ↑↓ pour choisir · Entrée pour valider`;
    }
    document.title = "Rattacher la sélection à un dossier";
    donnees = await envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" });
    afficherEtats();
    calculerChoix();
    q.focus();
    return;
  }
  messageId = await mailAffiche();
  if (messageId === undefined) {
    message.textContent = "Ouvrez un mail pour le rattacher.";
    q.disabled = true;
    return;
  }
  donnees = await envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" });
  afficherEtats();
  calculerChoix();
}

init().catch((e) => {
  message.textContent = "Erreur : voir la console de débogage.";
  console.error(e);
});
