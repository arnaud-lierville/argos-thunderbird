// Vue « Depuis vos dossiers Thunderbird » de l'onglet (1.6), en deux colonnes :
// - à gauche, ce qui vient de Thunderbird : l'arborescence des comptes ; un clic choisit un dossier,
//   qui est lu aussitôt (mails, fils) et reçoit une destination proposée, modifiable (menu) ;
// - à droite, ce que ça donne dans Argos : les domaines et dossiers qui recevront des fils,
//   mis à jour à chaque choix (dossiers à créer en pointillés).
// Création à la volée : un nouveau dossier (créé au rattachement) ou un nouveau domaine (créé tout de suite).
// Calculs dans dossiers-thunderbird.ts, lecture de Thunderbird dans background.ts.

import { envoyer, type Avis, type DomainesEtDossiers } from "./messages";
import type { AnalyseTb, BilanImportTb, CibleTb, ChoixTb, CompteTb, CorrespondanceAffichee, LigneAnalyseTb, NoeudTb } from "./dossiers-thunderbird";
import { JOURS_FAIT_IMPORT } from "./dossiers-thunderbird";
import { afficherDomaineRapide } from "./domaine-rapide";
import { icone, type NomIcone } from "./icones";
import { marqueDomaine } from "./icones-domaines";
import { messageErreur } from "./retours";
import { toast } from "./toast";
import { confirmer } from "./ui";
import type { Domaine, Dossier } from "./types";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

function bouton(cls: string, txt = "", ic?: NomIcone): HTMLButtonElement {
  const b = el("button", cls);
  b.type = "button";
  if (ic) b.append(icone(ic, 14));
  if (txt) b.append(document.createTextNode(txt));
  return b;
}

const nb = (n: number) => n.toLocaleString("fr-FR");
const pluriel = (n: number, mot: string, pl = `${mot}s`) => `${nb(n)} ${n > 1 ? pl : mot}`;

function garderEveille(): () => void {
  const garde = setInterval(() => void envoyer({ type: "garderEveille" }).catch(() => {}), 10_000);
  return () => clearInterval(garde);
}

// ---------------------------------------------------------------------------
// État de la vue, gardé d'un affichage à l'autre
// ---------------------------------------------------------------------------

const PERIODES = [
  { id: "3", libelle: "3 mois", mois: 3 },
  { id: "6", libelle: "6 mois", mois: 6 },
  { id: "12", libelle: "12 mois", mois: 12 },
  { id: "24", libelle: "2 ans", mois: 24 },
  { id: "tout", libelle: "Tout", mois: 0 },
] as const;
type Periode = (typeof PERIODES)[number]["id"];

let comptes: CompteTb[] | null = null;
/** Compte affiché à gauche (clé), vide : tous ; retenu d'une ouverture à l'autre. */
const CLE_FILTRE_COMPTE = "argos.compteDossiersTb";
let filtreCompte = localStorage.getItem(CLE_FILTRE_COMPTE) ?? "";
const choisis = new Set<string>();
const replies = new Set<string>();
let periode: Periode = "12";
/** Lecture de chaque dossier choisi, pour la période en cours. */
const analyses = new Map<string, LigneAnalyseTb>();
const erreurs = new Map<string, string>();
const enLecture = new Set<string>();
let file: string[] = [];
let lectureActive = false;
/** Destinations choisies à la main (sinon : la proposition). */
const cibles = new Map<string, CibleTb>();
let occupe = false;
let avancement = "";

/** Vue affichée (conteneur et actions), pour redessiner après une lecture. */
let vue: { contenu: HTMLElement; a: ActionsVueTb; gauche: HTMLElement; droite: HTMLElement; bas: HTMLElement } | null = null;

messenger.runtime.onMessage.addListener((m: Avis) => {
  if (m?.type === "avis:progressionTb" && m.etape === "import" && occupe && vue) {
    avancement = m.total ? `Rattachement : ${nb(m.fait)} / ${pluriel(m.total, "mail")}…` : "Rattachement…";
    dessinerBas();
  }
  return undefined;
});

function depuisDe(p: Periode): string {
  const mois = PERIODES.find((x) => x.id === p)!.mois;
  if (!mois) return "";
  const d = new Date();
  d.setMonth(d.getMonth() - mois);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface ActionsVueTb {
  donnees: () => DomainesEtDossiers;
  /** Relit domaines et dossiers (après la création d'un domaine), redessine l'arbre. */
  relire: () => Promise<void>;
  /** Après un rattachement ou une annulation : tout est relu et redessiné. */
  apres: () => Promise<void>;
  ouvrirOptions: () => void;
  estAJour: () => boolean;
}

// ---------------------------------------------------------------------------
// Destinations
// ---------------------------------------------------------------------------

/** Destination en vigueur : choisie à la main, sinon proposée ; undefined si rien n'est encore lu ou décidé. */
function cibleDe(cle: string): CibleTb | undefined {
  const c = cibles.get(cle) ?? analyses.get(cle)?.proposition.cible;
  if (!c || (c.type === "nouveau" && !c.domaineId)) return undefined;
  return c;
}

const cleCible = (c: CibleTb) =>
  c.type === "dossier" ? `d:${c.dossierId}` : c.type === "general" ? `g:${c.domaineId}` : c.type === "nouveau" ? `n:${c.domaineId}:${c.nom.trim()}` : "ignorer";

function domaineDeCible(c: CibleTb, d: DomainesEtDossiers): Domaine | undefined {
  if (c.type === "dossier") {
    const x = d.dossiers.find((y) => y.id === c.dossierId);
    return x ? d.domaines.find((y) => y.id === x.domaineId) : undefined;
  }
  return c.type === "ignorer" ? undefined : d.domaines.find((y) => y.id === c.domaineId);
}

function nomDeCible(c: CibleTb, d: DomainesEtDossiers): string {
  if (c.type === "dossier") return d.dossiers.find((y) => y.id === c.dossierId)?.nom ?? "dossier supprimé";
  if (c.type === "general") return "à attribuer plus tard";
  if (c.type === "nouveau") return c.nom.trim() || "nouveau dossier";
  return "ne pas rattacher";
}

/** Fils qui arriveront vraiment (ceux déjà suivis y sont déjà, ou ailleurs). */
const filsNouveaux = (l: LigneAnalyseTb) => Math.max(0, l.fils - l.dejaSuivis);

/** Noeuds du compte qui sont sous `i` (ses descendants). */
function descendants(c: CompteTb, i: number): NoeudTb[] {
  const res: NoeudTb[] = [];
  for (let j = i + 1; j < c.noeuds.length && c.noeuds[j].profondeur > c.noeuds[i].profondeur; j++) res.push(c.noeuds[j]);
  return res;
}

const tousLesNoeuds = () => (comptes ?? []).flatMap((c) => c.noeuds);
const nomTb = (cle: string) => tousLesNoeuds().find((n) => n.cle === cle)?.nom ?? cle;

// ---------------------------------------------------------------------------
// Lecture des dossiers choisis (au fil des choix, quelques-uns à la fois)
// ---------------------------------------------------------------------------

function lire(cles: string[]): void {
  for (const c of cles) if (!analyses.has(c) && !enLecture.has(c) && !file.includes(c)) file.push(c);
  void viderFile();
}

async function viderFile(): Promise<void> {
  if (lectureActive) return;
  lectureActive = true;
  const arreter = garderEveille();
  try {
    while (file.length) {
      const lot = file.splice(0, 4).filter((c) => choisis.has(c));
      if (!lot.length) continue;
      const p = periode;
      for (const c of lot) enLecture.add(c);
      redessiner();
      try {
        const res = await envoyer<AnalyseTb>({ type: "analyserDossiersTb", cles: lot, depuis: depuisDe(p) });
        if (p === periode) for (const l of res.lignes) analyses.set(l.dossier.cle, l);
      } catch (e) {
        if (p === periode) for (const c of lot) erreurs.set(c, e instanceof Error ? e.message : String(e));
      } finally {
        for (const c of lot) enLecture.delete(c);
      }
      redessiner();
    }
  } finally {
    arreter();
    lectureActive = false;
  }
}

// ---------------------------------------------------------------------------
// Affichage
// ---------------------------------------------------------------------------

export async function afficherDossiersTb(contenu: HTMLElement, a: ActionsVueTb): Promise<void> {
  fermerMenu();
  const tete = el("header", "tb-tete");
  tete.append(
    el("h1", "", "Depuis vos dossiers Thunderbird"),
    el(
      "p",
      "aide",
      "À gauche, vos dossiers Thunderbird : choisissez ceux où vous rangez vos mails. À droite, ce que ça donne dans Argos. " +
        "Les fils y sont rattachés, puis chaque mail rangé dans ces dossiers (à la main ou par un filtre) suit. Les mails ne sont jamais déplacés ni modifiés.",
    ),
  );
  const periodes = el("div", "tb-periodes");
  periodes.setAttribute("role", "radiogroup");
  periodes.setAttribute("aria-label", "Mails pris en compte");
  periodes.append(el("span", "tb-periodes-titre", "Mails des"));
  for (const p of PERIODES) {
    const b = bouton(`tb-segment${p.id === periode ? " actif" : ""}`, p.libelle);
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(p.id === periode));
    b.addEventListener("click", () => {
      if (p.id === periode || occupe) return;
      periode = p.id;
      for (const x of periodes.querySelectorAll(".tb-segment")) {
        x.classList.toggle("actif", x === b);
        x.setAttribute("aria-checked", String(x === b));
      }
      analyses.clear();
      erreurs.clear();
      file = [];
      lire([...choisis]);
      redessiner();
    });
    periodes.append(b);
  }
  tete.append(periodes);

  const colonnes = el("div", "tb-colonnes");
  const gauche = el("section", "tb-colonne tb-thunderbird");
  gauche.setAttribute("aria-label", "Thunderbird : vos dossiers");
  const fleche = el("div", "tb-separateur");
  fleche.setAttribute("aria-hidden", "true");
  fleche.append(icone("fleche", 20));
  const droite = el("section", "tb-colonne tb-argos");
  droite.setAttribute("aria-label", "Argos : après rattachement");
  colonnes.append(gauche, fleche, droite);
  const bas = el("div", "tb-bas");
  contenu.replaceChildren(tete, colonnes, bas);
  vue = { contenu, a, gauche, droite, bas };

  if (!comptes) {
    gauche.replaceChildren(enTeteColonne("boite", "Thunderbird", "vos dossiers"), el("p", "vide", "Lecture des dossiers de Thunderbird…"));
    try {
      comptes = await envoyer<CompteTb[]>({ type: "arborescenceTb" });
    } catch (e) {
      gauche.append(messageErreur("Les dossiers de Thunderbird n'ont pas pu être lus.", e));
      return;
    }
    if (!a.estAJour() || vue?.contenu !== contenu) return;
  }
  redessiner();
}

function redessiner(): void {
  if (!vue?.contenu.isConnected) return;
  // Le focus revient sur le même élément après le redessin (clavier).
  const focus = (document.activeElement as HTMLElement | null)?.dataset?.focus;
  dessinerGauche();
  dessinerDroite();
  dessinerBas();
  if (focus) vue.contenu.querySelector<HTMLElement>(`[data-focus="${CSS.escape(focus)}"]`)?.focus();
}

function enTeteColonne(ic: NomIcone, titre: string, sous: string): HTMLElement {
  const h = el("h2", "tb-colonne-titre");
  h.append(icone(ic, 18), el("span", "", titre), el("span", "tb-colonne-sous", sous));
  return h;
}

/** Colonne de gauche : l'arborescence des comptes. */
function dessinerGauche(): void {
  const { gauche, a } = vue!;
  const d = a.donnees();
  const elements: HTMLElement[] = [enTeteColonne("boite", "Thunderbird", "vos dossiers")];
  if (!comptes?.length) elements.push(el("p", "vide", "Aucun dossier de rangement trouvé dans Thunderbird."));
  if (filtreCompte && !comptes?.some((c) => c.cle === filtreCompte)) filtreCompte = "";
  if ((comptes?.length ?? 0) > 1) {
    const puces = el("div", "tb-puces tb-filtre-comptes");
    puces.setAttribute("role", "radiogroup");
    puces.setAttribute("aria-label", "Compte affiché");
    const pris = (cle: string) => [...choisis].filter((k) => comptes!.find((c) => c.cle === cle)?.noeuds.some((n) => n.cle === k)).length;
    for (const [cle, nom] of [["", "Tous les comptes"], ...comptes!.map((c) => [c.cle, c.nom])]) {
      const n = cle ? pris(cle) : 0;
      const b = bouton(`tb-puce${cle === filtreCompte ? " actif" : ""}`, n ? `${nom} (${n})` : nom);
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(cle === filtreCompte));
      b.dataset.focus = `compte:${cle}`;
      b.addEventListener("click", () => {
        filtreCompte = cle;
        localStorage.setItem(CLE_FILTRE_COMPTE, cle);
        redessiner();
      });
      puces.append(b);
    }
    elements.push(puces);
  }
  for (const c of (comptes ?? []).filter((x) => !filtreCompte || x.cle === filtreCompte)) {
    elements.push(el("h3", "tb-compte", c.nom));
    if (!c.noeuds.some((n) => n.choisissable)) {
      elements.push(el("p", "tb-note", "Aucun dossier de rangement dans ce compte : ses mails passent par « À classer »."));
      continue;
    }
    const ul = el("ul", "tb-arbre");
    let masqueSous = -1; // profondeur sous laquelle les noeuds sont repliés
    c.noeuds.forEach((n, i) => {
      if (masqueSous >= 0 && n.profondeur > masqueSous) return;
      masqueSous = -1;
      const enfants = descendants(c, i);
      const replie = replies.has(n.cle);
      if (replie) masqueSous = n.profondeur;
      const choisi = choisis.has(n.cle);
      const li = el("li", `tb-noeud${choisi ? " choisi" : ""}`);
      li.style.setProperty("--prof", String(n.profondeur));
      li.dataset.cle = n.cle;

      if (enfants.length) {
        const r = bouton("tb-replier", "", replie ? "droite" : "bas");
        r.setAttribute("aria-expanded", String(!replie));
        r.setAttribute("aria-label", `${replie ? "Déplier" : "Replier"} ${n.nom}`);
        r.dataset.focus = `replier:${n.cle}`;
        r.addEventListener("click", () => {
          if (replie) replies.delete(n.cle);
          else replies.add(n.cle);
          redessiner();
        });
        li.append(r);
      } else li.append(el("span", "tb-replier vide-replier"));

      if (!n.choisissable) {
        const t = el("span", "tb-choix inactif");
        t.append(icone("boite", 14), el("span", "tb-nom", n.nom), el("span", "tb-note", "dans À classer"));
        li.append(t);
        ul.append(li);
        return;
      }
      const b = bouton("tb-choix");
      b.setAttribute("role", "checkbox");
      b.setAttribute("aria-checked", String(choisi));
      b.dataset.focus = `choix:${n.cle}`;
      b.title = choisi ? "Ne plus prendre ce dossier" : enfants.length ? "Prendre ce dossier et ses sous-dossiers" : "Prendre ce dossier";
      const nomNoeud = el("span", "tb-nom", n.nom);
      nomNoeud.title = n.chemin.replace(/^\//, "").split("/").join(" / ");
      b.append(el("span", "tb-rond"), icone("dossier", 14), nomNoeud);
      b.addEventListener("click", () => {
        const cles = [n, ...enfants].filter((x) => x.choisissable).map((x) => x.cle);
        if (choisi) for (const k of cles) choisis.delete(k);
        else {
          for (const k of cles) choisis.add(k);
          lire(cles);
        }
        redessiner();
      });
      li.append(b);
      if (n.associeA && !choisi) {
        const general = d.domaines.find((x) => x.dossierGeneralId === n.associeA);
        const nom = general ? `${general.nom} (à attribuer plus tard)` : (d.dossiers.find((x) => x.id === n.associeA)?.nom ?? "un dossier");
        li.append(el("span", "tb-note", `déjà associé à ${nom}`));
      }
      if (choisi) li.append(infoChoisi(n.cle));
      ul.append(li);
    });
    elements.push(ul);
  }
  if (choisis.size) {
    const legende = el("p", "tb-legende");
    const marque = (cls: string, texte: string) => {
      const x = el("span");
      x.append(el("span", `tb-force ${cls}`), document.createTextNode(texte));
      return x;
    };
    legende.append(marque("sure", "proposé, sûr"), marque("probable", "proposé, à vérifier"), el("span", "", "Un clic sur la destination la change."));
    elements.push(legende);
  }
  gauche.replaceChildren(...elements);
}

/** Sous un dossier choisi : ses chiffres et sa destination (pastille qui ouvre le menu). */
function infoChoisi(cle: string): HTMLElement {
  const d = vue!.a.donnees();
  const zone = el("div", "tb-info");
  const l = analyses.get(cle);
  if (enLecture.has(cle) || (!l && !erreurs.has(cle))) {
    zone.append(el("span", "tb-chiffres", "Lecture…"));
    return zone;
  }
  if (erreurs.has(cle) || l?.erreur) {
    zone.append(el("span", "tb-chiffres erreur", `Lecture impossible : ${erreurs.get(cle) ?? l?.erreur}`));
    return zone;
  }
  const ligne = l!;
  const details = [pluriel(ligne.mails, "mail"), pluriel(ligne.fils, "fil")];
  if (ligne.dejaSuivis) details.push(`${ligne.dejaSuivis} déjà suivi${ligne.dejaSuivis > 1 ? "s" : ""}`);
  zone.append(el("span", "tb-chiffres", details.join(" · ")));

  const c = cibleDe(cle);
  const propose = !cibles.has(cle) && !!c;
  const pastille = bouton(`tb-destination${c ? "" : " a-choisir"}${c?.type === "nouveau" ? " nouveau" : ""}`);
  pastille.dataset.focus = `dest:${cle}`;
  pastille.setAttribute("aria-haspopup", "dialog");
  pastille.append(icone("fleche", 14));
  if (!c) pastille.append(el("span", "", "Choisir où le ranger…"));
  else if (c.type === "ignorer") pastille.append(el("span", "", "Ne pas rattacher"));
  else {
    const dom = domaineDeCible(c, d);
    if (dom) pastille.append(marqueDomaine(dom, 12));
    if (c.type === "general") pastille.append(el("span", "", `${dom?.nom ?? ""} · à attribuer plus tard`));
    else pastille.append(el("span", "", nomDeCible(c, d)));
    if (c.type === "nouveau") pastille.append(el("span", "tb-marque-nouveau", "nouveau"));
  }
  if (propose && ligne.proposition.force !== "aucune") {
    const f = el("span", `tb-force ${ligne.proposition.force}`);
    f.setAttribute("aria-label", ligne.proposition.force === "sure" ? "proposition sûre" : "proposition à vérifier");
    pastille.append(f);
    pastille.title = `${ligne.proposition.force === "sure" ? "Proposé (sûr)" : "Proposé (à vérifier)"} : ${ligne.proposition.raison}. Cliquez pour changer.`;
  } else pastille.title = "Changer la destination";
  pastille.addEventListener("click", () => ouvrirMenu(cle, pastille));
  pastille.addEventListener("mouseenter", () => lier(cle, true));
  pastille.addEventListener("mouseleave", () => lier(cle, false));
  zone.append(pastille);
  return zone;
}

/** Survol : la source à gauche et sa destination à droite sont surlignées ensemble. */
function lier(cle: string, oui: boolean): void {
  if (!vue) return;
  vue.gauche.querySelector(`.tb-noeud[data-cle="${CSS.escape(cle)}"]`)?.classList.toggle("lie", oui);
  for (const x of vue.droite.querySelectorAll<HTMLElement>(".tb-dest")) if (x.dataset.sources?.split("\n").includes(cle)) x.classList.toggle("lie", oui);
}

/** Colonne de droite : les domaines d'Argos, avec les dossiers qui recevront des fils. */
function dessinerDroite(): void {
  const { droite, a } = vue!;
  const d = a.donnees();
  const elements: HTMLElement[] = [enTeteColonne("dossier", "Argos", "après rattachement")];

  // Destination → sources (dossiers Thunderbird choisis et lus).
  const parCible = new Map<string, { c: CibleTb; sources: string[] }>();
  for (const cle of choisis) {
    const c = cibleDe(cle);
    if (!c || c.type === "ignorer" || !analyses.has(cle)) continue;
    const k = cleCible(c);
    const x = parCible.get(k) ?? { c, sources: [] };
    x.sources.push(cle);
    parCible.set(k, x);
  }
  const touches = new Set([...parCible.values()].map((x) => domaineDeCible(x.c, d)?.id).filter(Boolean) as string[]);
  if (!parCible.size) {
    elements.push(el("p", "vide tb-vide", choisis.size ? "Choisissez une destination pour les dossiers pris à gauche." : "Prenez des dossiers à gauche : leur place dans Argos s'affiche ici."));
  }
  const generaux = new Set(d.domaines.map((x) => x.dossierGeneralId));
  for (const dom of d.domaines) {
    const bloc = el("section", `tb-domaine${touches.has(dom.id) ? "" : " calme"}`);
    const titre = el("h3", "tb-domaine-titre");
    const visibles = d.dossiers.filter((x) => x.domaineId === dom.id && !generaux.has(x.id) && x.etat !== "archive");
    titre.append(marqueDomaine(dom, 14), el("span", "", dom.nom));
    if (!touches.has(dom.id)) {
      titre.append(el("span", "tb-note", pluriel(visibles.length, "dossier")));
      bloc.append(titre);
      elements.push(bloc);
      continue;
    }
    bloc.append(titre);
    const ul = el("ul", "tb-dests");
    const ici = [...parCible.values()].filter((x) => domaineDeCible(x.c, d)?.id === dom.id);
    // Général d'abord, puis existants, puis nouveaux.
    const rang = (c: CibleTb) => (c.type === "general" ? 0 : c.type === "dossier" ? 1 : 2);
    ici.sort((x, y) => rang(x.c) - rang(y.c) || nomDeCible(x.c, d).localeCompare(nomDeCible(y.c, d), "fr"));
    for (const { c, sources } of ici) ul.append(ligneDestination(c, sources, d));
    const autres = visibles.length - ici.filter((x) => x.c.type === "dossier").length;
    if (autres > 0) ul.append(el("li", "tb-note tb-autres", `et ${pluriel(autres, "autre dossier", "autres dossiers")}, inchangé${autres > 1 ? "s" : ""}`));
    bloc.append(ul);
    elements.push(bloc);
  }
  const nouveauDomaine = bouton("tb-ajout", "Nouveau domaine…", "plus");
  nouveauDomaine.title = "Créer un domaine (créé tout de suite) pour y ranger des dossiers Thunderbird";
  nouveauDomaine.addEventListener("click", () => ouvrirNouveauDomaine(undefined));
  elements.push(nouveauDomaine);
  droite.replaceChildren(...elements);
}

function ligneDestination(c: CibleTb, sources: string[], d: DomainesEtDossiers): HTMLLIElement {
  const li = el("li", `tb-dest${c.type === "nouveau" ? " nouveau" : ""}${c.type === "general" ? " general" : ""}`);
  li.dataset.sources = sources.join("\n");
  const fils = sources.reduce((n, s) => n + filsNouveaux(analyses.get(s)!), 0);
  const tete = el("div", "tb-dest-tete");
  tete.append(icone(c.type === "general" ? "boite" : "dossier", 14));
  if (c.type === "nouveau") {
    const nom = el("span", "tb-dest-nom", nomDeCible(c, d));
    const renommer = bouton("tb-icone", "", "crayon");
    renommer.title = "Renommer le nouveau dossier";
    renommer.setAttribute("aria-label", `Renommer ${c.nom}`);
    renommer.addEventListener("click", () => {
      const saisie = el("input", "tb-saisie");
      saisie.value = c.nom;
      saisie.setAttribute("aria-label", "Nom du nouveau dossier");
      const valider = () => {
        const v = saisie.value.trim();
        if (v && v !== c.nom) for (const s of sources) cibles.set(s, { ...c, nom: v });
        redessiner();
      };
      saisie.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") valider();
        if (ev.key === "Escape") redessiner();
      });
      saisie.addEventListener("blur", valider);
      nom.replaceWith(saisie);
      renommer.remove();
      saisie.focus();
      saisie.select();
    });
    tete.append(nom, el("span", "tb-marque-nouveau", "nouveau"), renommer);
  } else {
    const nom = el("span", "tb-dest-nom", nomDeCible(c, d));
    nom.title = nomDeCible(c, d);
    tete.append(nom);
  }
  tete.append(el("span", "tb-plus", fils ? `+${pluriel(fils, "fil")}` : "rien de nouveau"));
  const origine = el("div", "tb-origine");
  origine.append(document.createTextNode("← "), ...sources.flatMap((s, i) => [...(i ? [document.createTextNode(", ")] : []), el("span", "", nomTb(s))]));
  li.append(tete, origine);
  li.addEventListener("mouseenter", () => sources.forEach((s) => lier(s, true)));
  li.addEventListener("mouseleave", () => sources.forEach((s) => lier(s, false)));
  return li;
}

/** Barre du bas : le résumé en une phrase et « Rattacher ». */
function dessinerBas(): void {
  if (!vue) return;
  const { bas, a } = vue;
  const prets = [...choisis].filter((c) => analyses.has(c) && !analyses.get(c)!.erreur);
  const avecCible = prets.filter((c) => {
    const x = cibleDe(c);
    return x && x.type !== "ignorer";
  });
  const sansCible = prets.filter((c) => !cibleDe(c)).length;
  const dests = new Map(avecCible.map((c) => [cleCible(cibleDe(c)!), cibleDe(c)!]));
  const nouveaux = [...dests.values()].filter((x) => x.type === "nouveau").length;
  const fils = avecCible.reduce((n, c) => n + filsNouveaux(analyses.get(c)!), 0);
  const faits = avecCible.reduce((n, c) => n + analyses.get(c)!.anciens, 0);
  const lecture = enLecture.size + file.length;

  const resume = el("p", "tb-resume");
  if (occupe) resume.textContent = avancement || "Rattachement…";
  else if (!choisis.size) resume.textContent = "Prenez des dossiers à gauche.";
  else {
    const parts = [
      `${pluriel(avecCible.length, "dossier Thunderbird", "dossiers Thunderbird")} → ${pluriel(dests.size - nouveaux, "dossier existant", "dossiers existants")}` +
        (nouveaux ? `, ${pluriel(nouveaux, "nouveau", "nouveaux")}` : ""),
      `${pluriel(fils, "fil")} à rattacher` + (faits ? ` (au plus ${nb(faits)} en « Fait » : dernier mail de plus de ${JOURS_FAIT_IMPORT} jours)` : ""),
    ];
    if (lecture) parts.push(`lecture de ${pluriel(lecture, "dossier")}…`);
    if (sansCible) parts.push(`${pluriel(sansCible, "dossier")} sans destination, laissé${sansCible > 1 ? "s" : ""} de côté`);
    resume.textContent = parts.join(" · ");
  }
  const rattacher = bouton("primaire", "Rattacher");
  rattacher.disabled = occupe || !!lecture || !avecCible.length;
  rattacher.addEventListener("click", () => void lancerRattachement(avecCible));
  const options = bouton("lien", "Associations déjà gardées");
  options.title = "Options → Dossiers Thunderbird";
  options.addEventListener("click", a.ouvrirOptions);
  const boutons = el("div", "tb-bas-boutons");
  boutons.append(options, rattacher);
  bas.replaceChildren(resume, boutons);
}

async function lancerRattachement(cles: string[]): Promise<void> {
  if (!vue) return;
  const a = vue.a;
  const choix: ChoixTb[] = cles.map((cle) => ({ cle, cible: cibleDe(cle) as ChoixTb["cible"] }));
  const fils = cles.reduce((n, c) => n + (analyses.get(c)?.fils ?? 0), 0);
  if (fils > 200 && !(await confirmer(`${pluriel(fils, "fil")} vont être lus et rattachés : cela peut prendre quelques minutes. Continuer ?`, { titre: "Rattacher", ok: "Rattacher" }))) return;
  occupe = true;
  avancement = "";
  redessiner();
  const arreter = garderEveille();
  try {
    const b = await envoyer<BilanImportTb>({ type: "importerDossiersTb", choix, depuis: depuisDe(periode) });
    // Tout repart de zéro : les associations ont changé (« déjà associé »).
    comptes = null;
    choisis.clear();
    analyses.clear();
    cibles.clear();
    erreurs.clear();
    occupe = false;
    await a.apres();
    toast({
      message:
        `${pluriel(b.conversations, "fil rattaché", "fils rattachés")}` +
        (b.faites ? ` (dont ${nb(b.faites)} en « Fait »)` : "") +
        (b.dossiersCrees ? `, ${pluriel(b.dossiersCrees, "dossier créé", "dossiers créés")}` : "") +
        (b.erreurs ? `, ${pluriel(b.erreurs, "erreur")}` : "") +
        `. ${pluriel(b.correspondances, "dossier Thunderbird reste associé", "dossiers Thunderbird restent associés")}.`,
      icone: "coche",
      annulations: [b.annulation],
      apresAnnulation: a.apres,
    });
  } catch (e) {
    occupe = false;
    redessiner();
    vue?.bas.append(messageErreur("Le rattachement n'a pas pu se faire.", e));
  } finally {
    arreter();
  }
}

// ---------------------------------------------------------------------------
// Menu de destination (pas de liste native) : recherche, dossiers par domaine, créations
// ---------------------------------------------------------------------------

let menu: { el: HTMLElement; fermer: () => void } | null = null;

function fermerMenu(): void {
  menu?.fermer();
}

/** Au-delà, un domaine est replié dans le menu (sauf recherche, ou s'il contient la destination choisie). */
const SEUIL_REPLI_MENU = 10;
/** Choix de l'utilisateur dans le menu : domaine → déplié (true) ou replié (false), pour la session. */
const repliMenu = new Map<string, boolean>();

function ouvrirMenu(cle: string, ancre: HTMLElement): void {
  fermerMenu();
  if (!vue) return;
  const d = vue.a.donnees();
  const actuelle = cibleDe(cle);
  const boite = el("div", "tb-menu");
  boite.setAttribute("role", "dialog");
  boite.setAttribute("aria-label", `Où ranger « ${nomTb(cle)} » dans Argos`);
  const fermer = () => {
    boite.remove();
    document.removeEventListener("mousedown", dehors, true);
    document.removeEventListener("keydown", touche, true);
    window.removeEventListener("resize", replacer);
    if (menu?.el === boite) menu = null;
    ancre.isConnected ? ancre.focus() : vue?.contenu.querySelector<HTMLElement>(`[data-focus="${CSS.escape(`dest:${cle}`)}"]`)?.focus();
  };
  const dehors = (ev: MouseEvent) => {
    if (!boite.contains(ev.target as Node) && ev.target !== ancre) fermer();
  };
  const touche = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      fermer();
    }
  };
  // Fenêtre redimensionnée : le menu suit sa pastille (ou se ferme si elle a été redessinée).
  const replacer = () => (ancre.isConnected ? placer(boite, ancre) : fermer());
  const choisir = (c: CibleTb) => {
    cibles.set(cle, c);
    fermer();
    redessiner();
  };

  const recherche = el("input", "tb-saisie");
  recherche.type = "search";
  recherche.placeholder = "Rechercher un dossier…";
  recherche.setAttribute("aria-label", "Rechercher un dossier");
  const liste = el("ul", "tb-menu-liste");
  const generaux = new Set(d.domaines.map((x) => x.dossierGeneralId));
  const sans = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const item = (contenu: Node[], c: CibleTb, cls = "") => {
    const li = el("li");
    const b = bouton(`tb-menu-item ${cls}${actuelle && cleCible(actuelle) === cleCible(c) ? " actuel" : ""}`);
    b.append(...contenu);
    b.addEventListener("click", () => choisir(c));
    li.append(b);
    return li;
  };
  const remplir = () => {
    const t = sans(recherche.value.trim());
    const res: HTMLElement[] = [];
    for (const dom of d.domaines) {
      const dossiers = d.dossiers
        .filter((x) => x.domaineId === dom.id && !generaux.has(x.id) && x.etat !== "archive" && (!t || sans(x.nom).includes(t) || sans(dom.nom).includes(t)))
        .sort((x, y) => x.nom.localeCompare(y.nom, "fr"));
      const domaineVu = !t || sans(dom.nom).includes(t);
      if (!dossiers.length && !domaineVu) continue;
      // Grand domaine replié sans recherche, sauf s'il contient la destination actuelle ; flèche pour basculer.
      const grand = !t && dossiers.length > SEUIL_REPLI_MENU;
      const contientActuelle = !!actuelle && domaineDeCible(actuelle, d)?.id === dom.id;
      const ouvert = !grand || (repliMenu.get(dom.id) ?? contientActuelle);
      const g = el("li", "tb-menu-groupe");
      if (grand) {
        const b = bouton("tb-menu-groupe-bouton");
        b.setAttribute("aria-expanded", String(ouvert));
        b.append(icone(ouvert ? "bas" : "droite", 12), marqueDomaine(dom, 12), el("span", "", dom.nom), el("span", "tb-menu-compte", `${dossiers.length} dossiers`));
        b.addEventListener("click", () => {
          repliMenu.set(dom.id, !ouvert);
          remplir();
          liste.querySelector<HTMLElement>(`[data-domaine="${CSS.escape(dom.id)}"]`)?.focus();
        });
        b.dataset.domaine = dom.id;
        g.append(b);
      } else g.append(marqueDomaine(dom, 12), el("span", "", dom.nom));
      res.push(g);
      if (!ouvert) continue;
      if (domaineVu) res.push(item([icone("boite", 14), el("span", "", "À attribuer plus tard")], { type: "general", domaineId: dom.id }, "secondaire-item"));
      for (const x of dossiers) res.push(item([icone("dossier", 14), el("span", "", x.etat === "clos" ? `${x.nom} (clos)` : x.nom)], { type: "dossier", dossierId: x.id }));
    }
    if (!res.length) res.push(el("li", "tb-note", "Aucun dossier ne correspond : créez-le ci-dessous."));
    liste.replaceChildren(...res);
  };
  recherche.addEventListener("input", remplir);
  remplir();

  const actions = el("div", "tb-menu-actions");
  const nouveauDossier = bouton("tb-ajout", "Nouveau dossier…", "plus");
  nouveauDossier.addEventListener("click", () => formulaireNouveauDossier(boite, cle, recherche.value.trim(), choisir));
  const nouveauDomaine = bouton("tb-ajout", "Nouveau domaine…", "plus");
  nouveauDomaine.addEventListener("click", () => {
    fermer();
    ouvrirNouveauDomaine(cle);
  });
  const ignorer = bouton("tb-ajout discret", "Ne pas rattacher", "x");
  ignorer.addEventListener("click", () => choisir({ type: "ignorer" }));
  actions.append(nouveauDossier, nouveauDomaine, ignorer);
  boite.append(recherche, liste, actions);

  document.body.append(boite);
  placer(boite, ancre);
  menu = { el: boite, fermer };
  document.addEventListener("mousedown", dehors, true);
  document.addEventListener("keydown", touche, true);
  window.addEventListener("resize", replacer);
  recherche.focus();
}

/** Sous l'ancre (ou au-dessus s'il n'y a pas la place), dans la fenêtre. */
function placer(boite: HTMLElement, ancre: HTMLElement): void {
  const r = ancre.getBoundingClientRect();
  const h = boite.offsetHeight;
  const w = boite.offsetWidth;
  const haut = r.bottom + 4 + h > window.innerHeight && r.top - 4 - h > 0 ? r.top - 4 - h : r.bottom + 4;
  boite.style.top = `${Math.max(4, haut) + window.scrollY}px`;
  boite.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - w - 8)) + window.scrollX}px`;
}

/** Dans le menu : nom et domaine d'un dossier à créer (créé au rattachement seulement). */
function formulaireNouveauDossier(boite: HTMLElement, cle: string, texte: string, choisir: (c: CibleTb) => void): void {
  const d = vue!.a.donnees();
  const actuelle = cibleDe(cle);
  const proposee = analyses.get(cle)?.proposition.cible;
  let domaineId = (actuelle && domaineDeCible(actuelle, d)?.id) || (proposee && proposee.type !== "ignorer" && proposee.type !== "dossier" ? proposee.domaineId : "") || "";
  const uai = proposee?.type === "nouveau" ? proposee.uai : undefined;

  const titre = el("p", "tb-menu-titre", "Nouveau dossier");
  const nom = el("input", "tb-saisie");
  nom.value = texte || nomTb(cle);
  nom.setAttribute("aria-label", "Nom du nouveau dossier");
  const doms = el("div", "tb-puces");
  doms.setAttribute("role", "radiogroup");
  doms.setAttribute("aria-label", "Domaine");
  const dessinerDomaines = () =>
    doms.replaceChildren(
      ...d.domaines.map((dom) => {
        const b = bouton(`tb-puce${dom.id === domaineId ? " actif" : ""}`);
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(dom.id === domaineId));
        b.append(marqueDomaine(dom, 12), el("span", "", dom.nom));
        b.addEventListener("click", () => {
          domaineId = dom.id;
          dessinerDomaines();
        });
        return b;
      }),
    );
  dessinerDomaines();
  const message = el("p", "tb-note");
  const valider = bouton("primaire petit", "Valider");
  const retour = bouton("secondaire petit", "Retour");
  const ok = () => {
    if (!nom.value.trim()) return nom.focus();
    if (!domaineId) {
      message.textContent = "Choisissez son domaine.";
      return;
    }
    choisir({ type: "nouveau", domaineId, nom: nom.value.trim(), ...(uai ? { uai } : {}) });
  };
  valider.addEventListener("click", ok);
  nom.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") ok();
  });
  retour.addEventListener("click", () => {
    const ancre = vue?.contenu.querySelector<HTMLElement>(`[data-focus="${CSS.escape(`dest:${cle}`)}"]`);
    if (ancre) ouvrirMenu(cle, ancre);
  });
  const boutons = el("div", "tb-menu-boutons");
  boutons.append(retour, valider);
  boite.replaceChildren(
    titre,
    nom,
    el("p", "tb-note", "Domaine :"),
    doms,
    message,
    el("p", "tb-note", "Il sera créé au moment de « Rattacher »."),
    boutons,
  );
  nom.focus();
  nom.select();
}

/** Nouveau domaine (créé tout de suite) ; pour un dossier Thunderbird, il devient sa destination. */
function ouvrirNouveauDomaine(cle: string | undefined): void {
  if (!vue) return;
  const a = vue.a;
  const dlg = el("dialog", "dialogue boite");
  dlg.append(el("h2", "", "Nouveau domaine"));
  if (cle) dlg.append(el("p", "aide", `Pour ranger « ${nomTb(cle)} ». Le domaine est créé tout de suite ; ses champs se complètent ensuite dans « Modifier le domaine ».`));
  const zone = el("div", "domaine-rapide");
  dlg.append(zone);
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  afficherDomaineRapide(zone, {
    nom: cle ? (tousLesNoeuds().find((n) => n.cle === cle)?.nom ?? "") : "",
    domaines: a.donnees().domaines,
    libelle: "Créer le domaine",
    annuler: () => dlg.close(),
    classer: async (dossierId) => {
      await a.relire();
      if (cle) {
        const d = a.donnees();
        const general = d.domaines.find((x) => x.dossierGeneralId === dossierId);
        cibles.set(cle, general ? { type: "general", domaineId: general.id } : { type: "dossier", dossierId });
      }
      dlg.close();
      redessiner();
    },
  });
  dlg.showModal();
}

// ---------------------------------------------------------------------------
// Options → Dossiers Thunderbird : les associations gardées
// ---------------------------------------------------------------------------

export function installerOptionsDossiersTb(ouvrirVue: () => void): void {
  const zone = document.getElementById("zone-dossiers-tb");
  if (!zone) return;
  const ouvrir = bouton("secondaire", "Reprendre des dossiers Thunderbird…");
  ouvrir.addEventListener("click", ouvrirVue);
  const liste = el("ul", "tb-associations");
  const statut = el("p", "statut");
  statut.setAttribute("aria-live", "polite");
  let domaines: Domaine[] = [];
  let dossiers: Dossier[] = [];

  const dessiner = (l: CorrespondanceAffichee[]) => {
    if (!l.length) {
      liste.replaceChildren(el("li", "tb-note", "Aucun dossier Thunderbird associé pour l'instant."));
      return;
    }
    liste.replaceChildren(
      ...l.map((c) => {
        const li = el("li", `tb-association${c.arret ? " arret" : ""}`);
        const source = el("span", "tb-assoc-source");
        source.title = "Dossier Thunderbird";
        source.append(icone("boite", 14), el("span", "", c.chemin.replace(/^\//, "").split("/").join(" / ")));
        const cible = el("span", "tb-assoc-cible");
        cible.title = "Dossier d'Argos";
        const dossier = dossiers.find((x) => x.id === c.dossierId);
        const dom = domaines.find((x) => x.id === dossier?.domaineId);
        if (dom) cible.append(marqueDomaine(dom, 12));
        cible.append(el("span", "", c.dossierNom || "dossier supprimé"));
        const fleche = el("span", "tb-assoc-fleche");
        fleche.append(icone("fleche", 14));
        li.append(source, fleche, cible);
        if (c.arret) li.append(el("span", "tb-note", c.arret));
        const boutons = el("span", "tb-assoc-boutons");
        const pause = bouton("tb-icone", "", c.pause ? "lecture" : "pause");
        pause.title = c.pause ? "Reprendre le suivi" : "Mettre en pause";
        pause.setAttribute("aria-label", pause.title);
        pause.addEventListener("click", () => void modifier(c.id, { pause: !c.pause }, c.pause ? "Reprise : les mails rangés à partir de maintenant seront rattachés." : "En pause."));
        const retirer = bouton("tb-icone", "", "x");
        retirer.title = "Retirer l'association (les fils déjà rattachés restent)";
        retirer.setAttribute("aria-label", retirer.title);
        retirer.addEventListener("click", () => void modifier(c.id, { supprimer: true }, "Association retirée : les fils déjà rattachés restent."));
        boutons.append(pause, retirer);
        li.append(boutons);
        return li;
      }),
    );
  };
  const modifier = async (id: string, m: { pause?: boolean; supprimer?: boolean }, message: string) => {
    try {
      dessiner(await envoyer<CorrespondanceAffichee[]>({ type: "modifierCorrespondanceTb", id, ...m }));
      statut.textContent = message;
    } catch (e) {
      statut.replaceChildren(messageErreur("L'association n'a pas pu être modifiée.", e));
    }
  };
  const bas = el("div", "tb-assoc-bas");
  bas.append(ouvrir, statut);
  zone.replaceChildren(liste, bas);
  void Promise.all([envoyer<CorrespondanceAffichee[]>({ type: "listerCorrespondancesTb" }), envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" })]).then(
    ([l, d]) => {
      domaines = d.domaines;
      dossiers = d.dossiers;
      dessiner(l);
    },
    (e) => zone.replaceChildren(messageErreur("Les associations n'ont pas pu être lues.", e)),
  );
}
