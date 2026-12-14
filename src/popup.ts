// Popup de rattachement (bouton au-dessus du mail affiché, ou Ctrl+Maj+D).
// Aussi ouverte dans une petite fenêtre par le clic droit sur la liste des mails
// (popup.html?selection=1) : elle rattache alors tous les mails sélectionnés.

import { messageErreur } from "./retours";
import { envoyer, type AideRattachement, type Avis, type BilanClassement, type DomainesEtDossiers, type ResultatAnnulation } from "./messages";
import { ETATS_RATTACHEMENT, type EtatRattachement } from "./types";
import { installerInfobulles } from "./ui";
import { installerApparence } from "./apparence";
import { afficherDomaineRapide } from "./domaine-rapide";
import { marqueDomaine } from "./icones-domaines";

installerInfobulles();
installerApparence();

interface Choix {
  libelle: string;
  sousLibelle?: string;
  /** Domaine (couleur, icône) ; absent pour « Nouveau domaine ». */
  marque?: { couleur: string; icone?: string };
  /** Titre de section affiché avant ce choix quand il change (« Suggestions », « Récents »…). */
  groupe?: string;
  /** Dossier visé, pour la présélection. */
  dossierId?: string;
  /** Pourquoi ce dossier est proposé (suggestion). */
  raison?: string;
  action: () => Promise<void>;
}

const q = document.getElementById("q") as HTMLInputElement;
const liste = document.getElementById("resultats") as HTMLUListElement;
const etatsBox = document.getElementById("etats") as HTMLDivElement;
const message = document.getElementById("message") as HTMLParagraphElement;

let etat: EtatRattachement = "a_traiter";
/** Choix en surbrillance (Entrée le valide) ; -1 : aucun, tant qu'on n'a rien tapé ni choisi. */
let selection = 0;
/** Suggestions pour le mail et dossiers récents, montrés tant que la recherche est vide. */
let aide: AideRattachement = { suggestions: [], recents: [] };
let choix: Choix[] = [];
/** Au-delà, un domaine est replié dans « Tous les dossiers » (une ligne), tant qu'on ne l'a pas déplié. */
const SEUIL_REPLI = 10;
const deplies = new Set<string>();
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
  const id = messageId;
  const proposees = aide.suggestions.map((s) => `${s.source.cle}>${s.dossierId}`);
  const b = await envoyer<BilanClassement>({ type: "rattacher", messageId: id, dossierId, etat, proposees });
  if (tabId !== undefined) {
    // Le bandeau annonce le classement (« Ouvrir », « Annuler ») : pas de toast dans le document du mail.
    const avis: Avis = {
      type: "avis:rafraichirBandeau",
      classe: { message: `Classé dans ${await nomCible(dossierId)}.`, dossierId, ...(b.annulation ? { annulation: b.annulation } : {}) },
    };
    // Le bandeau peut ne pas être là (mail ouvert avant le chargement de l'extension) : sans gravité.
    await messenger.tabs.sendMessage(tabId, avis).catch(() => {});
  }
  // « Toujours classer ainsi… » : une règle pré-remplie d'après ce mail, ouverte dans l'onglet.
  // La fenêtre se ferme seule après quelques secondes, sauf si la souris est dessus.
  const lien = document.createElement("button");
  lien.type = "button";
  lien.className = "lien";
  lien.textContent = "Toujours classer ainsi…";
  lien.title = "Créer une règle d'après ce mail (expéditeur, dossier, état), à ajuster dans l'onglet Argos";
  lien.addEventListener("click", () => {
    void envoyer({ type: "regleDepuisMail", messageId: id, dossierId, etat }).then(() => window.close(), console.error);
  });
  message.replaceChildren("Rattaché. ", lien);
  zoneChoix.hidden = true;
  let survol = false;
  document.body.addEventListener("mouseenter", () => (survol = true));
  document.body.addEventListener("mouseleave", () => {
    survol = false;
    setTimeout(() => !survol && window.close(), 1500);
  });
  setTimeout(() => !survol && window.close(), 3000);
}

/** « Domaine › Dossier », ou « Domaine (à attribuer plus tard) » pour le Général ; relu si le dossier vient d'être créé. */
async function nomCible(dossierId: string): Promise<string> {
  if (!donnees.dossiers.some((d) => d.id === dossierId)) donnees = await envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" });
  const d = donnees.dossiers.find((x) => x.id === dossierId);
  const dom = donnees.domaines.find((x) => x.id === d?.domaineId);
  if (!d || !dom) return "le dossier";
  return dom.dossierGeneralId === d.id ? `${dom.nom} (à attribuer plus tard)` : `${dom.nom} › ${d.nom}`;
}

function calculerChoix(): void {
  const t = normaliser(q.value.trim());
  const dom = new Map(donnees.domaines.map((d) => [d.id, d]));
  choix = [];

  const generaux = new Set(donnees.domaines.map((d) => d.dossierGeneralId));
  // Recherche vide : suggestions pour ce mail, puis dossiers récents, puis tous les autres.
  const dejaListes = new Set<string>();
  if (!t) {
    for (const sg of aide.suggestions) {
      choix.push({
        groupe: "Suggestions",
        dossierId: sg.dossierId,
        libelle: sg.nom,
        sousLibelle: sg.general ? "à attribuer plus tard" : sg.domaine.nom,
        marque: sg.domaine,
        raison: `${sg.force === "sure" ? "" : "probable : "}${sg.raison}`,
        action: () => rattacher(sg.dossierId),
      });
      dejaListes.add(sg.dossierId);
    }
    for (const id of aide.recents) {
      const d = donnees.dossiers.find((x) => x.id === id);
      const domaine = d && dom.get(d.domaineId);
      if (!d || !domaine || dejaListes.has(id)) continue;
      choix.push({ groupe: "Récents", dossierId: id, libelle: d.nom, sousLibelle: domaine.nom, marque: domaine, action: () => rattacher(id) });
      dejaListes.add(id);
    }
  }
  const groupeTous = choix.length ? "Tous les dossiers" : undefined;
  // Par domaine, par nom. Sans recherche, un domaine de plus de SEUIL_REPLI dossiers tient sur une ligne (Entrée ou clic le déplie).
  for (const domaine of donnees.domaines) {
    const ici = donnees.dossiers
      .filter((d) => d.domaineId === domaine.id && d.etat !== "clos" && d.etat !== "archive" && !generaux.has(d.id) && !dejaListes.has(d.id))
      .filter((d) => !t || normaliser(`${domaine.nom} ${d.nom}`).includes(t))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    if (!t && ici.length > SEUIL_REPLI) {
      // Grand domaine : une ligne qui le déplie ou le replie (Entrée ou clic).
      const ouvert = deplies.has(domaine.id);
      choix.push({
        groupe: groupeTous,
        libelle: `${domaine.nom} · ${ici.length} dossiers ${ouvert ? "▾" : "▸"}`,
        sousLibelle: ouvert ? "replier" : "déplier, ou tapez un nom",
        marque: domaine,
        action: async () => {
          if (ouvert) deplies.delete(domaine.id);
          else deplies.add(domaine.id);
          const i = choix.findIndex((c) => c.libelle.startsWith(`${domaine.nom} · `) && !c.dossierId);
          calculerChoix();
          selection = choix.findIndex((c) => c.libelle.startsWith(`${domaine.nom} · `) && !c.dossierId);
          if (selection < 0) selection = Math.max(0, i);
          afficherChoix();
        },
      });
      if (!ouvert) continue;
    }
    for (const d of ici) {
      choix.push({
        groupe: groupeTous,
        dossierId: d.id,
        libelle: d.nom,
        sousLibelle: domaine.nom,
        marque: domaine,
        action: () => rattacher(d.id),
      });
    }
  }
  // Après les dossiers : le domaine lui-même (son dossier Général, jamais nommé ainsi),
  // pour une conversation pas encore attribuée à un dossier.
  for (const domaine of donnees.domaines) {
    const generalId = domaine.dossierGeneralId;
    if (!generalId || dejaListes.has(generalId)) continue;
    if (t && !normaliser(domaine.nom).includes(t)) continue;
    choix.push({
      groupe: groupeTous,
      dossierId: generalId,
      libelle: domaine.nom,
      sousLibelle: "à attribuer plus tard",
      marque: domaine,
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
        marque: domaine,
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
      groupe: groupeTous,
      libelle: nom ? `+ Créer le domaine « ${nom} »…` : "+ Nouveau domaine…",
      action: async () => creerDomaine(nom),
    });
  }
  selection = Math.min(selection, choix.length - 1);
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
  const items: HTMLLIElement[] = [];
  choix.forEach((c, i) => {
    if (c.groupe && c.groupe !== choix[i - 1]?.groupe) {
      const titre = document.createElement("li");
      titre.role = "presentation";
      titre.className = "groupe-choix";
      titre.textContent = c.groupe;
      items.push(titre);
    }
    const li = document.createElement("li");
    li.role = "option";
    li.ariaSelected = String(i === selection);
    li.className = i === selection ? "choix actif" : "choix";
    const pastille = c.marque ? marqueDomaine(c.marque) : document.createElement("span");
    if (!c.marque) pastille.className = "pastille";
    const lib = document.createElement("span");
    lib.textContent = c.libelle;
    li.append(pastille, lib);
    if (c.sousLibelle) {
      const sous = document.createElement("span");
      sous.className = "sous";
      sous.textContent = c.sousLibelle;
      li.append(sous);
    }
    if (c.raison) {
      const raison = document.createElement("span");
      raison.className = "raison";
      raison.textContent = c.raison;
      li.append(raison);
      li.title = c.raison;
    }
    li.addEventListener("click", () => c.action());
    items.push(li);
  });
  liste.replaceChildren(...items);
  items.find((li) => li.classList.contains("actif"))?.scrollIntoView({ block: "nearest" });
}

/**
 * Choix en surbrillance à l'ouverture : celui du bandeau, sinon une suggestion sûre en tête,
 * sinon aucun quand la première suggestion n'est que probable (Entrée ne classe pas au hasard).
 */
function selectionInitiale(): void {
  const pre = aide.preselection ? choix.findIndex((c) => c.dossierId === aide.preselection) : -1;
  if (pre >= 0) selection = pre;
  else if (aide.suggestions[0]?.force === "probable") selection = -1;
  else selection = 0;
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
    selection = Math.max(selection - 1, Math.min(0, selection));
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
  const res = await envoyer<BilanClassement>({
    type: "rattacherPlusieurs",
    messageIds: selectionIds,
    dossierId,
    etat,
  });
  const n = res.conversations;
  const texte =
    (n === 1 ? "1 conversation classée" : `${n} conversations classées`) +
    ` dans ${await nomCible(dossierId)}.` +
    (res.erreurs ? ` ${res.erreurs} mail(s) en erreur : voir la console.` : "");
  zoneChoix.hidden = true;
  const ouvrir = boutonLien("Ouvrir", "Ouvrir ce dossier dans l'onglet Argos", () =>
    envoyer({ type: "ouvrirFiche", dossierId }).then(() => window.close()),
  );
  const boutons: HTMLButtonElement[] = n ? [ouvrir] : [];
  const jeton = res.annulation;
  if (jeton) {
    const annuler = boutonLien("Annuler", "Défaire ce classement", async () => {
      annuler.disabled = true;
      const r = await envoyer<ResultatAnnulation>({ type: "annuler", jeton });
      message.textContent = r.message;
      fermerBientot(r.ok ? 1500 : 5000);
    });
    boutons.push(annuler);
  }
  message.replaceChildren(texte, ...boutons.flatMap((b) => [" ", b]));
  // Quelques secondes pour « Ouvrir » ou « Annuler » ; pas tant que la souris est sur la fenêtre.
  fermerBientot(res.erreurs ? 10000 : 5000);
}

function boutonLien(texte: string, titre: string, action: () => Promise<unknown>): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "lien";
  b.textContent = texte;
  b.title = titre;
  b.addEventListener("click", () => void action().catch((e) => message.replaceChildren(messageErreur("Une erreur s'est produite.", e, ""))));
  return b;
}

let survolFenetre = false;
let minuteurFermeture: number | undefined;
document.body.addEventListener("mouseenter", () => (survolFenetre = true));
document.body.addEventListener("mouseleave", () => {
  survolFenetre = false;
  if (minuteurFermeture !== undefined) fermerBientot(1500);
});

/** Ferme la fenêtre après ce délai, sauf si la souris est dessus (elle se fermera en la quittant). */
function fermerBientot(ms: number): void {
  window.clearTimeout(minuteurFermeture);
  minuteurFermeture = window.setTimeout(() => !survolFenetre && window.close(), ms);
}

async function init(): Promise<void> {
  if (modeSelection) {
    selectionIds = await envoyer<number[]>({ type: "prendreSelection" });
    const aideTexte = document.querySelector(".aide");
    if (!selectionIds.length) {
      message.textContent = "Aucun mail sélectionné.";
      q.disabled = true;
      return;
    }
    if (aideTexte) {
      const n = selectionIds.length;
      aideTexte.textContent = `${n === 1 ? "1 mail sélectionné" : `${n} mails sélectionnés`} : leurs conversations entières seront rattachées · ↑↓ pour choisir · Entrée pour valider`;
    }
    document.title = "Rattacher la sélection à un dossier";
    [donnees, aide] = await Promise.all([
      envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }),
      envoyer<AideRattachement>({ type: "aideAuRattachement" }),
    ]);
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
  [donnees, aide] = await Promise.all([
    envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }),
    envoyer<AideRattachement>({ type: "aideAuRattachement", messageId }),
  ]);
  afficherEtats();
  calculerChoix();
  selectionInitiale();
  afficherChoix();
}

init().catch((e) => {
  message.replaceChildren(messageErreur("Une erreur s'est produite.", e, ""));
  console.error(e);
});
