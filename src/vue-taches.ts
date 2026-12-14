// Tâches côté pages : section « Tâches » de la fiche, liste d'Aujourd'hui, case du calendrier,
// export (lien Google Agenda pré-rempli, fichier .ics). Stockage : background.ts (Dossier.taches).

import { envoyer, type TacheAffichee } from "./messages";
import { icsDesTaches, lienGoogleAgenda, trierTaches, type TacheExportee } from "./taches";
import { telecharger, nomHorodate } from "./sauvegarde";
import { marqueDomaine } from "./icones-domaines";
import { icone } from "./icones";
import type { Tache } from "./types";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

/** Ce que l'onglet fournit. */
export interface ActionsTaches {
  ouvrirDossier(dossierId: string): void;
  ouvrirMail(headerMessageId: string): void;
  annoncer(message: string): void;
  erreur(e: unknown): void;
}
let actions: ActionsTaches | null = null;
export function definirActionsTaches(a: ActionsTaches): void {
  actions = a;
}

function jourLocal(n = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** « aujourd'hui », « demain », « en retard de 3 j », sinon la date courte. */
export function quandTache(echeance: string): { texte: string; retard: boolean } {
  const jours = Math.round((new Date(`${echeance}T12:00`).getTime() - new Date(`${jourLocal(0)}T12:00`).getTime()) / 86400000);
  if (jours === 0) return { texte: "aujourd'hui", retard: false };
  if (jours === 1) return { texte: "demain", retard: false };
  if (jours < 0) return { texte: `en retard de ${-jours} j`, retard: true };
  return { texte: new Date(`${echeance}T12:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }), retard: false };
}

/** Coche ou décoche une tâche ; `apres` reçoit la tâche modifiée. */
async function cocher(dossierId: string, t: Tache, faite: boolean, apres: (t: Tache) => void): Promise<void> {
  const res = await envoyer<Tache>({ type: "modifierTache", dossierId, tacheId: t.id, faite });
  if (faite) actions?.annoncer(`« ${t.texte} » : faite.`);
  apres(res);
}

/** Case à cocher d'une tâche (calendrier, Aujourd'hui). */
export function caseTache(dossierId: string, t: Tache, apres: (t: Tache) => void): HTMLInputElement {
  const c = el("input", "case-tache");
  c.type = "checkbox";
  c.checked = !!t.faiteLe;
  c.title = t.faiteLe ? "Faite : décocher pour la rouvrir" : "Cocher quand c'est fait";
  c.setAttribute("aria-label", `${t.texte} : ${t.faiteLe ? "faite" : "à faire"}`);
  c.addEventListener("change", () => void cocher(dossierId, t, c.checked, apres).catch((e) => actions?.erreur(e)));
  return c;
}

/** « Ajouter à Google Agenda » : page de création de Google, pré-remplie, dans le navigateur. */
function boutonGoogle(t: TacheExportee): HTMLButtonElement | null {
  const url = lienGoogleAgenda(t);
  if (!url) return null;
  const b = el("button", "icone-seule");
  b.type = "button";
  b.append(icone("calendrier", 14));
  b.title = "Ajouter à Google Agenda… (s'ouvre dans le navigateur : vous vérifiez et enregistrez chez Google ; une copie, pas de mise à jour ensuite)";
  b.setAttribute("aria-label", "Ajouter à Google Agenda");
  b.addEventListener("click", () => void envoyer({ type: "ouvrirDansNavigateur", url }).catch((e) => actions?.erreur(e)));
  return b;
}

export function exporterIcs(liste: TacheExportee[], prefixe: string): void {
  const avec = liste.filter((t) => t.tache.echeance);
  if (!avec.length) {
    actions?.annoncer("Aucune tâche avec une échéance à exporter.");
    return;
  }
  telecharger(`${nomHorodate(prefixe)}.ics`, icsDesTaches(avec), "text/calendar");
  actions?.annoncer(`${avec.length} tâche${avec.length > 1 ? "s" : ""} exportée${avec.length > 1 ? "s" : ""} : importez le fichier dans votre agenda.`);
}

/** Section « Tâches » de la fiche d'un dossier. */
export function remplirTachesFiche(
  dossierId: string,
  nomDossier: string,
  corps: HTMLElement,
  titre: HTMLElement,
  changees: (taches: Tache[]) => void,
): void {
  // Relue à l'ouverture : une tâche a pu être créée ou cochée ailleurs (bandeau, Aujourd'hui, calendrier).
  let liste: Tache[] = [];
  const majTitre = () => {
    const n = liste.filter((t) => !t.faiteLe).length;
    titre.textContent = `Tâches (${n})`;
  };
  const remplacer = (t: Tache) => {
    liste = liste.map((x) => (x.id === t.id ? t : x));
    dessiner();
  };

  const ligne = (t: Tache): HTMLLIElement => {
    const li = el("li", t.faiteLe ? "tache faite" : "tache");
    const texte = el("input", "tache-texte");
    texte.value = t.texte;
    texte.setAttribute("aria-label", "Texte de la tâche");
    texte.addEventListener("change", async () => {
      if (!texte.value.trim()) return void (texte.value = t.texte);
      remplacer(await envoyer<Tache>({ type: "modifierTache", dossierId, tacheId: t.id, texte: texte.value }));
    });
    texte.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") texte.blur();
    });
    const date = el("input", "tache-date");
    date.type = "date";
    date.value = t.echeance ?? "";
    date.title = "Échéance (facultative)";
    date.setAttribute("aria-label", "Échéance");
    date.addEventListener("change", async () => remplacer(await envoyer<Tache>({ type: "modifierTache", dossierId, tacheId: t.id, echeance: date.value })));
    li.append(caseTache(dossierId, t, remplacer), texte, date);
    if (t.echeance && !t.faiteLe) {
      const q = quandTache(t.echeance);
      li.append(el("span", q.retard ? "tache-quand retard" : "tache-quand", q.texte));
    }
    if (t.faiteLe) li.append(el("span", "tache-quand", `faite le ${new Date(t.faiteLe).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`));
    if (t.mail) {
      const m = el("button", "lien petit", "mail");
      m.type = "button";
      m.title = `Ouvrir le mail « ${t.mail.sujet || "(sans objet)"} »`;
      const id = t.mail.headerMessageId;
      m.addEventListener("click", () => actions?.ouvrirMail(id));
      li.append(m);
    } else if (t.rendezVous) li.append(el("span", "badge-rdv", "rendez-vous"));
    const g = boutonGoogle({ tache: t, dossier: nomDossier });
    if (g && !t.faiteLe) li.append(g);
    const suppr = el("button", "retirer", "×");
    suppr.type = "button";
    suppr.title = "Supprimer la tâche";
    suppr.setAttribute("aria-label", suppr.title);
    suppr.addEventListener("click", async () => {
      await envoyer({ type: "supprimerTache", dossierId, tacheId: t.id });
      liste = liste.filter((x) => x.id !== t.id);
      dessiner();
    });
    li.append(suppr);
    return li;
  };

  // Ajout : texte, échéance facultative, Entrée.
  const ajout = el("form", "ajout-tache");
  const nouveau = el("input");
  nouveau.placeholder = "Nouvelle tâche… (Entrée pour l'ajouter)";
  nouveau.setAttribute("aria-label", "Nouvelle tâche");
  const quand = el("input");
  quand.type = "date";
  quand.title = "Échéance (facultative)";
  quand.setAttribute("aria-label", "Échéance de la nouvelle tâche");
  const ajouter = el("button", "secondaire petit", "Ajouter");
  ajouter.type = "submit";
  ajout.append(nouveau, quand, ajouter);
  ajout.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!nouveau.value.trim()) return;
    const t = await envoyer<Tache>({ type: "ajouterTache", dossierId, texte: nouveau.value, ...(quand.value ? { echeance: quand.value } : {}) });
    liste.push(t);
    nouveau.value = "";
    quand.value = "";
    dessiner();
    nouveau.focus();
  });

  const dessiner = () => {
    majTitre();
    changees(liste);
    const tries = trierTaches(liste.map((tache) => ({ tache }))).map((x) => x.tache);
    const aFaire = tries.filter((t) => !t.faiteLe);
    const faites = tries.filter((t) => t.faiteLe).reverse();
    const ul = el("ul", "taches");
    ul.append(...aFaire.map(ligne));
    const blocs: HTMLElement[] = [ajout, aFaire.length ? ul : el("p", "vide", "Rien à faire.")];
    if (faites.length) {
      const d = el("details", "taches-faites");
      d.append(el("summary", "", `Faites (${faites.length})`));
      const ulf = el("ul", "taches");
      ulf.append(...faites.map(ligne));
      d.append(ulf);
      blocs.push(d);
    }
    if (aFaire.some((t) => t.echeance)) {
      const exp = el("button", "lien petit", "Exporter les tâches à échéance (.ics)");
      exp.type = "button";
      exp.title = "Fichier à importer dans Google Agenda ou Thunderbird : une copie, sans mise à jour ensuite";
      exp.addEventListener("click", () => exporterIcs(aFaire.map((tache) => ({ tache, dossier: nomDossier })), `argos-taches-${nomDossier.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`));
      blocs.push(exp);
    }
    corps.replaceChildren(...blocs);
  };
  corps.replaceChildren(el("p", "vide", "Lecture des tâches…"));
  void envoyer<Tache[]>({ type: "tachesDuDossier", dossierId })
    .then((t) => {
      liste = t;
      dessiner();
    })
    .catch((e) => actions?.erreur(e));
}

/** Liste « Tâches » d'Aujourd'hui : échéance aujourd'hui ou passée, à cocher sur place. */
export function listeTachesAujourdhui(taches: TacheAffichee[], apres: () => void): HTMLElement {
  if (!taches.length) return el("p", "vide", "Aucune tâche pour aujourd'hui ni demain.");
  const ul = el("ul", "taches taches-aujourdhui");
  for (const t of taches) {
    const li = el("li", "tache");
    const q = quandTache(t.tache.echeance!);
    const dossier = el("button", "lien", t.dossier);
    dossier.type = "button";
    dossier.title = "Ouvrir la fiche du dossier";
    dossier.prepend(marqueDomaine(t.domaine, 12));
    dossier.addEventListener("click", () => actions?.ouvrirDossier(t.dossierId));
    li.append(caseTache(t.dossierId, t.tache, () => apres()), el("span", "tache-libelle", t.tache.texte), el("span", q.retard ? "tache-quand retard" : "tache-quand", q.texte), dossier);
    ul.append(li);
  }
  return ul;
}

/** Une tâche dans le calendrier : case à cocher et texte (un clic sur le texte ouvre le dossier). */
export function puceTache(t: TacheAffichee, apres: () => void): HTMLElement {
  const p = el("span", t.tache.faiteLe ? "tache-puce faite" : "tache-puce");
  p.style.setProperty("--c", t.domaine.couleur);
  const lien = el("button", "", t.tache.texte);
  lien.type = "button";
  lien.title = `Tâche — ${t.dossier} (ouvrir la fiche)`;
  lien.addEventListener("click", () => actions?.ouvrirDossier(t.dossierId));
  p.append(caseTache(t.dossierId, t.tache, () => apres()), lien);
  return p;
}
