// Onglet « Mes dossiers » (ouvert depuis le bouton « Dossiers » de la barre d'espaces).
// Vue Aujourd'hui, arbre domaines → dossiers, fiche éditable avec le fil des conversations.

import {
  envoyer,
  type Avis,
  type DomaineSaisi,
  type DomainesEtDossiers,
  type FilConversation,
  type LigneConversation,
  type ModifsDossier,
  type ResumeDossier,
  type VueAujourdhui,
} from "./messages";
import {
  ETATS_RATTACHEMENT,
  type ChampPropre,
  type Domaine,
  type Dossier,
  type EtatDossier,
  type EtatRattachement,
} from "./types";

const ETATS_DOSSIER: { id: EtatDossier; label: string }[] = [
  { id: "actif", label: "Actif" },
  { id: "veille", label: "En veille" },
  { id: "clos", label: "Clos" },
];

const arbre = document.getElementById("arbre") as HTMLElement;
const contenu = document.getElementById("contenu") as HTMLElement;
const q = document.getElementById("q") as HTMLInputElement;
const dlg = document.getElementById("dlg-nouveau") as HTMLDialogElement;
const formNouveau = document.getElementById("form-nouveau") as HTMLFormElement;
const nvNom = document.getElementById("nv-nom") as HTMLInputElement;
const nvDomaine = document.getElementById("nv-domaine") as HTMLSelectElement;
const nvChamps = document.getElementById("nv-champs") as HTMLElement;
const nvErreur = document.getElementById("nv-erreur") as HTMLElement;
const dlgDeplacer = document.getElementById("dlg-classer") as HTMLDialogElement;
const clSujet = document.getElementById("cl-sujet") as HTMLElement;
const clQ = document.getElementById("cl-q") as HTMLInputElement;
const clListe = document.getElementById("cl-liste") as HTMLUListElement;

/** Préfixe des sélections « vue d'ensemble d'un domaine » (les autres sont des id de dossier ou « aujourdhui »). */
const DOMAINE = "domaine:";

/** Domaine dont ce dossier est le dossier Général (jamais affiché comme un dossier), s'il l'est. */
function domaineDuGeneral(dossierId: string): Domaine | undefined {
  return donnees.domaines.find((x) => x.dossierGeneralId === dossierId);
}

let donnees: DomainesEtDossiers = { domaines: [], dossiers: [] };
let selection: string | "aujourdhui" = "aujourdhui";
/** Numéro du dernier affichage demandé : une réponse arrivée en retard est ignorée. */
let tour = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

// ---------------------------------------------------------------------------
// Mise en forme
// ---------------------------------------------------------------------------

const JOUR_MS = 24 * 60 * 60 * 1000;

function dateCourte(iso: string): string {
  const d = new Date(iso);
  const memeAnnee = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    ...(memeAnnee ? {} : { year: "numeric" }),
  });
}

function joursDepuis(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / JOUR_MS);
}

/** « Prénom Nom <adresse> » → « Prénom Nom » ; une adresse seule est gardée telle quelle. */
function nomParticipant(p: string): string {
  const m = p.match(/^\s*"?([^"<]+?)"?\s*<[^>]+>\s*$/);
  return m ? m[1] : p.replace(/[<>]/g, "").trim();
}

function participants(liste: string[]): string {
  const noms = [...new Set(liste.map(nomParticipant).filter(Boolean))];
  return noms.length > 3 ? `${noms.slice(0, 3).join(", ")} +${noms.length - 3}` : noms.join(", ");
}

// ---------------------------------------------------------------------------
// Ligne de conversation (vue Aujourd'hui et fiche)
// ---------------------------------------------------------------------------

/** Conversations dépliées (gardées d'un affichage à l'autre). */
const deplies = new Set<string>();

function ligneConversation(l: LigneConversation, opts: { dossier: boolean; relance?: boolean }): HTMLElement {
  const li = el("li", "conv");
  const fil = el("div", "fil");
  fil.id = `fil-${l.id}`;

  const haut = el("div", "conv-haut");
  const deplier = el("button", "deplier", "▸");
  deplier.title = "Afficher les mails de la conversation";
  deplier.setAttribute("aria-controls", fil.id);
  const basculer = (ouvert: boolean) => {
    deplier.textContent = ouvert ? "▾" : "▸";
    deplier.setAttribute("aria-expanded", String(ouvert));
    deplier.setAttribute("aria-label", ouvert ? "Replier le fil" : "Déplier le fil");
    fil.hidden = !ouvert;
    if (ouvert) void afficherFil(l, fil);
  };
  deplier.addEventListener("click", () => {
    const ouvert = !deplies.has(l.conversation.id);
    if (ouvert) deplies.add(l.conversation.id);
    else deplies.delete(l.conversation.id);
    basculer(ouvert);
  });
  basculer(deplies.has(l.conversation.id));
  haut.append(deplier);
  if (opts.dossier) {
    const cible = el("button", "conv-dossier");
    const p = el("span", "pastille");
    if (l.domaine) p.style.background = l.domaine.couleur;
    const general = !!domaineDuGeneral(l.dossierId);
    cible.append(p, document.createTextNode(general ? (l.domaine?.nom ?? "—") : (l.dossier?.nom ?? "—")));
    cible.title = general
      ? `${l.domaine?.nom ?? ""} : à attribuer à un dossier`
      : l.domaine ? `${l.domaine.nom} › ${l.dossier?.nom ?? ""}` : "";
    cible.addEventListener("click", () => choisir(l.dossierId));
    haut.append(cible);
  }
  const sujet = el("button", "conv-sujet", l.conversation.sujet || "(sans objet)");
  sujet.title = "Ouvrir le dernier mail de la conversation";
  sujet.addEventListener("click", () => ouvrir(l, li));
  haut.append(sujet, el("span", "conv-date", dateCourte(l.conversation.dernierMail)));

  const bas = el("div", "conv-bas");
  const qui = el("span", "conv-qui", participants(l.conversation.participants));
  bas.append(qui);
  if (opts.relance) {
    bas.append(el("span", "conv-relance", `en attente depuis ${joursDepuis(l.etatDepuis)} j`));
  }

  const etats = el("div", "conv-etats");
  etats.setAttribute("role", "group");
  etats.setAttribute("aria-label", "État");
  for (const e of ETATS_RATTACHEMENT) {
    const b = el("button", e.id === l.etat ? "etat actif" : "etat", e.label);
    b.setAttribute("aria-pressed", String(e.id === l.etat));
    b.addEventListener("click", () => changerEtat(l, e.id));
    etats.append(b);
  }
  bas.append(etats);

  const actions = el("div", "conv-actions");
  const deplacer = el("button", "secondaire petit", domaineDuGeneral(l.dossierId) ? "Attribuer…" : "Déplacer…");
  deplacer.title = "Mettre cette conversation dans un autre dossier (ex. sortir de « Général »)";
  deplacer.addEventListener("click", () => ouvrirDeplacer(l));
  actions.append(deplacer);
  const nomCible = domaineDuGeneral(l.dossierId) ? (l.domaine?.nom ?? "ce domaine") : (l.dossier?.nom ?? "ce dossier");
  const retirer = el("button", "retirer", "×");
  retirer.title = `Retirer de ${nomCible}`;
  retirer.setAttribute("aria-label", `Retirer de ${nomCible}`);
  retirer.addEventListener("click", () => detacher(l, nomCible));
  actions.append(retirer);
  bas.append(actions);

  li.append(haut, bas, fil);
  return li;
}

function listeConversations(
  lignes: LigneConversation[],
  opts: { dossier: boolean; relance?: boolean; vide: string },
): HTMLElement {
  if (!lignes.length) return el("p", "vide", opts.vide);
  const ul = el("ul", "convs");
  ul.append(...lignes.map((l) => ligneConversation(l, opts)));
  return ul;
}

/** « RE: TR: Objet » → « objet », pour ne répéter l'objet d'un mail que s'il change vraiment. */
function sujetDeBase(s: string): string {
  return s.replace(/^\s*((re|tr|fwd?|aw|wg)\s*(\[\d+\])?\s*:\s*)+/i, "").trim().toLowerCase();
}

function dateHeure(iso: string): string {
  return `${dateCourte(iso)} ${new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

async function afficherFil(l: LigneConversation, fil: HTMLElement): Promise<void> {
  fil.replaceChildren(el("p", "vide", "Recherche des mails…"));
  let res: FilConversation;
  try {
    res = await envoyer<FilConversation>({ type: "filDeConversation", conversationId: l.conversation.id });
  } catch (e) {
    fil.replaceChildren(el("p", "conv-erreur", "Impossible de lire le fil : voir la console."));
    console.error(e);
    return;
  }
  if (!res.mails.length) {
    fil.replaceChildren(el("p", "vide", "Aucun mail de cette conversation n'a été trouvé dans Thunderbird."));
    return;
  }
  const base = sujetDeBase(l.conversation.sujet);
  const ol = el("ol", "fil-mails");
  for (const m of res.mails) {
    const li = el("li");
    const b = el("button", m.deMoi ? "fil-mail moi" : "fil-mail");
    b.title = "Ouvrir ce mail";
    b.append(
      el("span", "fil-date", dateHeure(m.date)),
      el("span", "fil-auteur", m.deMoi ? "Moi" : nomParticipant(m.auteur)),
    );
    if (sujetDeBase(m.sujet) !== base) b.append(el("span", "fil-sujet", m.sujet));
    if (m.apercu) b.append(el("span", "fil-apercu", m.apercu));
    b.addEventListener("click", async () => {
      const ok = await envoyer<boolean>({ type: "ouvrirMail", headerMessageId: m.headerMessageId });
      if (!ok) b.append(el("span", "conv-erreur", " introuvable"));
    });
    li.append(b);
    ol.append(li);
  }
  const elements: HTMLElement[] = [ol];
  if (res.introuvables) {
    elements.push(
      el(
        "p",
        "vide fil-note",
        res.introuvables === 1
          ? "1 mail cité dans le fil n'est pas dans votre messagerie (supprimé, ou jamais reçu)."
          : `${res.introuvables} mails cités dans le fil ne sont pas dans votre messagerie (supprimés, ou jamais reçus).`,
      ),
    );
  }
  fil.replaceChildren(...elements);
}

async function changerEtat(l: LigneConversation, etat: EtatRattachement): Promise<void> {
  if (etat === l.etat) return;
  await envoyer({ type: "changerEtat", rattachementId: l.id, etat });
  await afficherContenu();
}

async function detacher(l: LigneConversation, nomCible: string): Promise<void> {
  if (!confirm(`Retirer « ${l.conversation.sujet} » de « ${nomCible} » ?\nLes mails ne sont pas modifiés.`)) return;
  await envoyer({ type: "detacher", rattachementId: l.id });
  await afficherContenu();
}

async function ouvrir(l: LigneConversation, li: HTMLElement): Promise<void> {
  const ok = await envoyer<boolean>({ type: "ouvrirConversation", conversationId: l.conversation.id });
  if (!ok && !li.querySelector(".conv-erreur")) {
    li.append(el("p", "conv-erreur", "Aucun mail de cette conversation n'a été trouvé (supprimé ou compte retiré ?)."));
  }
}

// ---------------------------------------------------------------------------
// Enregistrement des modifications d'un dossier
// ---------------------------------------------------------------------------

/** Modifications en attente (saisie en cours), par clé « dossier:champ ». */
const enAttente = new Map<string, { minuteur: number; envoyer: () => Promise<void> }>();

/** Enregistre tout de suite un changement, et met à jour la copie locale du dossier. */
async function enregistrer(dossierId: string, modifs: ModifsDossier): Promise<void> {
  const statut = document.getElementById("statut");
  try {
    const d = await envoyer<Dossier>({ type: "modifierDossier", dossierId, modifs });
    donnees.dossiers = donnees.dossiers.map((x) => (x.id === d.id ? d : x));
    if (statut) statut.textContent = "Enregistré";
  } catch (e) {
    if (statut) statut.textContent = "Erreur d'enregistrement : voir la console";
    console.error(e);
  }
}

/** Enregistre après une courte pause dans la saisie (les frappes suivantes repoussent l'envoi). */
function enregistrerBientot(cle: string, dossierId: string, modifs: ModifsDossier): void {
  planifier(cle, () => enregistrer(dossierId, modifs));
}

/** Lance `envoi` après 600 ms sans nouvelle frappe ; affiche l'état dans #statut. */
function planifier(cle: string, envoi: () => Promise<void>): void {
  const statut = document.getElementById("statut");
  if (statut) statut.textContent = "…";
  const prec = enAttente.get(cle);
  if (prec) clearTimeout(prec.minuteur);
  const lancer = async () => {
    enAttente.delete(cle);
    try {
      await envoi();
      const st = document.getElementById("statut");
      if (st && st.textContent === "…") st.textContent = "Enregistré";
    } catch (e) {
      const st = document.getElementById("statut");
      if (st) st.textContent = "Erreur d'enregistrement : voir la console";
      console.error(e);
    }
  };
  enAttente.set(cle, { minuteur: window.setTimeout(lancer, 600), envoyer: lancer });
}

/** Envoie sans attendre les saisies en cours (avant de changer de vue ou de quitter l'onglet). */
async function viderEnAttente(): Promise<void> {
  const liste = [...enAttente.values()];
  for (const m of liste) clearTimeout(m.minuteur);
  await Promise.all(liste.map((m) => m.envoyer()));
}

/** Contrôle de saisie adapté au type du champ propre. */
function champSaisie(c: ChampPropre, valeur: string): HTMLInputElement | HTMLSelectElement {
  if (c.type === "choix") {
    const s = el("select");
    s.append(new Option("—", ""), ...(c.options ?? []).map((o) => new Option(o, o)));
    // Une valeur qui n'est plus dans la liste reste visible.
    if (valeur && !(c.options ?? []).includes(valeur)) s.append(new Option(valeur, valeur));
    s.value = valeur;
    return s;
  }
  const i = el("input");
  i.type = c.type === "date" ? "date" : "text";
  i.value = valeur;
  i.autocomplete = "off";
  return i;
}

// ---------------------------------------------------------------------------
// Arbre et contenu
// ---------------------------------------------------------------------------

function afficherArbre(): void {
  const t = q.value.trim().toLowerCase();
  const items: HTMLElement[] = [];

  const auj = el("button", selection === "aujourdhui" ? "noeud actif" : "noeud", "Aujourd'hui");
  auj.addEventListener("click", () => choisir("aujourdhui"));
  items.push(auj);

  for (const dom of donnees.domaines) {
    const cle = DOMAINE + dom.id;
    const titre = el("button", selection === cle ? "noeud domaine actif" : "noeud domaine");
    titre.title = "Vue d'ensemble des dossiers du domaine";
    const p = el("span", "pastille");
    p.style.background = dom.couleur;
    titre.append(p, document.createTextNode(dom.nom));
    titre.addEventListener("click", () => choisir(cle));
    items.push(titre);

    const dossiers = donnees.dossiers
      .filter((x) => x.domaineId === dom.id)
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    for (const d of dossiers) {
      if (d.id === dom.dossierGeneralId) continue; // présenté par le domaine lui-même
      if (t && !d.nom.toLowerCase().includes(t)) continue;
      // Les dossiers clos n'apparaissent que dans une recherche (ou s'ils sont ouverts).
      if (d.etat === "clos" && !t && selection !== d.id) continue;
      const cls = ["noeud", "dossier", d.etat, selection === d.id ? "actif" : ""].join(" ").trim();
      const b = el("button", cls, d.nom);
      if (d.etat !== "actif") b.append(el("span", "noeud-etat", d.etat === "clos" ? "clos" : "en veille"));
      b.addEventListener("click", () => choisir(d.id));
      items.push(b);
    }

    // Création d'un dossier dans ce domaine. Pendant une recherche, on propose de créer
    // le dossier cherché (sauf s'il existe déjà sous ce nom dans le domaine).
    const saisi = q.value.trim();
    const existe = dossiers.some((d) => d.nom.toLowerCase() === t);
    if (!saisi || !existe) {
      const creer = el("button", "noeud dossier ajout-dossier", saisi ? `+ Créer « ${saisi} »` : "+ Nouveau dossier");
      creer.title = `Nouveau dossier dans ${dom.nom}`;
      creer.addEventListener("click", () => ouvrirNouveau({ domaineId: dom.id, nom: saisi }));
      items.push(creer);
    }
  }
  const ajout = el("button", "noeud ajout", "+ Nouveau domaine");
  ajout.addEventListener("click", () => ouvrirDomaine());
  items.push(ajout);
  arbre.replaceChildren(...items);
}

async function afficherContenu(): Promise<void> {
  const monTour = ++tour;
  if (selection === "aujourdhui") {
    const vue = await envoyer<VueAujourdhui>({ type: "vueAujourdhui" });
    if (monTour !== tour) return;
    contenu.replaceChildren(
      el("h1", "", "Aujourd'hui"),
      el("h2", "", `À traiter (${vue.aTraiter.length})`),
      listeConversations(vue.aTraiter, { dossier: true, vide: "Rien à traiter." }),
      el("h2", "", `Relances — en attente depuis plus de ${vue.delaiJours} jours (${vue.relances.length})`),
      listeConversations(vue.relances, { dossier: true, relance: true, vide: "Aucune relance." }),
    );
    return;
  }
  if (selection.startsWith(DOMAINE)) {
    const dom = donnees.domaines.find((x) => DOMAINE + x.id === selection);
    if (!dom) return;
    const [resume, aAttribuer] = await Promise.all([
      envoyer<ResumeDossier[]>({ type: "resumeDomaine", domaineId: dom.id }),
      dom.dossierGeneralId
        ? envoyer<LigneConversation[]>({ type: "conversationsDuDossier", dossierId: dom.dossierGeneralId })
        : Promise.resolve([]),
    ]);
    if (monTour !== tour) return;
    afficherDomaine(dom.id, resume, aAttribuer);
    return;
  }
  const d = donnees.dossiers.find((x) => x.id === selection);
  if (!d) return;
  const convs = await envoyer<LigneConversation[]>({ type: "conversationsDuDossier", dossierId: d.id });
  if (monTour !== tour) return;
  afficherFiche(d, convs);
}

/** Vue d'ensemble d'un domaine : ses dossiers, avec ce qui reste à traiter. */
/** Titre de section (h2) avec un bouton d'action à sa droite. */
function titreAvecAction(titre: string, action: string, surClic: () => void): HTMLElement {
  const ligne = el("div", "titre-section");
  const b = el("button", "secondaire petit", action);
  b.addEventListener("click", surClic);
  ligne.append(el("h2", "", titre), b);
  return ligne;
}

/**
 * Page d'un domaine : présentation, conversations à attribuer (son dossier Général,
 * jamais affiché comme un dossier) et liste de ses dossiers.
 */
function afficherDomaine(domaineId: string, resume: ResumeDossier[], aAttribuer: LigneConversation[]): void {
  const dom = donnees.domaines.find((x) => x.id === domaineId);
  if (!dom) return;
  const entete = el("div", "entete");
  const sur = el("div", "surtitre", "Domaine");
  sur.style.color = dom.couleur;
  const modifier = el("button", "secondaire petit", "Modifier le domaine");
  modifier.addEventListener("click", () => ouvrirDomaine(dom));
  const supprimer = el("button", "danger petit", "Supprimer le domaine…");
  supprimer.addEventListener("click", () => ouvrirSuppressionDomaine(dom, resume, aAttribuer.length));
  const statut = el("span", "statut");
  statut.id = "statut";
  statut.setAttribute("aria-live", "polite");
  const ligneTitre = el("div", "ligne-titre");
  ligneTitre.append(el("h1", "", dom.nom), modifier, supprimer, statut);
  entete.append(sur, ligneTitre);

  // Présentation libre du domaine, enregistrée au fil de la saisie.
  const presentation = el("textarea", "notes");
  presentation.value = dom.description ?? "";
  presentation.rows = 4;
  presentation.placeholder = "Présentation du domaine : objet, interlocuteurs, liens, calendrier…";
  presentation.setAttribute("aria-label", "Présentation du domaine");
  presentation.addEventListener("input", () => {
    const description = presentation.value;
    planifier(`domaine:${dom.id}:description`, async () => {
      const maj = await envoyer<Domaine>({ type: "decrireDomaine", domaineId: dom.id, description });
      donnees.domaines = donnees.domaines.map((x) => (x.id === maj.id ? maj : x));
    });
  });

  const ordreEtat = { actif: 0, veille: 1, clos: 2 } as const;
  const lignesTriees = [...resume].sort(
    (a, b) =>
      ordreEtat[a.dossier.etat] - ordreEtat[b.dossier.etat] ||
      b.aTraiter - a.aTraiter ||
      a.dossier.nom.localeCompare(b.dossier.nom, "fr"),
  );
  let tableau: HTMLElement;
  if (!lignesTriees.length) {
    tableau = el("p", "vide", "Aucun dossier dans ce domaine. Créez-en un avec « + Nouveau dossier ».");
  } else {
    const table = el("table", "resume");
    const tete = el("tr");
    for (const t of ["Dossier", "État", "À traiter", "En attente", "Conversations"]) tete.append(el("th", "", t));
    table.append(el("thead"), el("tbody"));
    table.tHead!.append(tete);
    for (const r of lignesTriees) {
      const tr = el("tr", r.dossier.etat);
      const nom = el("button", "lien", r.dossier.nom);
      nom.addEventListener("click", () => choisir(r.dossier.id));
      const tdNom = el("td");
      tdNom.append(nom);
      const etat = ETATS_DOSSIER.find((e) => e.id === r.dossier.etat)?.label ?? r.dossier.etat;
      tr.append(
        tdNom,
        el("td", "", etat),
        el("td", r.aTraiter ? "nombre fort" : "nombre", String(r.aTraiter)),
        el("td", "nombre", String(r.enAttente)),
        el("td", "nombre", String(r.total)),
      );
      table.tBodies[0].append(tr);
    }
    tableau = table;
  }

  contenu.replaceChildren(
    entete,
    el("h2", "", "Présentation"),
    presentation,
    el("h2", "", `À attribuer à un dossier (${aAttribuer.length})`),
    listeConversations(aAttribuer, {
      dossier: false,
      vide: "Aucune conversation en attente d'attribution.",
    }),
    titreAvecAction(`Dossiers (${lignesTriees.length})`, "+ Nouveau dossier", () => ouvrirNouveau({ domaineId: dom.id, nom: "" })),
    tableau,
  );
}

function afficherFiche(d: Dossier, convs: LigneConversation[]): void {
  const dom = donnees.domaines.find((x) => x.id === d.domaineId);
  const entete = el("div", "entete");
  const sur = el("div", "surtitre", dom?.nom ?? "");
  if (dom) sur.style.color = dom.couleur;

  // État du dossier : actif / en veille / clos.
  const etats = el("div", "etats-dossier");
  etats.setAttribute("role", "group");
  etats.setAttribute("aria-label", "État du dossier");
  for (const e of ETATS_DOSSIER) {
    const b = el("button", e.id === d.etat ? "etat actif" : "etat", e.label);
    b.setAttribute("aria-pressed", String(e.id === d.etat));
    b.addEventListener("click", async () => {
      if (e.id === d.etat) return;
      d.etat = e.id;
      for (const x of etats.children) {
        const actif = x === b;
        x.classList.toggle("actif", actif);
        x.setAttribute("aria-pressed", String(actif));
      }
      await enregistrer(d.id, { etat: e.id });
      afficherArbre();
    });
    etats.append(b);
  }
  const ligneTitre = el("div", "ligne-titre");
  const supprimer = el("button", "danger petit", "Supprimer le dossier…");
  supprimer.addEventListener("click", () => void supprimerDossier(d, convs.length).catch(erreur));
  ligneTitre.append(el("h1", "", d.nom), etats, supprimer, el("span", "statut", ""));
  (ligneTitre.lastChild as HTMLElement).id = "statut";
  (ligneTitre.lastChild as HTMLElement).setAttribute("aria-live", "polite");
  entete.append(sur, ligneTitre);

  // Champs propres au domaine, enregistrés au fil de la saisie.
  const champs = el("div", "champs");
  for (const c of (dom?.champs ?? []).filter((x) => !x.masque)) {
    const bloc = el("label", "champ");
    const saisie = champSaisie(c, d.valeurs[c.id] ?? "");
    const maj = () => enregistrerBientot(`${d.id}:${c.id}`, d.id, { valeurs: { [c.id]: saisie.value } });
    saisie.addEventListener(c.type === "texte" ? "input" : "change", maj);
    bloc.append(el("span", "libelle", c.label), saisie);
    champs.append(bloc);
  }

  const notes = el("textarea", "notes");
  notes.value = d.notes;
  notes.rows = 5;
  notes.placeholder = "Notes libres sur le dossier…";
  notes.setAttribute("aria-label", "Notes");
  notes.addEventListener("input", () => enregistrerBientot(`${d.id}:notes`, d.id, { notes: notes.value }));

  contenu.replaceChildren(
    entete,
    champs,
    el("h2", "", "Notes"),
    notes,
    el("h2", "", `Conversations (${convs.length})`),
    listeConversations(convs, {
      dossier: false,
      vide: "Aucune conversation rattachée. Ouvrez un mail et cliquez sur « Rattacher à un dossier ».",
    }),
  );
}

function choisir(id: string): void {
  // Le dossier Général s'affiche comme la page de son domaine.
  const domGeneral = domaineDuGeneral(id);
  if (domGeneral) id = DOMAINE + domGeneral.id;
  void viderEnAttente().then(() => {
    selection = id;
    afficherArbre();
    return afficherContenu();
  }).catch(erreur);
}

function erreur(e: unknown): void {
  contenu.textContent = "Erreur : voir la console de débogage.";
  console.error(e);
}

async function charger(): Promise<void> {
  await viderEnAttente();
  donnees = await envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" });
  afficherArbre();
  await afficherContenu();
}

q.addEventListener("input", afficherArbre);

// Les états changent aussi depuis la popup, le bandeau ou à l'arrivée d'une réponse :
// on rafraîchit quand l'onglet redevient visible.
// Une saisie en cours est envoyée avant de quitter l'onglet.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void charger().catch(erreur);
  else void viderEnAttente();
});
window.addEventListener("pagehide", () => void viderEnAttente());

// ---------------------------------------------------------------------------
// Formulaire « Nouveau dossier »
// ---------------------------------------------------------------------------

/** Saisies des champs propres du domaine choisi dans le formulaire. */
let nvSaisies: { champ: ChampPropre; saisie: HTMLInputElement | HTMLSelectElement }[] = [];

function afficherChampsNouveau(): void {
  const dom = donnees.domaines.find((x) => x.id === nvDomaine.value);
  nvSaisies = (dom?.champs ?? []).filter((x) => !x.masque).map((champ) => ({ champ, saisie: champSaisie(champ, "") }));
  nvChamps.replaceChildren(
    ...nvSaisies.map(({ champ, saisie }) => {
      const l = el("label", "saisie");
      l.append(el("span", "", champ.label), saisie);
      return l;
    }),
  );
}

/** Action à faire juste après la création (ex. déplacer une conversation dans le nouveau dossier). */
let apresCreation: ((d: Dossier) => Promise<unknown>) | null = null;

function ouvrirNouveau(opts: { domaineId?: string; nom?: string; apres?: (d: Dossier) => Promise<unknown> } = {}): void {
  nvDomaine.replaceChildren(...donnees.domaines.map((d) => new Option(d.nom, d.id)));
  // Par défaut, le domaine demandé, sinon celui du dossier ou du domaine affiché.
  const courant = donnees.dossiers.find((x) => x.id === selection);
  const domaineAffiche = selection.startsWith(DOMAINE) ? selection.slice(DOMAINE.length) : courant?.domaineId;
  const domaineId = opts.domaineId ?? domaineAffiche;
  if (domaineId) nvDomaine.value = domaineId;
  nvNom.value = opts.nom ?? q.value.trim();
  apresCreation = opts.apres ?? null;
  nvErreur.hidden = true;
  afficherChampsNouveau();
  dlg.showModal();
  nvNom.focus();
}


nvDomaine.addEventListener("change", afficherChampsNouveau);
document.getElementById("nv-annuler")?.addEventListener("click", () => dlg.close());

formNouveau.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const nom = nvNom.value.trim();
  if (!nom) return nvNom.focus();
  const doublon = donnees.dossiers.some(
    (x) => x.domaineId === nvDomaine.value && x.nom.toLowerCase() === nom.toLowerCase(),
  );
  if (doublon) {
    nvErreur.textContent = "Un dossier de ce nom existe déjà dans ce domaine.";
    nvErreur.hidden = false;
    return;
  }
  const valeurs: Record<string, string> = {};
  for (const { champ, saisie } of nvSaisies) if (saisie.value) valeurs[champ.id] = saisie.value;
  try {
    const d = await envoyer<Dossier>({ type: "creerDossier", domaineId: nvDomaine.value, nom, valeurs });
    if (apresCreation) await apresCreation(d);
    apresCreation = null;
    dlg.close();
    q.value = "";
    await charger();
    choisir(d.id);
  } catch (e) {
    nvErreur.textContent = "Création impossible : voir la console.";
    nvErreur.hidden = false;
    console.error(e);
  }
});

// ---------------------------------------------------------------------------
// « Déplacer » : une conversation passe d'un dossier à un autre du même domaine
// (typiquement : sortir de « Général » quand le vrai dossier existe)
// ---------------------------------------------------------------------------

/** Conversation en cours de déplacement. */
let aDeplacer: LigneConversation | null = null;

function ouvrirDeplacer(l: LigneConversation): void {
  aDeplacer = l;
  clSujet.textContent = `« ${l.conversation.sujet || "(sans objet)"} » — actuellement dans ${l.domaine?.nom ?? ""} › ${l.dossier?.nom ?? ""}`;
  clQ.value = "";
  afficherChoixDeplacer();
  dlgDeplacer.showModal();
  clQ.focus();
}

function afficherChoixDeplacer(): void {
  if (!aDeplacer) return;
  const l = aDeplacer;
  const t = clQ.value.trim().toLowerCase();
  const dossiers = donnees.dossiers
    .filter((d) => d.domaineId === l.domaineId && d.etat !== "clos" && d.id !== l.dossierId)
    .map((d) => ({ d, nom: domaineDuGeneral(d.id) ? `${l.domaine?.nom ?? ""} (à attribuer plus tard)` : d.nom }))
    .filter((x) => !t || x.nom.toLowerCase().includes(t))
    // Le retour « à attribuer » en dernier.
    .sort((a, b) => Number(!!domaineDuGeneral(a.d.id)) - Number(!!domaineDuGeneral(b.d.id)) || a.nom.localeCompare(b.nom, "fr"));
  if (!dossiers.length) {
    clListe.replaceChildren(el("li", "vide", t ? "Aucun dossier ne correspond." : "Aucun autre dossier dans ce domaine."));
    return;
  }
  clListe.replaceChildren(
    ...dossiers.map(({ d, nom }) => {
      const li = el("li");
      const b = el("button", "noeud", nom);
      b.type = "button";
      b.addEventListener("click", () => void deplacerVers(l, d.id).catch(erreur));
      li.append(b);
      return li;
    }),
  );
}

async function deplacerVers(l: LigneConversation, dossierId: string): Promise<void> {
  await envoyer({ type: "deplacer", rattachementId: l.id, dossierId });
  dlgDeplacer.close();
  aDeplacer = null;
  await afficherContenu();
}

clQ.addEventListener("input", afficherChoixDeplacer);
clQ.addEventListener("keydown", (ev) => {
  // Entrée : premier dossier de la liste.
  if (ev.key !== "Enter") return;
  ev.preventDefault();
  (clListe.querySelector("button") as HTMLButtonElement | null)?.click();
});
document.getElementById("cl-annuler")?.addEventListener("click", () => dlgDeplacer.close());
document.getElementById("cl-nouveau")?.addEventListener("click", () => {
  const l = aDeplacer;
  if (!l) return;
  const nom = clQ.value.trim();
  dlgDeplacer.close();
  ouvrirNouveau({
    domaineId: l.domaineId,
    nom,
    apres: (d) => envoyer({ type: "deplacer", rattachementId: l.id, dossierId: d.id }),
  });
});
dlgDeplacer.addEventListener("close", () => (aDeplacer = null));

// ---------------------------------------------------------------------------
// Formulaire « Domaine » (création et modification)
// ---------------------------------------------------------------------------

const PALETTE = [
  { couleur: "#1d6fd8", nom: "Bleu" },
  { couleur: "#c2410c", nom: "Orange" },
  { couleur: "#7c3aed", nom: "Violet" },
  { couleur: "#15803d", nom: "Vert" },
  { couleur: "#be123c", nom: "Framboise" },
  { couleur: "#0e7490", nom: "Bleu canard" },
  { couleur: "#a16207", nom: "Ocre" },
  { couleur: "#4b5563", nom: "Gris" },
];
const TYPES_CHAMP: { id: ChampPropre["type"]; label: string }[] = [
  { id: "texte", label: "Texte" },
  { id: "date", label: "Date" },
  { id: "choix", label: "Liste" },
];

/** Un champ en cours d'édition ; `options` : une par ligne. */
interface ChampEdite {
  id?: string;
  label: string;
  type: ChampPropre["type"];
  options: string;
}

const dlgDomaine = document.getElementById("dlg-domaine") as HTMLDialogElement;
const dmTitre = document.getElementById("dm-titre") as HTMLElement;
const dmNom = document.getElementById("dm-nom") as HTMLInputElement;
const dmCouleurs = document.getElementById("dm-couleurs") as HTMLElement;
const dmChampsListe = document.getElementById("dm-champs") as HTMLOListElement;
const dmErreur = document.getElementById("dm-erreur") as HTMLElement;
const dmValider = document.getElementById("dm-valider") as HTMLButtonElement;

let dmDomaine: Domaine | null = null;
let dmCouleur = PALETTE[0].couleur;
let dmChamps: ChampEdite[] = [];

function ouvrirDomaine(dom?: Domaine): void {
  dmDomaine = dom ?? null;
  dmTitre.textContent = dom ? `Modifier le domaine « ${dom.nom} »` : "Nouveau domaine";
  dmValider.textContent = dom ? "Enregistrer" : "Créer le domaine";
  dmNom.value = dom?.nom ?? "";
  // Nouvelle couleur par défaut : la première de la palette pas encore prise.
  const prises = new Set(donnees.domaines.map((d) => d.couleur.toLowerCase()));
  dmCouleur = dom?.couleur.toLowerCase() ?? (PALETTE.find((p) => !prises.has(p.couleur)) ?? PALETTE[0]).couleur;
  dmChamps = (dom?.champs ?? [])
    .filter((c) => !c.masque)
    .map((c) => ({ id: c.id, label: c.label, type: c.type, options: (c.options ?? []).join("\n") }));
  dmErreur.hidden = true;
  afficherPalette();
  afficherChampsDomaine();
  dlgDomaine.showModal();
  dmNom.focus();
}

function afficherPalette(): void {
  const couleurs = [...PALETTE];
  // Couleur actuelle hors palette (domaine ancien) : on la garde proposée.
  if (!couleurs.some((p) => p.couleur === dmCouleur)) couleurs.push({ couleur: dmCouleur, nom: "Couleur actuelle" });
  dmCouleurs.replaceChildren(
    ...couleurs.map((p) => {
      const lab = el("label", "nuance");
      lab.title = p.nom;
      const radio = el("input");
      radio.type = "radio";
      radio.name = "dm-couleur";
      radio.value = p.couleur;
      radio.checked = p.couleur === dmCouleur;
      radio.setAttribute("aria-label", p.nom);
      radio.addEventListener("change", () => (dmCouleur = p.couleur));
      const carre = el("span", "nuance-carre");
      carre.style.background = p.couleur;
      lab.append(radio, carre);
      return lab;
    }),
  );
}

function afficherChampsDomaine(): void {
  if (!dmChamps.length) {
    dmChampsListe.replaceChildren(el("li", "vide", "Aucun champ : les fiches n'auront que les notes et les conversations."));
    return;
  }
  dmChampsListe.replaceChildren(
    ...dmChamps.map((c, i) => {
      const li = el("li", "champ-edit");

      const monter = el("button", "deplier", "↑");
      monter.type = "button";
      monter.disabled = i === 0;
      monter.setAttribute("aria-label", `Monter « ${c.label || "champ"} »`);
      monter.addEventListener("click", () => deplacerChamp(i, -1));
      const descendre = el("button", "deplier", "↓");
      descendre.type = "button";
      descendre.disabled = i === dmChamps.length - 1;
      descendre.setAttribute("aria-label", `Descendre « ${c.label || "champ"} »`);
      descendre.addEventListener("click", () => deplacerChamp(i, 1));

      const label = el("input");
      label.value = c.label;
      label.placeholder = "Libellé (ex. Établissement)";
      label.setAttribute("aria-label", "Libellé du champ");
      label.addEventListener("input", () => (c.label = label.value));

      // Règle : un champ déjà enregistré garde son type et ne se retire pas.
      const existant = !!dmDomaine && !!c.id;
      const type = el("select");
      type.disabled = existant;
      if (existant) type.title = "Le type d'un champ existant ne change pas";
      type.setAttribute("aria-label", "Type du champ");
      for (const t of TYPES_CHAMP) type.append(new Option(t.label, t.id, false, t.id === c.type));
      type.addEventListener("change", () => {
        c.type = type.value as ChampPropre["type"];
        afficherChampsDomaine();
      });

      const retirer = el("button", "retirer", "×");
      retirer.type = "button";
      retirer.setAttribute("aria-label", `Retirer « ${c.label || "champ"} »`);
      retirer.addEventListener("click", () => {
        dmChamps.splice(i, 1);
        afficherChampsDomaine();
      });

      const ligne = el("div", "champ-edit-ligne");
      ligne.append(monter, descendre, label, type);
      if (!existant) ligne.append(retirer);
      else ligne.append(el("span", "retirer-place"));
      li.append(ligne);

      if (c.type === "choix") {
        const options = el("textarea", "notes");
        options.rows = 3;
        options.value = c.options;
        options.placeholder = "Une option par ligne";
        options.setAttribute("aria-label", `Options de « ${c.label || "champ"} »`);
        options.addEventListener("input", () => (c.options = options.value));
        li.append(options);
      }
      return li;
    }),
  );
}

function deplacerChamp(i: number, sens: -1 | 1): void {
  const j = i + sens;
  if (j < 0 || j >= dmChamps.length) return;
  [dmChamps[i], dmChamps[j]] = [dmChamps[j], dmChamps[i]];
  afficherChampsDomaine();
  // Garder le focus sur le même bouton, sur la ligne déplacée.
  const boutons = dmChampsListe.children[j]?.querySelectorAll("button");
  (boutons?.[sens < 0 ? 0 : 1] as HTMLButtonElement | undefined)?.focus();
}

document.getElementById("dm-ajouter")?.addEventListener("click", () => {
  dmChamps.push({ label: "", type: "texte", options: "" });
  afficherChampsDomaine();
  (dmChampsListe.lastElementChild?.querySelector("input") as HTMLInputElement | null)?.focus();
});
document.getElementById("dm-annuler")?.addEventListener("click", () => dlgDomaine.close());

(document.getElementById("form-domaine") as HTMLFormElement).addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const saisi: DomaineSaisi = {
    nom: dmNom.value,
    couleur: dmCouleur,
    champs: dmChamps
      // Une ligne laissée vide (ajoutée par erreur) est ignorée.
      .filter((c) => c.label.trim() || c.id)
      .map((c) => ({
        ...(c.id ? { id: c.id } : {}),
        label: c.label,
        type: c.type,
        ...(c.type === "choix" ? { options: c.options.split("\n") } : {}),
      })),
  };
  try {
    const dom = await envoyer<Domaine>(
      dmDomaine
        ? { type: "modifierDomaine", domaineId: dmDomaine.id, domaine: saisi }
        : { type: "creerDomaine", domaine: saisi },
    );
    dlgDomaine.close();
    await charger();
    choisir(DOMAINE + dom.id);
  } catch (e) {
    // Les erreurs de validation de l'arrière-plan sont rédigées pour l'utilisateur.
    dmErreur.textContent = e instanceof Error ? e.message : "Enregistrement impossible : voir la console.";
    dmErreur.hidden = false;
    console.error(e);
  }
});

// ---------------------------------------------------------------------------
// Suppressions
// ---------------------------------------------------------------------------

async function supprimerDossier(d: Dossier, nbConversations: number): Promise<void> {
  const dom = donnees.domaines.find((x) => x.id === d.domaineId);
  const champsRemplis = Object.values(d.valeurs).filter((v) => v.trim()).length;
  const perdus = [
    champsRemplis ? `${champsRemplis} champ(s) rempli(s)` : "",
    d.notes.trim() ? "les notes" : "",
  ].filter(Boolean);
  const message = [
    `Supprimer le dossier « ${d.nom} » ?`,
    nbConversations
      ? `Ses ${nbConversations} conversation(s) passeront dans « à attribuer » de ${dom?.nom ?? "son domaine"}, avec leur état.`
      : "Il n'a aucune conversation.",
    perdus.length ? `Seront perdus : ${perdus.join(" et ")}.` : "",
    "Les mails ne sont pas modifiés.",
  ]
    .filter(Boolean)
    .join("\n\n");
  if (!confirm(message)) return;
  await envoyer({ type: "supprimerDossier", dossierId: d.id });
  await charger();
  choisir(DOMAINE + d.domaineId);
}

const dlgSupprDomaine = document.getElementById("dlg-suppr-domaine") as HTMLDialogElement;
const sdBilan = document.getElementById("sd-bilan") as HTMLElement;
const sdConsigne = document.getElementById("sd-consigne") as HTMLElement;
const sdNom = document.getElementById("sd-nom") as HTMLInputElement;
const sdValider = document.getElementById("sd-valider") as HTMLButtonElement;
let domaineASupprimer: Domaine | null = null;

function ouvrirSuppressionDomaine(dom: Domaine, resume: ResumeDossier[], nbAAttribuer: number): void {
  domaineASupprimer = dom;
  const nbDossiers = resume.length;
  const nbConversations = resume.reduce((n, r) => n + r.total, 0) + nbAAttribuer;
  sdBilan.textContent =
    `« ${dom.nom} » et tout ce qu'il contient seront supprimés : ` +
    `${nbDossiers} dossier(s) avec leurs champs et leurs notes, ` +
    `et ${nbConversations} rattachement(s) de conversations.`;
  sdConsigne.textContent = `Pour confirmer, tapez le nom du domaine : ${dom.nom}`;
  sdNom.value = "";
  sdValider.disabled = true;
  dlgSupprDomaine.showModal();
  sdNom.focus();
}

sdNom.addEventListener("input", () => {
  sdValider.disabled = sdNom.value.trim() !== domaineASupprimer?.nom;
});
document.getElementById("sd-annuler")?.addEventListener("click", () => dlgSupprDomaine.close());
(document.getElementById("form-suppr-domaine") as HTMLFormElement).addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const dom = domaineASupprimer;
  if (!dom || sdNom.value.trim() !== dom.nom) return;
  try {
    await envoyer({ type: "supprimerDomaine", domaineId: dom.id });
    dlgSupprDomaine.close();
    await charger();
    choisir("aujourdhui");
  } catch (e) {
    sdBilan.textContent = "Suppression impossible : voir la console.";
    console.error(e);
  }
});

// Options (délai de relance, sauvegarde) : page à part.
document.getElementById("options")?.addEventListener("click", () => void messenger.runtime.openOptionsPage());

// Fiche demandée depuis le bandeau d'un mail.
async function afficherFicheDemandee(): Promise<void> {
  const id = await envoyer<string | null>({ type: "prendreFicheDemandee" });
  if (!id) return;
  if (!donnees.dossiers.some((d) => d.id === id)) await charger();
  choisir(id);
}

// Ne répond qu'à ses propres avis : les requêtes de la popup passent aussi par ici,
// et c'est l'arrière-plan qui doit y répondre (renvoyer undefined = ne pas répondre).
messenger.runtime.onMessage.addListener((m: Avis) => {
  if (m?.type === "avis:ficheDemandee") void afficherFicheDemandee().catch(erreur);
  return undefined;
});

charger().then(afficherFicheDemandee).catch(erreur);

