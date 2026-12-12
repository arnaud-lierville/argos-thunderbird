// Agendas Google (lecture seule) côté pages : vue « Agenda » de l'onglet, bloc d'Aujourd'hui,
// carte « Agendas » des Options. Le contenu des événements vient de tiers (invitations) :
// toujours affiché en texte, jamais en HTML.

import { ORIGINE_GOOGLE_AGENDA, jourDe, joursCouverts, type EvenementAgenda } from "./agenda-commun";
import {
  envoyer,
  type AgendaAffiche,
  type LienRendezVous,
  type RendezVousDuDossier,
  type RendezVousSupprime,
  type StatutRendezVous,
  type SuggestionAffichee,
  type TacheAffichee,
  type VueAgenda,
} from "./messages";
import { exporterIcs, puceTache } from "./vue-taches";
import { marqueDomaine } from "./icones-domaines";
import { PALETTE } from "./modeles";
import { marquerCroquis } from "./croquis";
import { messageErreur } from "./retours";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

/** « AAAA-MM-JJ » du jour local, décalé de `n` jours. */
export function jourLocal(n = 0, depuis = new Date()): string {
  const d = new Date(depuis);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function titreJour(jour: string): string {
  const d = new Date(`${jour}T12:00`);
  const date = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  if (jour === jourLocal(0)) return `Aujourd'hui · ${date}`;
  if (jour === jourLocal(1)) return `Demain · ${date}`;
  return date.charAt(0).toUpperCase() + date.slice(1);
}

const heure = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Horaire affiché pour un jour donné (un événement sur plusieurs jours : « jusqu'à », « depuis »). */
function horaire(e: EvenementAgenda, jour: string): string {
  if (e.journee) return "Journée";
  const premier = joursCouverts(e);
  const debutLa = premier[0] === jour;
  const finLa = premier[premier.length - 1] === jour;
  if (debutLa && finLa) return `${heure(e.debut)} – ${heure(e.fin)}`;
  if (debutLa) return `dès ${heure(e.debut)}`;
  if (finLa) return `jusqu'à ${heure(e.fin)}`;
  return "Toute la journée";
}

/** Quand : en clair, pour le détail d'un événement. */
function quand(e: EvenementAgenda): string {
  const jours = joursCouverts(e);
  const date = (j: string) => new Date(`${j}T12:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (e.journee) return jours.length > 1 ? `Du ${date(jours[0])} au ${date(jours[jours.length - 1])}` : date(jours[0]);
  if (jours.length > 1) return `Du ${date(jours[0])}, ${heure(e.debut)}, au ${date(jours[jours.length - 1])}, ${heure(e.fin)}`;
  return `${date(jours[0])}, ${heure(e.debut)} – ${heure(e.fin)}`;
}

/** Le détail d'un événement (texte seul) : lieu, organisateur, invités, description. */
function detailEvenement(e: EvenementAgenda, avecQuand: boolean): HTMLElement[] {
  const lignes: HTMLElement[] = [];
  const champ = (nom: string, valeur?: string) => {
    if (!valeur) return;
    const p = el("p");
    p.append(el("strong", "", `${nom} : `), document.createTextNode(valeur));
    lignes.push(p);
  };
  if (avecQuand) champ("Quand", quand(e));
  champ("Lieu", e.lieu);
  champ("Organisateur", e.organisateur);
  champ("Invités", e.invites?.join(", "));
  if (e.description) lignes.push(el("div", "evt-description", e.description));
  if (!lignes.length) lignes.push(el("p", "vide", "Pas d'autre détail."));
  return lignes;
}

// --- Rendez-vous ↔ dossiers -------------------------------------------------

/** Ce que l'onglet fournit : choisir un dossier, ouvrir sa fiche, annoncer (toast). */
export interface ActionsRendezVous {
  choisirDossier(description: string, apres: (dossierId: string) => void): void;
  ouvrirDossier(dossierId: string): void;
  annoncer(message: string): void;
}
let actionsRdv: ActionsRendezVous | null = null;
export function definirActionsRendezVous(a: ActionsRendezVous): void {
  actionsRdv = a;
}

/** Rattachements et suggestions de l'affichage en cours ; `apres` : redessiner après un changement. */
interface ContexteRdv {
  liens: Record<string, LienRendezVous[]>;
  suggestions: Record<string, SuggestionAffichee[]>;
  apres: () => void;
}
let courant: ContexteRdv | null = null;

/** Marque d'un événement rattaché (icône du domaine) ou à classer (pointillés). */
function marquerRdv(b: HTMLElement, e: EvenementAgenda, ctx: ContexteRdv | null, cible: HTMLElement = b): void {
  const liens = ctx?.liens[e.cle];
  if (liens?.length) {
    b.classList.add("lie");
    cible.prepend(marqueDomaine(liens[0].domaine, 12));
    b.title += `\nDossier : ${liens.map((l) => l.nom).join(", ")}`;
    return;
  }
  const s = ctx?.suggestions[e.cle];
  if (s?.length) {
    b.classList.add("suggere");
    b.title += `\nClasser dans ${s[0].nom} ?`;
  }
}

const dateCourte = (e: EvenementAgenda) =>
  e.journee
    ? dateDe(e.debut).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : new Date(e.debut).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Bloc « Dossiers » du détail : rattachements (× pour retirer), suggestions, « Rattacher à un dossier… ». */
function blocDossiers(e: EvenementAgenda, ctx: ContexteRdv, fermer?: () => void): HTMLElement {
  const bloc = el("div", "evt-dossiers");
  bloc.append(el("h3", "", "Dossiers"));
  const liens = ctx.liens[e.cle] ?? [];
  const fini = (message: string) => {
    fermer?.();
    actionsRdv?.annoncer(message);
    ctx.apres();
  };
  for (const l of liens) {
    const ligne = el("div", "evt-lien");
    const ouvrir = el("button", "lien", l.nom);
    ouvrir.type = "button";
    ouvrir.title = "Ouvrir la fiche du dossier";
    ouvrir.prepend(marqueDomaine(l.domaine, 12));
    ouvrir.addEventListener("click", () => {
      fermer?.();
      actionsRdv?.ouvrirDossier(l.dossierId);
    });
    const retirer = el("button", "retirer", "×");
    retirer.type = "button";
    retirer.title = l.serie ? "Retirer la série de ce dossier" : "Retirer ce rendez-vous du dossier";
    retirer.setAttribute("aria-label", retirer.title);
    retirer.addEventListener("click", async () => {
      await envoyer({ type: "retirerRendezVous", dossierId: l.dossierId, uid: e.uid, ...(l.serie ? {} : { cle: e.cle }) });
      fini(`Retiré de « ${l.nom} ».`);
    });
    // « Préparer… » : une tâche dans ce dossier, pour la veille du rendez-vous.
    const preparer = el("button", "lien petit", "+ tâche");
    preparer.type = "button";
    const veille = jourLocal(-1, dateDe(jourDe(e)));
    preparer.title = `Créer la tâche « Préparer : ${e.titre} » pour la veille (${dateDe(veille).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })})`;
    preparer.addEventListener("click", async () => {
      await envoyer({
        type: "ajouterTache",
        dossierId: l.dossierId,
        texte: `Préparer : ${e.titre}`,
        echeance: veille,
        rendezVous: { uid: e.uid, ...(l.serie ? {} : { cle: e.cle }), titre: e.titre },
      });
      fini(`Tâche « Préparer : ${e.titre} » ajoutée à « ${l.nom} ».`);
    });
    ligne.append(ouvrir, el("span", "aide", l.serie ? "toute la série" : "ce rendez-vous"), preparer, retirer);
    bloc.append(ligne);
  }
  // Une série : ce rendez-vous seulement (par défaut) ou toute la série.
  let serie = false;
  if (e.serie) {
    const portee = el("div", "evt-portee");
    const nom = `portee-${Math.random().toString(36).slice(2)}`;
    for (const [valeur, libelle] of [[false, "Ce rendez-vous"], [true, "Toute la série"]] as const) {
      const lab = el("label", "case");
      const r = el("input");
      r.type = "radio";
      r.name = nom;
      r.checked = valeur === serie;
      r.addEventListener("change", () => (serie = valeur));
      lab.append(r, ` ${libelle}`);
      portee.append(lab);
    }
    bloc.append(portee);
  }
  const rattacher = async (dossierId: string, nom: string) => {
    await envoyer({ type: "rattacherRendezVous", dossierId, cle: e.cle, serie });
    fini(nom ? `Rattaché à « ${nom} ».` : "Rendez-vous rattaché.");
  };
  const actions = el("div", "boutons");
  for (const s of ctx.suggestions[e.cle] ?? []) {
    const b = el("button", s.force === "sure" ? "secondaire petit sure" : "secondaire petit", `Classer dans ${s.nom}`);
    b.type = "button";
    b.title = s.raison;
    b.prepend(marqueDomaine(s.domaine, 12));
    b.addEventListener("click", () => void rattacher(s.dossierId, s.nom));
    actions.append(b);
  }
  const autre = el("button", "lien", liens.length ? "Rattacher aussi à…" : "Rattacher à un dossier…");
  autre.type = "button";
  autre.addEventListener("click", () => {
    fermer?.();
    actionsRdv?.choisirDossier(`« ${e.titre} » — ${dateCourte(e)}`, (id) => void rattacher(id, ""));
  });
  actions.append(autre);
  bloc.append(actions);
  return bloc;
}

function ligneEvenement(e: EvenementAgenda, jour: string, agenda: AgendaAffiche | undefined, ctx: ContexteRdv | null): HTMLLIElement {
  const li = el("li", "evenement");
  const b = el("button", "evt-ligne");
  b.type = "button";
  b.setAttribute("aria-expanded", "false");
  const pastille = el("span", "evt-pastille");
  if (agenda) pastille.style.background = agenda.couleur;
  b.append(el("span", "evt-heure", horaire(e, jour)), pastille, el("span", "evt-titre", e.titre));
  const liens = ctx?.liens[e.cle];
  if (liens?.length) {
    const d = el("span", "evt-agenda evt-dossier", liens.map((l) => l.nom).join(", "));
    d.prepend(marqueDomaine(liens[0].domaine, 12));
    b.append(d);
  } else if (ctx?.suggestions[e.cle]?.length) b.append(el("span", "evt-agenda evt-suggestion", `${ctx.suggestions[e.cle][0].nom} ?`));
  if (agenda) b.append(el("span", "evt-agenda", agenda.nom));
  const detail = el("div", "evt-detail");
  detail.hidden = true;
  detail.append(...detailEvenement(e, !e.journee));
  if (ctx && actionsRdv) detail.append(blocDossiers(e, ctx));
  b.addEventListener("click", () => {
    detail.hidden = !detail.hidden;
    b.setAttribute("aria-expanded", String(!detail.hidden));
    li.classList.toggle("deplie", !detail.hidden);
  });
  li.append(b, detail);
  return li;
}

/** Les jours de `jours` avec leurs événements (un événement de plusieurs jours sous chacun). */
function listeParJour(vue: VueAgenda, jours: string[], videParJour: boolean, ctx: ContexteRdv | null): HTMLElement {
  const parId = new Map(vue.agendas.map((a) => [a.id, a]));
  const parJour = new Map<string, EvenementAgenda[]>(jours.map((j) => [j, []]));
  for (const e of vue.evenements) for (const j of joursCouverts(e)) parJour.get(j)?.push(e);
  const bloc = el("div", "agenda-jours");
  for (const [jour, evts] of parJour) {
    const tachesDuJour = vue.taches.filter((t) => t.tache.echeance === jour);
    if (!evts.length && !tachesDuJour.length && !videParJour) continue;
    const section = el("section", "agenda-jour");
    section.append(el("h3", "", titreJour(jour)));
    if (tachesDuJour.length) {
      const ul = el("ul", "taches");
      for (const t of tachesDuJour) {
        const li = el("li", "tache");
        li.append(puceTache(t, () => ctx?.apres()));
        ul.append(li);
      }
      section.append(ul);
    }
    if (!evts.length) {
      if (!tachesDuJour.length) section.append(el("p", "vide", "Rien de prévu."));
    } else {
      // Journées entières d'abord, puis par heure.
      evts.sort((a, b) => Number(b.journee) - Number(a.journee) || a.debut.localeCompare(b.debut));
      const ul = el("ul", "evenements");
      ul.append(...evts.map((e) => ligneEvenement(e, jour, parId.get(e.agendaId), ctx)));
      section.append(ul);
    }
    bloc.append(section);
  }
  if (!bloc.childElementCount) bloc.append(el("p", "vide", "Aucun événement sur cette période."));
  return bloc;
}

function erreursAgendas(vue: VueAgenda): HTMLElement[] {
  return vue.agendas
    .filter((a) => !a.masque && a.erreur)
    .map((a) =>
      el(
        "p",
        "conv-erreur",
        `Agenda « ${a.nom} » : ${a.erreur}${a.lu ? ` (copie du ${new Date(a.lu).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} affichée)` : ""}`,
      ),
    );
}

/** Bloc d'Aujourd'hui : aujourd'hui et demain. Rempli après coup (la lecture peut prendre du temps). */
export function blocAgendaAujourdhui(ouvrirAgenda: () => void, redessiner: () => void): HTMLElement {
  const bloc = el("section", "agenda-aujourdhui");
  const titre = el("h2", "", "Agenda — aujourd'hui et demain");
  const voir = el("button", "lien", "Voir l'agenda");
  voir.type = "button";
  voir.addEventListener("click", ouvrirAgenda);
  titre.append(" ", voir);
  bloc.append(titre, el("p", "vide", "Lecture des agendas…"));
  void envoyer<VueAgenda>({ type: "vueAgenda", depuis: jourLocal(0), jours: 2 })
    .then((vue) => {
      const ctx = { liens: vue.liens, suggestions: vue.suggestions, apres: redessiner };
      // Les tâches ont leur propre liste dans Aujourd'hui.
      bloc.replaceChildren(titre, ...erreursAgendas(vue), listeParJour({ ...filtrer(vue), taches: [] }, [jourLocal(0), jourLocal(1)], true, ctx));
    })
    .catch((e) => {
      console.error("Argos : agenda", e);
      bloc.replaceChildren(titre, messageErreur("Agendas illisibles.", e));
    });
  return bloc;
}

// ---------------------------------------------------------------------------
// Vue « Agenda » : Mois (par défaut), Semaine, Jour, Liste
// ---------------------------------------------------------------------------

type ModeAgenda = "mois" | "semaine" | "jour" | "liste";
const MODES: { id: ModeAgenda; libelle: string }[] = [
  { id: "jour", libelle: "Jour" },
  { id: "semaine", libelle: "Semaine" },
  { id: "mois", libelle: "Mois" },
  { id: "liste", libelle: "Liste" },
];
const CLE_MODE = "argos.agendaMode";
const CLE_WEEKEND = "argos.agendaWeekend";
const JOURS_LISTE = 30;
/** Période gardée par l'arrière-plan (background.ts, AGENDA_JOURS_AVANT / APRES). */
const GARDE_AVANT = 60;
const GARDE_APRES = 180;
/** Heures visibles sans défiler dans les vues Semaine et Jour : de 8 h à 19 h. */
const HEURE_HAUT = 8;
const HEURES_VISIBLES = 11;

let mode: ModeAgenda = (() => {
  const m = localStorage.getItem(CLE_MODE);
  return MODES.some((x) => x.id === m) ? (m as ModeAgenda) : "mois";
})();
/** Jour de référence de la période affichée. */
let reference = jourLocal(0);
/** Samedi et dimanche : masqués par défaut (Semaine et Mois). */
const avecWeekend = () => localStorage.getItem(CLE_WEEKEND) === "oui";
const estWeekend = (jour: string) => dateDe(jour).getDay() % 6 === 0;

/** Agendas masqués dans l'affichage (filtre de la vue et d'Aujourd'hui) : ils restent lus. */
const CLE_FILTRE = "argos.agendasFiltres";
function agendasFiltres(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_FILTRE) ?? "[]");
    return new Set(Array.isArray(v) ? v.map(String) : []);
  } catch {
    return new Set();
  }
}
/** Puce « Tâches » du filtre (même liste que les agendas masqués). */
const FILTRE_TACHES = "@taches";

function filtrer(vue: VueAgenda): VueAgenda {
  const f = agendasFiltres();
  if (!f.size) return vue;
  return { ...vue, evenements: vue.evenements.filter((e) => !f.has(e.agendaId)), taches: f.has(FILTRE_TACHES) ? [] : vue.taches };
}

const dateDe = (jour: string) => new Date(`${jour}T12:00`);
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Lundi de la semaine du jour. */
const lundiDe = (jour: string) => jourLocal(-((dateDe(jour).getDay() + 6) % 7), dateDe(jour));

/** Période affichée : premier jour, nombre de jours, titre. */
function periode(m: ModeAgenda, ref: string): { debut: string; jours: number; titre: string } {
  const d = dateDe(ref);
  if (m === "mois") {
    const premier = new Date(d.getFullYear(), d.getMonth(), 1, 12);
    const dernier = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12);
    const debut = lundiDe(jourLocal(0, premier));
    const fin = jourLocal(6 - ((dernier.getDay() + 6) % 7), dernier);
    const jours = Math.round((dateDe(fin).getTime() - dateDe(debut).getTime()) / 86400000) + 1;
    return { debut, jours, titre: majuscule(premier.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })) };
  }
  if (m === "semaine") {
    const debut = lundiDe(ref);
    const fin = dateDe(jourLocal(6, dateDe(debut)));
    const de = dateDe(debut).toLocaleDateString("fr-FR", { day: "numeric", month: dateDe(debut).getMonth() === fin.getMonth() ? undefined : "long" });
    return { debut, jours: 7, titre: `Semaine du ${de} au ${fin.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` };
  }
  if (m === "jour") {
    return { debut: ref, jours: 1, titre: majuscule(d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })) };
  }
  return { debut: ref, jours: JOURS_LISTE, titre: `À partir du ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` };
}

/** Jour de référence de la période précédente (-1) ou suivante (+1). */
function decaler(m: ModeAgenda, ref: string, sens: 1 | -1): string {
  const d = dateDe(ref);
  if (m === "mois") return jourLocal(0, new Date(d.getFullYear(), d.getMonth() + sens, 1, 12));
  return jourLocal(sens * (m === "semaine" ? 7 : m === "jour" ? 1 : JOURS_LISTE), d);
}

/** La période touche-t-elle les jours gardés par Argos ? */
function dansLaGarde(debut: string, jours: number): boolean {
  const fin = jourLocal(jours - 1, dateDe(debut));
  return fin >= jourLocal(-GARDE_AVANT) && debut <= jourLocal(GARDE_APRES);
}

/** Événements par jour (un événement de plusieurs jours sous chacun), journées entières d'abord. */
function parJour(evenements: EvenementAgenda[], jours: string[]): Map<string, EvenementAgenda[]> {
  const m = new Map<string, EvenementAgenda[]>(jours.map((j) => [j, []]));
  for (const e of evenements) for (const j of joursCouverts(e)) m.get(j)?.push(e);
  for (const l of m.values()) l.sort((a, b) => Number(b.journee) - Number(a.journee) || a.debut.localeCompare(b.debut));
  return m;
}

/** Fenêtre de détail d'un événement (texte seul). */
export function ouvrirDetail(e: EvenementAgenda, agenda: { nom: string; couleur: string } | undefined, ctx: ContexteRdv | null = null): void {
  const dlg = el("dialog", "dialogue evt-dialogue");
  const titre = el("h2", "", e.titre);
  if (agenda?.couleur) {
    const p = el("span", "evt-pastille");
    p.style.background = agenda.couleur;
    titre.prepend(p);
  }
  const fermer = el("button", "secondaire", "Fermer");
  fermer.type = "button";
  fermer.addEventListener("click", () => dlg.close());
  const pied = el("div", "boutons");
  pied.append(fermer);
  const agendaLigne = agenda ? [el("p", "aide", `Agenda « ${agenda.nom} » · lecture seule`)] : [];
  dlg.append(titre, ...agendaLigne, ...detailEvenement(e, true), ...(ctx && actionsRdv ? [blocDossiers(e, ctx, () => dlg.close())] : []), pied);
  dlg.addEventListener("close", () => dlg.remove());
  // Clic sur le fond : fermer.
  dlg.addEventListener("click", (ev) => {
    if (ev.target === dlg) dlg.close();
  });
  document.body.append(dlg);
  dlg.showModal();
  fermer.focus();
}

/** Puce d'un événement (vue Mois, bande des journées entières). */
function puce(e: EvenementAgenda, agenda: AgendaAffiche | undefined, texte: string): HTMLButtonElement {
  const b = el("button", e.journee || joursCouverts(e).length > 1 ? "evt-puce pleine" : "evt-puce");
  b.type = "button";
  if (agenda) b.style.setProperty("--c", agenda.couleur);
  b.textContent = texte;
  b.title = `${e.titre}${e.lieu ? ` — ${e.lieu}` : ""}`;
  const ctx = courant;
  marquerRdv(b, e, ctx);
  b.addEventListener("click", () => ouvrirDetail(e, agenda, ctx));
  return b;
}

const NOMS_JOURS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

function grilleMois(vue: VueAgenda, debut: string, jours: number, ref: string, allerAuJour: (j: string) => void): HTMLElement {
  const parId = new Map(vue.agendas.map((a) => [a.id, a]));
  const weekend = avecWeekend();
  const liste = Array.from({ length: jours }, (_, i) => jourLocal(i, dateDe(debut))).filter((j) => weekend || !estWeekend(j));
  const evts = parJour(vue.evenements, liste);
  const mois = dateDe(ref).getMonth();
  const aujourdhui = jourLocal(0);
  const grille = el("div", "agenda-mois");
  grille.setAttribute("role", "grid");
  grille.style.setProperty("--colonnes", weekend ? "7" : "5");
  for (const n of weekend ? NOMS_JOURS : NOMS_JOURS.slice(0, 5)) grille.append(el("div", "agenda-entete", n));
  const MAX = 3;
  for (const j of liste) {
    const d = dateDe(j);
    const cls = ["agenda-case"];
    if (d.getMonth() !== mois) cls.push("hors-mois");
    if (j === aujourdhui) cls.push("aujourdhui");
    if (d.getDay() === 0 || d.getDay() === 6) cls.push("weekend");
    const c = el("div", cls.join(" "));
    c.setAttribute("role", "gridcell");
    const num = el("button", "agenda-num", String(d.getDate()));
    num.type = "button";
    num.title = `Voir le ${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}`;
    num.addEventListener("click", () => allerAuJour(j));
    if (j === aujourdhui) marquerCroquis(num, "entoure", "agenda-aujourdhui");
    c.append(num);
    const du = evts.get(j) ?? [];
    // Les tâches du jour d'abord, puis les événements ; 3 lignes au plus, puis « +N ».
    const tachesDuJour = vue.taches.filter((t) => t.tache.echeance === j);
    const elements: HTMLElement[] = [
      ...tachesDuJour.map((t) => puceTache(t, () => courant?.apres())),
      ...du.map((e) => {
        const multi = !e.journee && joursCouverts(e).length > 1;
        return puce(e, parId.get(e.agendaId), e.journee || multi ? e.titre : `${heure(e.debut)} ${e.titre}`);
      }),
    ];
    c.append(...elements.slice(0, elements.length > MAX ? MAX - 1 : MAX));
    if (elements.length > MAX) {
      const plus = el("button", "lien agenda-plus", `+${elements.length - (MAX - 1)} autres`);
      plus.type = "button";
      plus.addEventListener("click", () => allerAuJour(j));
      c.append(plus);
    }
    grille.append(c);
  }
  return grille;
}

/** Placement des événements qui se chevauchent : colonne et nombre de colonnes de leur groupe. */
function disposer(evts: { e: EvenementAgenda; de: number; a: number }[]): Map<EvenementAgenda, { col: number; n: number }> {
  const res = new Map<EvenementAgenda, { col: number; n: number }>();
  let groupe: EvenementAgenda[] = [];
  let colonnes: number[] = [];
  let finGroupe = -1;
  const fermer = () => {
    for (const e of groupe) res.get(e)!.n = colonnes.length;
    groupe = [];
    colonnes = [];
  };
  for (const x of [...evts].sort((p, q) => p.de - q.de || q.a - p.a)) {
    // Au moins 20 minutes à l'écran : deux événements courts proches ne se recouvrent pas.
    const fin = Math.max(x.a, x.de + 20);
    if (groupe.length && x.de >= finGroupe) fermer();
    let col = colonnes.findIndex((f) => f <= x.de);
    if (col < 0) col = colonnes.push(fin) - 1;
    else colonnes[col] = fin;
    res.set(x.e, { col, n: 0 });
    groupe.push(x.e);
    finGroupe = Math.max(finGroupe, fin);
  }
  fermer();
  return res;
}

function grilleHeures(vue: VueAgenda, liste: string[], allerAuJour: (j: string) => void): HTMLElement {
  const parId = new Map(vue.agendas.map((a) => [a.id, a]));
  const aujourdhui = jourLocal(0);
  const bloc = el("div", liste.length === 1 ? "agenda-semaine un-jour" : "agenda-semaine");
  bloc.style.setProperty("--colonnes", String(liste.length));

  // En-tête des jours.
  const entete = el("div", "agenda-sem-entete");
  entete.append(el("div", "agenda-gouttiere"));
  for (const j of liste) {
    const d = dateDe(j);
    const b = el("button", j === aujourdhui ? "agenda-sem-jour aujourdhui" : "agenda-sem-jour");
    b.type = "button";
    b.append(el("span", "", d.toLocaleDateString("fr-FR", { weekday: "short" })), el("strong", "", String(d.getDate())));
    b.title = "Voir ce jour";
    b.addEventListener("click", () => allerAuJour(j));
    if (j === aujourdhui) marquerCroquis(b.querySelector("strong")!, "entoure", "agenda-aujourdhui");
    entete.append(b);
  }

  // Bande des journées entières et des événements de plusieurs jours, étirés sur leur durée.
  const bande = el("div", "agenda-bande");
  bande.append(el("div", "agenda-gouttiere", "Journée"));
  const premier = liste[0];
  const dernier = liste[liste.length - 1];
  const longs = vue.evenements
    .filter((e) => e.journee || joursCouverts(e).length > 1)
    .filter((e) => {
      const js = joursCouverts(e);
      return js[js.length - 1] >= premier && js[0] <= dernier;
    })
    .sort((a, b) => a.debut.localeCompare(b.debut));
  for (const e of longs) {
    const js = joursCouverts(e).filter((j) => liste.includes(j));
    if (!js.length) continue; // seulement un week-end masqué
    const de = liste.indexOf(js[0]);
    const a = liste.indexOf(js[js.length - 1]);
    const p = puce(e, parId.get(e.agendaId), e.journee ? e.titre : `${horaire(e, js[0])} ${e.titre}`);
    p.style.gridColumn = `${de + 2} / ${a + 3}`;
    bande.append(p);
  }
  for (const t of vue.taches) {
    const i = liste.indexOf(t.tache.echeance ?? "");
    if (i < 0) continue;
    const p = puceTache(t, () => courant?.apres());
    p.style.gridColumn = `${i + 2} / ${i + 3}`;
    bande.append(p);
  }

  // Grille des heures : défile, ouverte sur 8 h.
  const corps = el("div", "agenda-heures");
  corps.style.setProperty("--heures-visibles", String(HEURES_VISIBLES));
  const echelle = el("div", "agenda-gouttiere agenda-echelle");
  for (let h = 1; h < 24; h++) {
    const l = el("span", "", `${h} h`);
    l.style.top = `${(h / 24) * 100}%`;
    echelle.append(l);
  }
  corps.append(echelle);
  for (const j of liste) {
    const col = el("div", j === aujourdhui ? "agenda-colonne aujourdhui" : "agenda-colonne");
    const debutJour = new Date(`${j}T00:00`).getTime();
    const courts = vue.evenements
      .filter((e) => !e.journee && joursCouverts(e).length === 1 && joursCouverts(e)[0] === j)
      .map((e) => ({
        e,
        de: Math.max(0, (new Date(e.debut).getTime() - debutJour) / 60000),
        a: Math.min(1440, (new Date(e.fin).getTime() - debutJour) / 60000),
      }));
    const places = disposer(courts);
    for (const x of courts) {
      const { col: c, n } = places.get(x.e)!;
      const agenda = parId.get(x.e.agendaId);
      const b = el("button", "evt-bloc");
      b.type = "button";
      if (agenda) b.style.setProperty("--c", agenda.couleur);
      b.style.top = `${(x.de / 1440) * 100}%`;
      b.style.height = `${(Math.max(x.a - x.de, 20) / 1440) * 100}%`;
      b.style.left = `${(c / n) * 100}%`;
      b.style.width = `${(1 / n) * 100}%`;
      b.title = `${heure(x.e.debut)} – ${heure(x.e.fin)} ${x.e.titre}${x.e.lieu ? ` — ${x.e.lieu}` : ""}`;
      b.append(el("strong", "", x.e.titre), el("span", "", `${heure(x.e.debut)} – ${heure(x.e.fin)}`));
      if (x.e.lieu) b.append(el("span", "evt-lieu", x.e.lieu));
      const ctx = courant;
      marquerRdv(b, x.e, ctx, b.querySelector("strong")!);
      b.addEventListener("click", () => ouvrirDetail(x.e, agenda, ctx));
      col.append(b);
    }
    if (j === aujourdhui) {
      const maintenant = new Date();
      const trait = el("div", "agenda-maintenant");
      trait.style.top = `${((maintenant.getHours() * 60 + maintenant.getMinutes()) / 1440) * 100}%`;
      col.append(trait);
    }
    corps.append(col);
  }
  // Ouvert sur 8 h, une fois en place.
  requestAnimationFrame(() => (corps.scrollTop = (corps.scrollHeight * HEURE_HAUT) / 24));

  bloc.append(entete, ...(bande.childElementCount > 1 ? [bande] : []), corps);
  return bloc;
}

/** Raccourcis de la vue : ← / → période précédente / suivante, T aujourd'hui. */
let clavier: ((ev: KeyboardEvent) => void) | null = null;
function installerClavier(zone: HTMLElement, aller: (sens: -1 | 0 | 1) => void): void {
  if (clavier) document.removeEventListener("keydown", clavier);
  clavier = (ev) => {
    if (!zone.querySelector(".agenda-vue")) {
      document.removeEventListener("keydown", clavier!);
      clavier = null;
      return;
    }
    const cible = ev.target as HTMLElement;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || document.querySelector("dialog[open]")) return;
    if (cible.closest("input, textarea, select, [contenteditable]")) return;
    if (ev.key === "ArrowLeft") aller(-1);
    else if (ev.key === "ArrowRight") aller(1);
    else if (ev.key === "t" || ev.key === "T") aller(0);
    else return;
    ev.preventDefault();
  };
  document.addEventListener("keydown", clavier);
}

/** Vue « Agenda ». `redessiner` repasse par l'onglet (traits du Croquis, tour de chargement). */
export async function afficherVueAgenda(
  zone: HTMLElement,
  actions: { redessiner: () => void; options: () => void; estAJour: () => boolean },
  forcer = false,
): Promise<void> {
  const titre = el("h1", "titre-manuscrit", "Agenda");
  if (!zone.querySelector(".agenda-vue")) zone.replaceChildren(titre, el("p", "vide", "Lecture des agendas…"));
  const per = periode(mode, reference);
  let vue = await envoyer<VueAgenda>({ type: "vueAgenda", depuis: per.debut, jours: per.jours, forcer });
  if (!actions.estAJour()) return;
  if (!vue.agendas.length && !vue.taches.length && !(await envoyer<TacheAffichee[]>({ type: "toutesLesTaches" })).some((t) => t.tache.echeance)) {
    const p = el("p", "vide", "Aucun agenda. Ajoutez vos agendas Google dans les Options. ");
    const b = el("button", "lien", "Options → Agendas");
    b.type = "button";
    b.addEventListener("click", actions.options);
    p.append(b);
    zone.replaceChildren(titre, p);
    return;
  }

  const aller = (sens: -1 | 0 | 1) => {
    const ref = sens === 0 ? jourLocal(0) : decaler(mode, reference, sens);
    const p = periode(mode, ref);
    if (sens !== 0 && !dansLaGarde(p.debut, p.jours)) return;
    reference = ref;
    actions.redessiner();
  };
  const allerAuJour = (j: string) => {
    mode = "jour";
    localStorage.setItem(CLE_MODE, mode);
    reference = j;
    actions.redessiner();
  };

  const bouton = (txt: string, aide: string, action: () => void, actif = true) => {
    const b = el("button", "secondaire petit", txt);
    b.type = "button";
    b.title = aide;
    b.disabled = !actif;
    b.addEventListener("click", action);
    return b;
  };
  const prec = periode(mode, decaler(mode, reference, -1));
  const suiv = periode(mode, decaler(mode, reference, 1));
  const barre = el("div", "agenda-barre");
  const nav = el("div", "agenda-nav");
  nav.append(
    bouton("←", "Période précédente (flèche gauche)", () => aller(-1), dansLaGarde(prec.debut, prec.jours)),
    bouton("Aujourd'hui", "Revenir à aujourd'hui (T)", () => aller(0)),
    bouton("→", "Période suivante (flèche droite)", () => aller(1), dansLaGarde(suiv.debut, suiv.jours)),
  );
  const modes = el("div", "segments");
  for (const m of MODES) {
    const b = el("button", m.id === mode ? "segment actif" : "segment", m.libelle);
    b.type = "button";
    b.setAttribute("aria-pressed", String(m.id === mode));
    b.addEventListener("click", () => {
      mode = m.id;
      localStorage.setItem(CLE_MODE, mode);
      actions.redessiner();
    });
    modes.append(b);
  }
  barre.append(nav, el("h2", "agenda-titre", per.titre), modes);
  if (mode === "semaine" || mode === "mois") {
    const we = el("label", "case");
    const cb = el("input");
    cb.type = "checkbox";
    cb.checked = avecWeekend();
    cb.addEventListener("change", () => {
      localStorage.setItem(CLE_WEEKEND, cb.checked ? "oui" : "non");
      actions.redessiner();
    });
    we.append(cb, " Week-end");
    barre.append(we);
    // Week-end masqué : ce qu'il contient ne doit pas passer inaperçu.
    if (!avecWeekend()) {
      const v = filtrer(vue);
      const dans = new Set(Array.from({ length: per.jours }, (_, i) => jourLocal(i, dateDe(per.debut))).filter(estWeekend));
      const n =
        v.evenements.filter((e) => joursCouverts(e).some((j) => dans.has(j))).length +
        v.taches.filter((t) => dans.has(t.tache.echeance ?? "")).length;
      if (n) {
        const voir = el("button", "lien agenda-weekend", `${n} élément${n > 1 ? "s" : ""} ${mode === "semaine" ? "ce week-end" : "le week-end"}`);
        voir.type = "button";
        voir.title = "Rendez-vous ou tâches le samedi ou le dimanche : afficher le week-end";
        voir.addEventListener("click", () => {
          localStorage.setItem(CLE_WEEKEND, "oui");
          actions.redessiner();
        });
        barre.append(voir);
      }
    }
  }
  if (vue.agendas.length) barre.append(bouton("Relire", "Relire les agendas chez Google maintenant", () => void afficherVueAgenda(zone, actions, true)));
  barre.append(
    bouton("Tâches (.ics)", "Exporter toutes les tâches à faire qui ont une échéance (fichier à importer dans Google Agenda : une copie, sans mise à jour ensuite)", async () => {
      const toutes = (await envoyer<TacheAffichee[]>({ type: "toutesLesTaches" })).filter((t) => !t.tache.faiteLe);
      exporterIcs(toutes.map((t) => ({ tache: t.tache, dossier: t.dossier })), "argos-taches");
    }),
  );

  // Filtre par agenda : un clic masque ou montre ses événements (vue et Aujourd'hui).
  const filtres = agendasFiltres();
  const legende = el("div", "agenda-legende");
  legende.setAttribute("role", "group");
  legende.setAttribute("aria-label", "Agendas affichés");
  const puceFiltre = (id: string, nom: string, marque: HTMLElement) => {
    const affiche = !filtres.has(id);
    const b = el("button", affiche ? "agenda-filtre" : "agenda-filtre eteint", nom);
    b.type = "button";
    b.setAttribute("aria-pressed", String(affiche));
    b.title = affiche ? `Masquer « ${nom} »` : `Afficher « ${nom} »`;
    b.prepend(marque);
    b.addEventListener("click", () => {
      const f = agendasFiltres();
      if (f.has(id)) f.delete(id);
      else f.add(id);
      localStorage.setItem(CLE_FILTRE, JSON.stringify([...f]));
      actions.redessiner();
    });
    legende.append(b);
  };
  for (const a of vue.agendas.filter((x) => !x.masque)) {
    const p = el("span", "evt-pastille");
    p.style.background = a.couleur;
    puceFiltre(a.id, a.nom, p);
  }
  // Les tâches : une puce de plus (avec au moins un agenda, ou quand elles sont masquées).
  if (vue.agendas.some((x) => !x.masque) || filtres.has(FILTRE_TACHES)) {
    const c = el("span", "evt-pastille puce-taches");
    puceFiltre(FILTRE_TACHES, "Tâches", c);
  }
  const tout = vue;
  vue = filtrer(vue);
  courant = { liens: vue.liens, suggestions: vue.suggestions, apres: actions.redessiner };

  const jours = Array.from({ length: per.jours }, (_, i) => jourLocal(i, dateDe(per.debut)));
  let corps: HTMLElement;
  if (mode === "mois") corps = grilleMois(vue, per.debut, per.jours, reference, allerAuJour);
  else if (mode === "semaine") {
    const visibles = avecWeekend() ? jours : jours.filter((j) => !estWeekend(j));
    corps = grilleHeures(vue, visibles, allerAuJour);
  } else if (mode === "jour") corps = grilleHeures(vue, jours, allerAuJour);
  else corps = listeParJour(vue, jours, false, courant);

  const horsGarde =
    per.debut < jourLocal(-GARDE_AVANT) || jourLocal(per.jours - 1, dateDe(per.debut)) > jourLocal(GARDE_APRES)
      ? [el("p", "aide", `Argos garde les événements de ${GARDE_AVANT} jours avant à ${GARDE_APRES} jours après aujourd'hui : au-delà, rien n'est affiché.`)]
      : [];
  const lus = vue.agendas.filter((a) => !a.masque && a.lu).map((a) => a.lu!).sort();
  const note = el(
    "p",
    "aide",
    `Lecture seule. ${lus.length ? `Lu chez Google le ${new Date(lus[0]).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}` : "Pas encore lu"} ; Google peut mettre quelques heures à refléter un changement. Raccourcis : ← → pour changer de période, T pour aujourd'hui.`,
  );
  const conteneur = el("div", `agenda-vue mode-${mode}`);
  conteneur.append(barre, ...(legende.childElementCount > 1 || filtres.has(FILTRE_TACHES) ? [legende] : []), ...erreursAgendas(tout), ...horsGarde, corps, note);
  zone.replaceChildren(titre, conteneur);
  installerClavier(zone, aller);
}

/** Carte « Agendas » des Options. */
export function installerOptionsAgendas(changes: (agendas: AgendaAffiche[]) => void): void {
  const liste = document.getElementById("liste-agendas");
  const nom = document.getElementById("agenda-nom") as HTMLInputElement | null;
  const adresse = document.getElementById("agenda-adresse") as HTMLInputElement | null;
  const couleur = document.getElementById("agenda-couleur") as HTMLInputElement | null;
  const ajouter = document.getElementById("agenda-ajouter") as HTMLButtonElement | null;
  const statut = document.getElementById("statut-agendas");
  if (!liste || !nom || !adresse || !couleur || !ajouter || !statut) return;

  const dire = (t: string, erreur = false) => {
    statut.textContent = t;
    statut.classList.toggle("erreur", erreur);
  };

  const dessiner = (agendas: AgendaAffiche[]) => {
    couleur.value = PALETTE[agendas.length % PALETTE.length].couleur;
    liste.replaceChildren(
      ...agendas.map((a) => {
        const li = el("li", "agenda-option");
        const c = el("input") as HTMLInputElement;
        c.type = "color";
        c.value = a.couleur;
        c.title = "Couleur";
        c.addEventListener("change", () => void envoyer({ type: "modifierAgenda", id: a.id, couleur: c.value }).then(() => (dire("Enregistré."), charger())));
        const n = el("input") as HTMLInputElement;
        n.value = a.nom;
        n.setAttribute("aria-label", "Nom de l'agenda");
        n.addEventListener("change", () => void envoyer({ type: "modifierAgenda", id: a.id, nom: n.value }).then(() => (dire("Enregistré."), charger())));
        const voir = el("label", "case");
        const cb = el("input") as HTMLInputElement;
        cb.type = "checkbox";
        cb.checked = !a.masque;
        cb.addEventListener("change", () => void envoyer({ type: "modifierAgenda", id: a.id, masque: !cb.checked }).then(() => (dire("Enregistré."), charger())));
        voir.append(cb, " Affiché");
        const suppr = el("button", "danger petit", "Supprimer");
        suppr.type = "button";
        suppr.addEventListener("click", async () => {
          const reste = await envoyer<number>({ type: "supprimerAgenda", id: a.id });
          // Plus aucun agenda : Argos rend l'autorisation de lire Google Agenda.
          if (!reste) await messenger.permissions.remove({ origins: [ORIGINE_GOOGLE_AGENDA] }).catch(() => {});
          dire(`« ${a.nom} » supprimé.`);
          await charger();
        });
        const infos = el(
          "span",
          a.erreur ? "aide conv-erreur" : "aide",
          `${a.secret ? "Adresse secrète" : "Adresse publique"} ${a.adresseCourte}` +
            (a.erreur ? ` — ${a.erreur}` : a.lu ? ` — lu le ${new Date(a.lu).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}` : ""),
        );
        li.append(c, n, voir, suppr, infos);
        return li;
      }),
    );
    if (!agendas.length) liste.append(el("li", "vide", "Aucun agenda."));
  };

  const charger = async () => {
    const liste = await envoyer<AgendaAffiche[]>({ type: "listerAgendas" });
    dessiner(liste);
    changes(liste);
  };

  ajouter.addEventListener("click", async () => {
    dire("");
    // Demandée ici, au clic : Thunderbird n'accorde une permission qu'à la suite d'un geste.
    let accordee = false;
    try {
      accordee = await messenger.permissions.request({ origins: [ORIGINE_GOOGLE_AGENDA] });
    } catch (e) {
      console.error("Argos : permission Google Agenda", e);
    }
    if (!accordee) return dire("Sans l'autorisation de lire calendar.google.com, Argos ne peut pas afficher l'agenda.", true);
    ajouter.disabled = true;
    dire("Lecture de l'agenda…");
    try {
      const a = await envoyer<AgendaAffiche>({ type: "ajouterAgenda", nom: nom.value, url: adresse.value, couleur: couleur.value });
      nom.value = "";
      adresse.value = "";
      dire(`« ${a.nom} » ajouté.`);
      await charger();
    } catch (e) {
      dire(e instanceof Error ? e.message : String(e), true);
    } finally {
      ajouter.disabled = false;
    }
  });
  void charger();
}

/**
 * Section « Rendez-vous » de la fiche d'un dossier : à venir, puis passés (repliés).
 * `champsDate` : champs date du domaine, pour y reporter la date d'un rendez-vous (PPCR…).
 */
export function remplirRendezVousFiche(
  dossierId: string,
  corps: HTMLElement,
  titre: HTMLElement,
  options: {
    champsDate: { id: string; label: string }[];
    reporter: (champId: string, jour: string) => void;
    ouvrirAgenda: () => void;
    /** « + déplacement » (domaine qui a les déplacements) : `jour` du rendez-vous, `serie` : rattaché en série. */
    deplacement?: (e: EvenementAgenda, serie: boolean, jour: string) => void;
  },
): void {
  const charger = async () => {
    corps.replaceChildren(el("p", "vide", "Lecture des rendez-vous…"));
    const liste = await envoyer<RendezVousDuDossier[]>({ type: "rendezVousDuDossier", dossierId });
    titre.textContent = `Rendez-vous (${new Set(liste.map((r) => `${r.evenement.uid}|${r.serie ? "" : r.evenement.cle}`)).size})`;
    if (!liste.length) {
      const p = el("p", "vide", "Aucun rendez-vous. Dans la vue ");
      const b = el("button", "lien", "Agenda");
      b.type = "button";
      b.addEventListener("click", options.ouvrirAgenda);
      p.append(b, ", cliquez sur un événement puis « Rattacher à un dossier… ».");
      corps.replaceChildren(p);
      return;
    }
    const maintenant = new Date().toISOString();
    const passe = (e: EvenementAgenda) => (e.journee ? e.fin <= jourLocal(0) : e.fin <= maintenant);
    const ligne = (r: RendezVousDuDossier) => {
      const e = r.evenement;
      const li = el("li", "rdv-ligne");
      const b = el("button", "evt-ligne");
      b.type = "button";
      const pastille = el("span", "evt-pastille");
      if (r.agenda?.couleur) pastille.style.background = r.agenda.couleur;
      b.append(el("span", "evt-heure rdv-quand", dateCourte(e)), pastille, el("span", "evt-titre", e.titre));
      if (e.lieu) b.append(el("span", "evt-agenda", e.lieu));
      b.addEventListener("click", () => ouvrirDetail(e, r.agenda));
      li.append(b);
      if (r.serie) li.append(el("span", "badge-rdv", r.occurrences ? `série · ${r.occurrences} dans l'agenda` : "série"));
      const BADGES: Record<Exclude<StatutRendezVous, "agenda">, [string, string]> = {
        supprime: ["Supprimé de l'agenda", "Ce rendez-vous n'est plus dans l'agenda Google : supprimé ou annulé. Argos garde sa trace ; « × » le retire du dossier."],
        "hors-periode": ["copie", `Hors de la période lue (${GARDE_AVANT} jours avant à ${GARDE_APRES} jours après aujourd'hui) : copie gardée au rattachement.`],
        "agenda-absent": ["agenda retiré", "Son agenda a été retiré (Options → Agendas) : copie gardée au rattachement."],
        "agenda-masque": ["agenda masqué", "Son agenda n'est pas affiché (Options → Agendas, « Affiché ») : copie gardée au rattachement."],
      };
      if (r.statut !== "agenda") {
        const [texte, aide] = BADGES[r.statut];
        const c = el("span", r.statut === "supprime" ? "badge-rdv supprime" : "badge-rdv", texte);
        c.title = aide;
        li.append(c);
        if (r.statut === "supprime") li.classList.add("supprime");
      }
      for (const champ of options.champsDate) {
        const rep = el("button", "lien petit", `→ ${champ.label}`);
        rep.type = "button";
        rep.title = `Reporter la date de ce rendez-vous dans le champ « ${champ.label} »`;
        rep.addEventListener("click", () => options.reporter(champ.id, jourDe(e)));
        li.append(rep);
      }
      if (options.deplacement) {
        const dep = el("button", "lien petit", "+ déplacement");
        dep.type = "button";
        dep.title = "Noter le déplacement pour ce rendez-vous (date, lieu et objet pré-remplis)";
        const choix = options.deplacement;
        dep.addEventListener("click", () => choix(e, !!r.serie, jourDe(e)));
        li.append(dep);
      }
      const retirer = el("button", "retirer", "×");
      retirer.type = "button";
      retirer.title = r.serie ? "Retirer la série du dossier" : "Retirer ce rendez-vous du dossier";
      retirer.setAttribute("aria-label", retirer.title);
      retirer.addEventListener("click", async () => {
        await envoyer({ type: "retirerRendezVous", dossierId, uid: e.uid, ...(r.serie ? {} : { cle: e.cle }) });
        actionsRdv?.annoncer("Rendez-vous retiré du dossier.");
        await charger();
      });
      li.append(retirer);
      return li;
    };
    const supprimes = liste.filter((r) => r.statut === "supprime");
    const presents = liste.filter((r) => r.statut !== "supprime");
    const aVenir = presents.filter((r) => !passe(r.evenement));
    const passes = presents.filter((r) => passe(r.evenement)).reverse();
    const ulVenir = el("ul", "evenements rdv-liste");
    ulVenir.append(...aVenir.map(ligne));
    const blocs: HTMLElement[] = [el("h3", "", `À venir (${aVenir.length})`), aVenir.length ? ulVenir : el("p", "vide", "Rien à venir.")];
    if (supprimes.length) {
      const ul = el("ul", "evenements rdv-liste");
      ul.append(...supprimes.map(ligne));
      blocs.push(el("h3", "rdv-titre-supprimes", `Supprimés de l'agenda (${supprimes.length})`), ul);
    }
    if (passes.length) {
      const d = el("details", "rdv-passes");
      d.append(el("summary", "", `Passés (${passes.length})`));
      const ul = el("ul", "evenements rdv-liste");
      ul.append(...passes.map(ligne));
      d.append(ul);
      blocs.push(d);
    }
    corps.replaceChildren(...blocs);
  };
  void charger().catch((e) => {
    console.error("Argos : rendez-vous du dossier", e);
    corps.replaceChildren(messageErreur("Rendez-vous illisibles.", e));
  });
}

/** Encart d'Aujourd'hui : rendez-vous de dossiers supprimés de l'agenda Google. */
export function encartRendezVousSupprimes(liste: RendezVousSupprime[], apres: () => void): HTMLElement {
  const zone = el("div", "encart-apprentissage alerte encart-rdv");
  const texte = el("div");
  const n = liste.length;
  texte.append(
    el("strong", "", n === 1 ? "Un rendez-vous d'un dossier a été supprimé de l'agenda." : `${n} rendez-vous de dossiers ont été supprimés de l'agenda.`),
    el("p", "aide", "Supprimés ou annulés dans Google Agenda. Gardez-les dans leur dossier comme trace, ou retirez-les."),
  );
  const ul = el("ul", "rdv-supprimes");
  for (const r of liste) {
    const li = el("li");
    const ouvrir = el("button", "lien", r.dossier);
    ouvrir.type = "button";
    ouvrir.title = "Ouvrir la fiche du dossier";
    ouvrir.addEventListener("click", () => actionsRdv?.ouvrirDossier(r.dossierId));
    const retirer = el("button", "retirer", "×");
    retirer.type = "button";
    retirer.title = "Retirer ce rendez-vous du dossier";
    retirer.setAttribute("aria-label", retirer.title);
    retirer.addEventListener("click", async () => {
      await envoyer({ type: "retirerRendezVous", dossierId: r.dossierId, uid: r.uid, ...(r.cle ? { cle: r.cle } : {}) });
      actionsRdv?.annoncer(`« ${r.titre} » retiré de « ${r.dossier} ».`);
      apres();
    });
    li.append(el("s", "", r.titre), document.createTextNode(` — ${dateCourte({ debut: r.debut, journee: r.journee } as EvenementAgenda)} — `), ouvrir, retirer);
    ul.append(li);
  }
  texte.append(ul);
  const garder = el("button", "secondaire petit", n === 1 ? "Garder dans le dossier" : "Les garder dans leurs dossiers");
  garder.type = "button";
  garder.addEventListener("click", async () => {
    await envoyer({ type: "garderRendezVousSupprimes", rdv: liste.map((r) => ({ dossierId: r.dossierId, uid: r.uid, ...(r.cle ? { cle: r.cle } : {}) })) });
    apres();
  });
  const boutons = el("div", "boutons");
  boutons.append(garder);
  zone.append(texte, boutons);
  return zone;
}
