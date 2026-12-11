// Vue « Applications Grist » de l'onglet (1.7) : les lignes d'une table Grist en tuiles ou en liste,
// d'après une copie relue si elle a plus de 30 minutes ; détail d'une ligne ; ouverture dans Grist ;
// liaison d'une ligne à un dossier d'Argos. Et le bloc « Grist » de la fiche d'un dossier relié.
// Contenu de Grist affiché en texte seul.

import { envoyer, type DomainesEtDossiers } from "./messages";
import type { AppGrist, AppVueGrist, FicheGrist, GristDuDossier, PersonneGrist, VueGrist } from "./grist-commun";
import { icone, type NomIcone } from "./icones";
import { marqueDomaine } from "./icones-domaines";
import { messageErreur } from "./retours";
import { confirmer } from "./ui";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

function bouton(cls: string, txt: string, ic?: NomIcone): HTMLButtonElement {
  const b = el("button", cls, txt);
  b.type = "button";
  if (ic) b.prepend(icone(ic, 14));
  return b;
}

/** Liens d'une fiche Grist vers les pages d'Argos (établissement, annuaire). */
export interface LiensArgos {
  ouvrirEtablissement: (uai: string) => void;
  ouvrirContact: (email: string) => void;
  /** Fiche de l'annuaire existante ? */
  contactConnu: (email: string) => boolean;
  /** Après « + Annuaire » : l'onglet relit l'annuaire. */
  contactAjoute: () => Promise<void>;
}

export interface ContexteVueGrist extends LiensArgos {
  donnees: () => DomainesEtDossiers;
  /** Fenêtre de choix d'un dossier (sans Général). */
  choisirDossier: (description: string, apres: (dossierId: string) => void) => void;
  ouvrirDossier: (id: string) => void;
  ouvrirOptions: () => void;
  /** Une application (premier niveau : la liste des applications si absent). */
  ouvrirApp: (appId?: string) => void;
  /** Dossiers relus après une création ou une liaison (arbre). */
  relire: () => Promise<void>;
  /** Carte (MapLibre) dans `zone` ; `surClic` reçoit l'id du point. */
  monterCarte: (zone: HTMLElement, points: { id: string; nom: string; detail?: string; lat: number; lon: number }[], surClic: (id: string) => void) => void;
  estAJour: () => boolean;
}

/** Application affichée (absente : la liste des applications). */
let appCourante: string | undefined;
const CLE_AFFICHAGE = "argos.gristAffichage";
const CLE_ETAT = "argos.gristEtat";
const CLE_GROUPE = "argos.gristGroupe";

let vue: VueGrist | null = null;
let recherche = "";

const sans = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const heure = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

function ouvrirDansGrist(url: string): void {
  void envoyer({ type: "ouvrirDansNavigateur", url }).catch(console.error);
}

function libelleOuvrir(v: VueGrist | null): string {
  return v?.ouvrirDans === "navigateur" ? "Ouvrir dans le navigateur" : "Ouvrir dans Grist";
}

/**
 * La vue : sans `appId`, la liste des applications (premier niveau) ; sinon les lignes de l'une.
 * `relire` : relit dans Grist (toutes les applications).
 */
export async function afficherVueGrist(contenu: HTMLElement, ctx: ContexteVueGrist, appId?: string, relire = false): Promise<void> {
  if (appCourante !== appId) recherche = "";
  appCourante = appId;
  if (!vue || relire) contenu.replaceChildren(el("h1", "", "Applications"), el("p", "vide", relire ? "Lecture de Grist…" : "Chargement…"));
  try {
    vue = await envoyer<VueGrist>({ type: "vueGrist", relire });
  } catch (e) {
    if (ctx.estAJour()) contenu.replaceChildren(el("h1", "", "Applications"), messageErreur("Les applications Grist n'ont pas pu être lues.", e));
    return;
  }
  if (!ctx.estAJour()) return;
  dessiner(contenu, ctx);
}

/** Lu il y a… / erreur de lecture d'une application. */
function texteLecture(av: AppVueGrist): { texte: string; erreur: boolean } {
  const c = av.copie;
  if (c.erreur) return { texte: `Lecture impossible : ${c.erreur}${c.luLe ? ` (copie du ${heure(c.luLe)})` : ""}`, erreur: true };
  return { texte: c.luLe ? `Lu le ${heure(c.luLe)}` : "Pas encore lu", erreur: false };
}

/** Avertissement : désactivé, ou clé absente (la copie reste consultable). */
function avertissement(v: VueGrist, ctx: ContexteVueGrist): HTMLElement[] {
  if (v.actif && v.permission && v.cle && v.apps.length) return [];
  const p = el("p", "vide", !v.apps.length ? "Aucune application Grist pour l'instant." : "Les applications Grist sont désactivées, ou la clé d'API manque : la dernière copie est affichée.");
  const b = bouton("secondaire", "Régler dans Options");
  b.addEventListener("click", ctx.ouvrirOptions);
  p.append(" ", b);
  return [p];
}

function dessiner(contenu: HTMLElement, ctx: ContexteVueGrist): void {
  const v = vue!;
  const av = appCourante ? v.apps.find((a) => a.app.id === appCourante) : undefined;
  if (!av) return dessinerListe(contenu, ctx);
  const entete = el("div", "entete-grist");
  const fil = el("div", "fil-grist");
  const retour = bouton("lien", "Applications");
  retour.addEventListener("click", () => ctx.ouvrirApp());
  fil.append(retour, el("span", "aide", " › "));
  const titre = el("h1", "", av.app.nom);
  entete.append(titre);

  const barre = el("div", "barre-dossiers");
  const segments = (actuel: string, choix: [string, string, NomIcone?][], aide: string, choisir: (id: string) => void) => {
    const g = el("div", "segments");
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", aide);
    for (const [id, libelle, ic] of choix) {
      const b = bouton(id === actuel ? "segment actif" : "segment", libelle, ic);
      b.setAttribute("aria-pressed", String(id === actuel));
      b.addEventListener("click", () => {
        choisir(id);
        dessiner(contenu, ctx);
      });
      g.append(b);
    }
    return g;
  };

  const cleEtat = `${CLE_ETAT}.${av.app.id}`;
  const etat = localStorage.getItem(cleEtat) ?? "";
  const valeursEtat = av.copie.etat?.valeurs ?? [];
  if (valeursEtat.length) barre.append(segments(etat, [["", "Tous"], ...valeursEtat.map((x): [string, string] => [x, x])], av.copie.etat!.libelle, (id) => localStorage.setItem(cleEtat, id)));
  // Carte : seulement si des lignes ont un établissement placé (annuaire d'Argos).
  const avecCarte = av.copie.fiches.some((f) => f.position);
  const voulu = localStorage.getItem(CLE_AFFICHAGE);
  const affichage = voulu === "liste" ? "liste" : voulu === "carte" && avecCarte ? "carte" : "tuiles";
  barre.append(
    segments(
      affichage,
      [["tuiles", "Tuiles", "tuiles"], ["liste", "Liste", "liste"], ...(avecCarte ? ([["carte", "Carte", "batiment"]] as [string, string, NomIcone][]) : [])],
      "Affichage",
      (id) => localStorage.setItem(CLE_AFFICHAGE, id),
    ),
  );
  // Regroupement par département (établissement de la ligne).
  const avecDepartements = affichage !== "carte" && av.copie.fiches.some((f) => f.departement);
  const groupe = avecDepartements && localStorage.getItem(CLE_GROUPE) === "departement";
  if (avecDepartements) barre.append(segments(groupe ? "departement" : "", [["", "Sans regroupement"], ["departement", "Par département"]], "Regroupement", (id) => localStorage.setItem(CLE_GROUPE, id)));

  const champ = el("input", "recherche-grist");
  champ.type = "search";
  champ.placeholder = `Chercher dans ${av.app.nom}…`;
  champ.value = recherche;
  champ.setAttribute("aria-label", champ.placeholder);
  barre.append(champ);

  const lecture = el("div", "lecture-grist");
  const relire = bouton("secondaire petit", "Relire", "actualiser");
  relire.title = "Relit le document dans Grist (sinon : à l'ouverture, si la copie a plus de 30 minutes)";
  relire.addEventListener("click", () => void afficherVueGrist(contenu, ctx, appCourante, true));
  const ouvrirApp = bouton("secondaire petit", libelleOuvrir(v), "tableur");
  ouvrirApp.addEventListener("click", () => ouvrirDansGrist(av.app.adresse));
  const lu = texteLecture(av);
  lecture.append(el("span", lu.erreur ? "aide conv-erreur" : "aide", lu.texte), relire, ouvrirApp);
  entete.append(lecture);

  const corps = el("div");
  const remplir = () => {
    const t = sans(recherche.trim());
    const fiches = av.copie.fiches.filter(
      (f) =>
        (!etat || f.etat === etat) &&
        (!t || sans([f.titre, f.etat ?? "", ...f.appoint.map((x) => x.valeur), ...f.personnes.map((p) => `${p.nom} ${p.email}`), ...f.champs.map((c) => c.valeur), av.liens[f.ligne]?.nom ?? ""].join(" ")).includes(t)),
    );
    if (!av.copie.fiches.length) corps.replaceChildren(el("p", "vide", av.copie.erreur ? "Aucune copie : la lecture a échoué." : "Aucune ligne."));
    else if (!fiches.length) corps.replaceChildren(el("p", "vide", "Aucune ligne avec ces filtres."));
    else if (affichage === "carte") {
      const zone = el("div", "carte");
      corps.replaceChildren(zone);
      const points = fiches
        .filter((f) => f.position)
        .map((f) => ({ id: String(f.ligne), nom: f.titre, ...(f.etat ? { detail: f.etat } : {}), lat: f.position!.lat, lon: f.position!.lon }));
      if (points.length < fiches.length) corps.append(el("p", "aide", `${fiches.length - points.length} ligne(s) sans établissement placé ne sont pas sur la carte.`));
      ctx.monterCarte(zone, points, (id) => {
        const f = fiches.find((x) => String(x.ligne) === id);
        if (f) ouvrirDetail(f, av, ctx, contenu);
      });
    } else {
      // Par département : un groupe par département, « Sans département » à la fin.
      const parDep = new Map<string, FicheGrist[]>();
      for (const f of fiches) {
        const k = groupe ? (f.departement ?? "") : "";
        parDep.set(k, [...(parDep.get(k) ?? []), f]);
      }
      const groupes = [...parDep].sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b, "fr")));
      const blocs: HTMLElement[] = [];
      for (const [dep, l] of groupes) {
        if (groupe) blocs.push(el("h2", "groupe-grist", `${dep || "Sans département"} (${l.length})`));
        if (affichage === "liste") blocs.push(listeFiches(l, av, ctx, contenu));
        else {
          const g = el("div", "tuiles-fiche tuiles-dossiers");
          for (const f of l) g.append(tuile(f, av, ctx, contenu));
          blocs.push(g);
        }
      }
      corps.replaceChildren(...blocs);
    }
  };
  champ.addEventListener("input", () => {
    recherche = champ.value;
    remplir();
  });
  remplir();
  const compte = el("p", "aide", `${av.copie.fiches.length} ligne${av.copie.fiches.length > 1 ? "s" : ""} · ${Object.keys(av.liens).length} reliée${Object.keys(av.liens).length > 1 ? "s" : ""} à un dossier`);
  const avertis = (av.copie.avertissements ?? []).map((a) => el("p", "aide avertissement-grist", a));
  contenu.replaceChildren(fil, entete, ...avertissement(v, ctx), ...avertis, barre, compte, corps);
}

/** Premier niveau : une tuile par application ; un clic y entre. */
function dessinerListe(contenu: HTMLElement, ctx: ContexteVueGrist): void {
  const v = vue!;
  const entete = el("div", "entete-grist");
  entete.append(el("h1", "", "Applications"));
  if (v.apps.length) {
    const lecture = el("div", "lecture-grist");
    const relire = bouton("secondaire petit", "Tout relire", "actualiser");
    relire.title = "Relit toutes les applications dans Grist";
    relire.addEventListener("click", () => void afficherVueGrist(contenu, ctx, undefined, true));
    const regler = bouton("secondaire petit", "Régler…");
    regler.addEventListener("click", ctx.ouvrirOptions);
    lecture.append(relire, regler);
    entete.append(lecture);
  }
  const grille = el("div", "tuiles-fiche tuiles-dossiers tuiles-applis");
  for (const av of v.apps) {
    const b = el("button", "tuile-fiche tuile-dossier tuile-appli");
    b.type = "button";
    const tete = el("span", "tuile-titre");
    tete.append(icone("tableur", 16), el("span", "tuile-nom", av.app.nom));
    b.append(tete);
    const n = av.copie.fiches.length;
    const reliees = Object.keys(av.liens).length;
    const aTraiter = Object.values(av.liens).reduce((t, l) => t + l.aTraiter, 0);
    b.append(el("span", "tuile-resume", `${n} ligne${n > 1 ? "s" : ""} · ${reliees} reliée${reliees > 1 ? "s" : ""} à un dossier`));
    if (aTraiter) b.append(el("span", "tuile-activite", `${aTraiter} conversation${aTraiter > 1 ? "s" : ""} à traiter`));
    const lu = texteLecture(av);
    b.append(el("span", lu.erreur ? "tuile-resume conv-erreur" : "tuile-resume", lu.texte));
    b.addEventListener("click", () => ctx.ouvrirApp(av.app.id));
    grille.append(b);
  }
  contenu.replaceChildren(entete, ...avertissement(v, ctx), ...(v.apps.length ? [grille] : []));
}

function puceDossier(lien: AppVueGrist["liens"][number], ctx: ContexteVueGrist): HTMLElement {
  const dom = ctx.donnees().domaines.find((d) => d.id === lien.domaineId);
  const s = el("span", "grist-dossier");
  s.append(marqueDomaine(dom, 12), el("span", "", lien.nom));
  if (lien.aTraiter) s.append(el("span", "compteur", String(lien.aTraiter)));
  s.title = `Dossier d'Argos relié${lien.aTraiter ? ` : ${lien.aTraiter} à traiter` : ""}`;
  return s;
}

function tuile(f: FicheGrist, av: AppVueGrist, ctx: ContexteVueGrist, contenu: HTMLElement): HTMLElement {
  const b = el("button", "tuile-fiche tuile-dossier tuile-grist");
  b.type = "button";
  const tete = el("span", "tuile-titre");
  tete.append(el("span", "tuile-nom", f.titre));
  if (f.etat) tete.append(el("span", "pastille-etat", f.etat));
  b.append(tete);
  if (f.appoint.length) {
    const l = el("span", "tuile-resume", f.appoint.map((x) => x.valeur).join(" · "));
    l.title = f.appoint.map((x) => `${x.libelle} : ${x.valeur}`).join("\n");
    b.append(l);
  }
  if (f.personnes.length) b.append(el("span", "tuile-resume", f.personnes.map((p) => p.nom).join(", ")));
  const lien = av.liens[f.ligne];
  if (lien) b.append(puceDossier(lien, ctx));
  b.addEventListener("click", () => ouvrirDetail(f, av, ctx, contenu));
  return b;
}

function listeFiches(fiches: FicheGrist[], av: AppVueGrist, ctx: ContexteVueGrist, contenu: HTMLElement): HTMLElement {
  const table = el("table", "resume tableau-grist");
  const tete = el("tr");
  const cols = av.copie.fiches[0]?.appoint.map((x) => x.libelle) ?? [];
  for (const t of ["", ...(av.copie.etat ? [av.copie.etat.libelle] : []), ...av.app.appoint.map((_, i) => cols[i] ?? ""), "Dossier"]) tete.append(el("th", "", t));
  const thead = el("thead");
  thead.append(tete);
  const tbody = el("tbody");
  for (const f of fiches) {
    const tr = el("tr");
    const nom = el("td");
    const b = bouton("lien", f.titre);
    b.addEventListener("click", () => ouvrirDetail(f, av, ctx, contenu));
    nom.append(b);
    tr.append(nom);
    if (av.copie.etat) tr.append(el("td", "", f.etat ?? ""));
    for (let i = 0; i < av.app.appoint.length; i++) tr.append(el("td", "", f.appoint.find((x) => x.libelle === cols[i])?.valeur ?? ""));
    const td = el("td");
    const lien = av.liens[f.ligne];
    if (lien) {
      const o = bouton("lien", "");
      o.append(puceDossier(lien, ctx));
      o.addEventListener("click", () => ctx.ouvrirDossier(lien.dossierId));
      td.append(o);
    }
    tr.append(td);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  return table;
}

/** Détail d'une ligne : toutes les colonnes montrées, personnes, tables liées, liaison au dossier. */
function ouvrirDetail(f: FicheGrist, av: AppVueGrist, ctx: ContexteVueGrist, contenu: HTMLElement): void {
  const dlg = el("dialog", "dialogue boite detail-grist");
  const form = el("form");
  form.method = "dialog";
  const titre = el("h2", "", f.titre);
  if (f.etat) titre.append(" ", el("span", "pastille-etat", f.etat));
  form.append(titre, el("p", "aide", `${av.app.nom} · ${av.app.table}, ligne ${f.ligne}`));
  form.append(corpsFiche(f, ctx, () => dlg.close()));

  // Liaison au dossier d'Argos.
  const liaison = el("div", "liaison-grist");
  const lien = av.liens[f.ligne];
  const fermerPuis = async (action: () => Promise<unknown>) => {
    try {
      await action();
      dlg.close();
      await ctx.relire();
      await afficherVueGrist(contenu, ctx, appCourante);
    } catch (e) {
      liaison.append(el("p", "conv-erreur", e instanceof Error ? e.message : String(e)));
    }
  };
  if (lien) {
    liaison.append(el("span", "aide", "Relié au dossier "), puceDossier(lien, ctx));
    const ouvrir = bouton("secondaire petit", "Ouvrir le dossier");
    ouvrir.addEventListener("click", () => {
      dlg.close();
      ctx.ouvrirDossier(lien.dossierId);
    });
    const delier = bouton("lien", "Délier");
    delier.addEventListener("click", () => void fermerPuis(() => envoyer({ type: "delierGrist", dossierId: lien.dossierId })));
    liaison.append(ouvrir, delier);
  } else {
    const existant = bouton("secondaire petit", "Relier à un dossier…", "dossier");
    existant.addEventListener("click", () => {
      dlg.close();
      ctx.choisirDossier(`Relier « ${f.titre} » (${av.app.nom}) à un dossier`, (dossierId) =>
        void envoyer({ type: "relierGrist", appId: av.app.id, ligne: f.ligne, dossierId })
          .then(() => ctx.relire())
          .then(() => afficherVueGrist(contenu, ctx, appCourante))
          .catch(console.error),
      );
    });
    const domaines = ctx.donnees().domaines;
    const domaine = el("select");
    domaine.setAttribute("aria-label", "Domaine du nouveau dossier");
    for (const d of domaines) domaine.append(Object.assign(el("option", "", d.nom), { value: d.id }));
    domaine.value = av.app.domaineId && domaines.some((d) => d.id === av.app.domaineId) ? av.app.domaineId : (domaines[0]?.id ?? "");
    const creer = bouton("secondaire petit", "Créer un dossier dans", "plus");
    creer.disabled = !domaines.length;
    // Dossier créé : relu par l'onglet, puis ouvert.
    creer.addEventListener("click", async () => {
      creer.disabled = true;
      try {
        const r = await envoyer<{ dossierId: string }>({ type: "relierGrist", appId: av.app.id, ligne: f.ligne, domaineId: domaine.value });
        dlg.close();
        await ctx.relire();
        ctx.ouvrirDossier(r.dossierId);
      } catch (e) {
        creer.disabled = false;
        liaison.append(el("p", "conv-erreur", e instanceof Error ? e.message : String(e)));
      }
    });
    liaison.append(existant, creer, domaine);
  }
  form.append(el("h3", "", "Dossier d'Argos"), liaison);

  const actions = el("div", "actions");
  const ouvrir = bouton("secondaire", libelleOuvrir(vue), "tableur");
  ouvrir.addEventListener("click", () => ouvrirDansGrist(f.lien ?? av.app.adresse));
  const fermer = Object.assign(bouton("primaire", "Fermer"), { type: "submit" as const });
  actions.append(ouvrir, fermer);
  form.append(actions);
  dlg.append(form);
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

/** Lien vers la fiche d'un établissement d'Argos. */
function lienEtab(e: { uai: string; nom: string }, liens: LiensArgos, avant?: () => void): HTMLElement {
  const b = bouton("lien", e.nom, "batiment");
  b.title = `Fiche de l'établissement ${e.uai} dans Argos`;
  b.addEventListener("click", () => {
    avant?.();
    liens.ouvrirEtablissement(e.uai);
  });
  return b;
}

/** Lien vers la fiche de l'annuaire, ou « + Annuaire » si la personne n'y est pas. */
function lienPersonne(p: PersonneGrist, liens: LiensArgos, avant?: () => void): HTMLElement {
  const s = el("span", "personne-grist");
  if (liens.contactConnu(p.email)) {
    const b = bouton("lien", p.nom, "personnes");
    b.title = `${p.email} : fiche de l'annuaire`;
    b.addEventListener("click", () => {
      avant?.();
      liens.ouvrirContact(p.email);
    });
    s.append(b);
    return s;
  }
  s.append(el("span", "", p.nom));
  s.title = p.email;
  const ajouter = bouton("lien petit", "+ Annuaire");
  ajouter.title = `Ajouter ${p.email} à l'annuaire (${p.fonction})`;
  ajouter.addEventListener("click", async () => {
    ajouter.disabled = true;
    try {
      await envoyer({ type: "ajouterContactGrist", personne: p });
      await liens.contactAjoute();
      s.replaceWith(lienPersonne(p, liens, avant));
    } catch (e) {
      ajouter.disabled = false;
      ajouter.textContent = e instanceof Error ? e.message : String(e);
    }
  });
  s.append(" ", ajouter);
  return s;
}

/** Colonnes (avec liens vers Argos), personnes et tables liées d'une ligne. `avant` : avant de quitter (fermer une fenêtre). */
function corpsFiche(f: FicheGrist, liens: LiensArgos, avant?: () => void): HTMLElement {
  const corps = el("div", "corps-grist");
  if (f.champs.length) {
    const dl = el("dl", "champs-grist");
    for (const c of f.champs) {
      const dd = el("dd");
      if (c.etabs?.length) c.etabs.forEach((e, i) => dd.append(...(i ? [", "] : []), lienEtab(e, liens, avant)));
      else if (c.gens?.length) c.gens.forEach((p, i) => dd.append(...(i ? [", "] : []), lienPersonne(p, liens, avant)));
      else dd.textContent = c.valeur;
      dl.append(el("dt", "", c.libelle), dd);
    }
    corps.append(dl);
  }
  if (f.personnes.length) {
    corps.append(el("h3", "", "Personnes"));
    const ul = el("ul", "personnes-grist");
    for (const p of f.personnes) {
      const li = el("li");
      li.append(lienPersonne(p, liens, avant), el("span", "aide", ` ${p.email} · ${p.fonction}`));
      ul.append(li);
    }
    corps.append(ul);
  }
  for (const l of f.liees) {
    corps.append(el("h3", "", `${l.table} (${l.lignes.length})`));
    if (!l.lignes.length) continue;
    const t = el("table", "resume");
    const tr = el("tr");
    for (const c of l.colonnes) tr.append(el("th", "", c));
    const thead = el("thead");
    thead.append(tr);
    const tbody = el("tbody");
    for (const ligne of l.lignes) {
      const r = el("tr");
      for (const v of ligne) r.append(el("td", "", v));
      tbody.append(r);
    }
    t.append(thead, tbody);
    corps.append(t);
  }
  return corps;
}

/**
 * Section « Grist » de la fiche d'un dossier relié : la ligne entière, à jour (copie de moins de
 * 30 minutes), avec ses liens vers Argos ; « Ouvrir dans Grist », « Délier ». `resume` : texte de la tuile.
 */
export function remplirSectionGrist(
  dossierId: string,
  corps: HTMLElement,
  titre: HTMLElement,
  liens: LiensArgos & { apresDelier: () => void; resume: (texte: string, alerte?: boolean) => void },
): void {
  corps.replaceChildren(el("p", "vide", "Lecture de Grist…"));
  void envoyer<GristDuDossier | null>({ type: "gristDuDossier", dossierId })
    .then((g) => {
      if (!g) {
        corps.replaceChildren(el("p", "vide", "Ce dossier n'est plus relié à une application Grist."));
        return;
      }
      titre.textContent = `Grist : ${g.app.nom}`;
      const tete = el("div", "bloc-grist-tete");
      if (g.fiche) tete.append(el("strong", "", g.fiche.titre), ...(g.fiche.etat ? [el("span", "pastille-etat", g.fiche.etat)] : []));
      tete.append(el("span", g.erreur ? "aide conv-erreur" : "aide", g.erreur ? `Lecture impossible : ${g.erreur}` : g.luLe ? `Lu le ${heure(g.luLe)}` : ""));
      const boutons = el("span", "bloc-grist-boutons");
      const ouvrir = bouton("lien", libelleOuvrir(vue), "tableur");
      ouvrir.addEventListener("click", () => ouvrirDansGrist(g.fiche?.lien ?? g.app.adresse));
      const delier = bouton("lien", "Délier");
      delier.addEventListener("click", async () => {
        if (!(await confirmer(`Délier ce dossier de sa ligne « ${g.app.nom} » ? Rien ne change dans Grist ni dans le dossier.`, { titre: "Délier de Grist", ok: "Délier" }))) return;
        await envoyer({ type: "delierGrist", dossierId });
        liens.apresDelier();
      });
      boutons.append(ouvrir, delier);
      tete.append(boutons);
      corps.replaceChildren(tete, g.fiche ? corpsFiche(g.fiche, liens) : el("p", "vide", "Ligne introuvable dans la copie (supprimée dans Grist ?)."));
      liens.resume(g.fiche ? [g.app.nom, g.fiche.etat ?? "", ...g.fiche.personnes.map((p) => p.nom)].filter(Boolean).join(" · ") : "Ligne introuvable", !g.fiche);
    })
    .catch((e) => corps.replaceChildren(messageErreur("Grist n'a pas pu être lu.", e)));
}
