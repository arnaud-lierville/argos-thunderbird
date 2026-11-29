// Popup de rattachement (bouton au-dessus du mail affiché, ou Ctrl+Maj+D).

import { envoyer, type DomainesEtDossiers } from "./messages";
import { ETATS_RATTACHEMENT, type EtatRattachement } from "./types";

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

function normaliser(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

async function mailAffiche(): Promise<number | undefined> {
  const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
  if (!tab) return undefined;
  const res = await messenger.messageDisplay.getDisplayedMessages(tab.id);
  const msgs = Array.isArray(res) ? res : res?.messages ?? [];
  return msgs[0]?.id;
}

async function rattacher(domaineId: string, dossierId?: string): Promise<void> {
  if (messageId === undefined) return;
  await envoyer({ type: "rattacher", messageId, domaineId, dossierId, etat });
  message.textContent = "Rattaché.";
  setTimeout(() => window.close(), 400);
}

function calculerChoix(): void {
  const t = normaliser(q.value.trim());
  const dom = new Map(donnees.domaines.map((d) => [d.id, d]));
  choix = [];

  for (const d of donnees.dossiers) {
    if (d.etat === "clos") continue;
    const domaine = dom.get(d.domaineId);
    if (!domaine) continue;
    if (t && !normaliser(`${domaine.nom} ${d.nom}`).includes(t)) continue;
    choix.push({
      libelle: d.nom,
      sousLibelle: domaine.nom,
      couleur: domaine.couleur,
      action: () => rattacher(domaine.id, d.id),
    });
  }
  for (const domaine of donnees.domaines) {
    if (t && !normaliser(domaine.nom).includes(t)) continue;
    choix.push({
      libelle: domaine.nom,
      sousLibelle: "domaine seul",
      couleur: domaine.couleur,
      action: () => rattacher(domaine.id),
    });
  }
  if (q.value.trim()) {
    for (const domaine of donnees.domaines) {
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
          await rattacher(domaine.id, d.id);
        },
      });
    }
  }
  selection = Math.min(selection, Math.max(choix.length - 1, 0));
  afficherChoix();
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

async function init(): Promise<void> {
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
