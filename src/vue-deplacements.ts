// Déplacements côté pages : fenêtre de saisie (parcours, km, OM, frais), section de la fiche,
// synthèses (page du domaine, vue globale), encart d'Aujourd'hui, carte d'Options (domicile, rectorat).
// Calculs : deplacements.ts ; stockage : background.ts (Dossier.deplacements).

import { envoyer, type DeplacementSaisi } from "./messages";
import {
  ETAPES_FRAIS,
  ETAPES_OM,
  anneeScolaire,
  aFaire,
  communes,
  csvDeplacements,
  estimerKm,
  labelFrais,
  labelOM,
  lieuEtablissement,
  resumeParcours,
  roleDuDomaine,
  type LieuxDeplacement,
  type LigneDeplacement,
} from "./deplacements";
import { avecSuggestions } from "./suggestions";
import { marqueDomaine } from "./icones-domaines";
import { telecharger, nomHorodate } from "./sauvegarde";
import { confirmer } from "./ui";
import type { Deplacement, DepartDeplacement, Domaine, Etablissement, EtapeFrais, EtapeOM, LieuDeplacement } from "./types";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

/** Ce que l'onglet fournit. */
export interface ContexteDeplacements {
  etablissements(): Etablissement[];
  /** Dossiers ouverts (ni Généraux ni archivés) dont un champ Établissement vaut cet UAI. */
  dossiersDeLUai(uai: string): { id: string; nom: string; domaineId: string }[];
  domaine(id: string): Domaine | undefined;
  domaineDuDossier(dossierId: string): string | undefined;
  /** Options, carte « Mon profil ». */
  ouvrirProfil(): void;
  ouvrirDossier(id: string): void;
  annoncer(message: string): void;
  erreur(e: unknown): void;
  /** Un déplacement a changé (l'onglet relit ses dossiers). */
  changes(): void;
}
let ctx: ContexteDeplacements | null = null;
export function definirContexteDeplacements(c: ContexteDeplacements): void {
  ctx = c;
}

function jourLocal(n = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const jourCourt = (j: string) => new Date(`${j}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const dateDuDeplacement = (d: Deplacement) => (d.dateRetour ? `${jourCourt(d.date)} → ${jourCourt(d.dateRetour)}` : jourCourt(d.date));
const texteKm = (d: Deplacement) => (d.km === undefined ? "km ?" : `${d.kmEstimes ? "≈ " : ""}${d.km} km`);

/** Lieux de résidence personnelle et administrative, relus au besoin (une page ouverte longtemps peut les voir changer). */
async function lireLieux(): Promise<LieuxDeplacement> {
  return envoyer<LieuxDeplacement>({ type: "lieuxDeplacement" });
}

// ---------------------------------------------------------------------------
// Saisie d'un lieu : un établissement de l'annuaire, une commune (position approchée), ou un texte libre
// ---------------------------------------------------------------------------

export interface SaisieLieu {
  element: HTMLElement;
  input: HTMLInputElement;
  lire(): LieuDeplacement | undefined;
}

/** Libellés proposés → lieu. Recalculé à chaque ouverture de fenêtre (liste des établissements à jour). */
function catalogueLieux(avecEtablissements: boolean): Map<string, LieuDeplacement> {
  const cat = new Map<string, LieuDeplacement>();
  const etabs = ctx?.etablissements() ?? [];
  if (avecEtablissements) {
    for (const e of etabs.filter((x) => !x.section)) {
      const lieu = lieuEtablissement(e);
      cat.set(cat.has(lieu.libelle) ? `${lieu.libelle} (${e.uai})` : lieu.libelle, lieu);
    }
  }
  for (const [cle, c] of communes(etabs)) cat.set(cle, { libelle: c.commune, lat: c.lat, lon: c.lon });
  return cat;
}

export function saisieLieu(initial: LieuDeplacement | undefined, opts: { placeholder: string; etablissements: boolean; surChangement?: () => void }): SaisieLieu {
  const cat = catalogueLieux(opts.etablissements);
  const input = el("input");
  input.placeholder = opts.placeholder;
  input.value = initial?.libelle ?? "";
  let courant = initial;
  const element = avecSuggestions(input, () => [...cat.keys()]);
  const relire = () => {
    const v = input.value.trim();
    const connu = cat.get(v);
    if (connu) {
      courant = connu;
      input.value = connu.libelle;
    } else if (!courant || courant.libelle !== v) courant = v ? { libelle: v } : undefined; // texte libre : pas de position
    input.title = courant?.lat != null ? (courant.uai ? "Établissement de l'annuaire (position connue)" : "Position approchée : centre de la commune") : v ? "Lieu sans position : les km ne peuvent pas être estimés" : "";
    opts.surChangement?.();
  };
  input.addEventListener("change", relire);
  return { element, input, lire: () => courant };
}

// ---------------------------------------------------------------------------
// Fenêtre de saisie d'un déplacement
// ---------------------------------------------------------------------------

/** Dernières étapes choisies, reprises pour le déplacement suivant. */
const CLE_DEFAUTS = "argos.deplacementDefauts";
function defauts(): { om: EtapeOM; frais: EtapeFrais; depart: "domicile" | "rectorat" } {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_DEFAUTS) ?? "{}") as Partial<ReturnType<typeof defauts>>;
    return { om: v.om ?? "a_demander", frais: v.frais ?? "a_saisir", depart: v.depart === "rectorat" ? "rectorat" : "domicile" };
  } catch {
    return { om: "a_demander", frais: "a_saisir", depart: "domicile" };
  }
}

export interface OuvertureDeplacement {
  /** Dossier qui le garde (celui de la fiche, ou celui qui l'a créé pour une modification). */
  dossierId: string;
  existant?: Deplacement;
  /** Nouveau : première étape proposée (établissement du dossier), date, objet, rendez-vous d'origine. */
  etape?: LieuDeplacement;
  date?: string;
  objet?: string;
  rendezVous?: Deplacement["rendezVous"];
  apres(): void;
}

export async function ouvrirDeplacement(o: OuvertureDeplacement): Promise<void> {
  const lieux = await lireLieux();
  const x = o.existant;
  const def = defauts();
  const dlg = el("dialog", "dialogue large editeur-deplacement");
  const form = el("form");
  const champ = (libelle: string, controle: HTMLElement, cls = "saisie") => {
    const l = el("label", cls);
    l.append(el("span", "", libelle), controle);
    return l;
  };

  const date = Object.assign(el("input"), { type: "date", required: true, value: x?.date ?? o.date ?? jourLocal(0) });
  const dateRetour = Object.assign(el("input"), { type: "date", value: x?.dateRetour ?? "" });
  const objet = Object.assign(el("input"), { value: x?.objet ?? o.objet ?? "", placeholder: "Ex. : visite de classe, réunion de labo", autocomplete: "off" });

  // Départ : résidence personnelle, résidence administrative de chaque rôle (Mon profil), autre lieu.
  const depart = el("select");
  const roles = lieux.administratives ?? [];
  const aRenseigner = "à renseigner dans Options → Mon profil";
  depart.append(new Option(lieux.domicile ? `Lieu de résidence personnelle (${lieux.domicile.libelle})` : `Lieu de résidence personnelle (${aRenseigner})`, "domicile"));
  if (!roles.length) depart.append(new Option(`Lieu de résidence administrative (${aRenseigner})`, "rectorat"));
  for (const r of roles) {
    const precision = [roles.length > 1 ? r.fonction : "", r.lieu?.libelle ?? aRenseigner].filter(Boolean).join(", ");
    depart.append(new Option(`Lieu de résidence administrative (${precision})`, `rectorat:${r.roleId}`));
  }
  depart.append(new Option("Autre…", "autre"));
  const valeurRectorat = (roleId: string | undefined) => {
    const id = roleId && roles.some((r) => r.roleId === roleId) ? roleId : roleDuDomaine(lieux, ctx?.domaineDuDossier(o.dossierId));
    return id ? `rectorat:${id}` : "rectorat";
  };
  if (x) depart.value = x.depart.type === "rectorat" ? valeurRectorat(x.depart.roleId) : x.depart.type;
  else depart.value = def.depart === "rectorat" || (!lieux.domicile && roles.length) ? valeurRectorat(undefined) : "domicile";
  const autre = saisieLieu(x?.depart.type === "autre" ? x.depart.lieu : undefined, { placeholder: "Lieu de départ : établissement, commune ou adresse", etablissements: true, surChangement: () => maj() });
  const blocAutre = champ("Départ de", autre.element);
  const departActuel = (): DepartDeplacement | undefined => {
    if (depart.value === "domicile") return { type: "domicile" };
    if (depart.value.startsWith("rectorat")) {
      const roleId = depart.value.split(":")[1];
      return { type: "rectorat", ...(roleId ? { roleId } : {}) };
    }
    const l = autre.lire();
    return l ? { type: "autre", lieu: l } : undefined;
  };

  // Étapes
  const listeEtapes = el("ol", "etapes-deplacement");
  const etapes: SaisieLieu[] = [];
  const ajouterEtape = (l?: LieuDeplacement, focus = false) => {
    const s = saisieLieu(l, { placeholder: "Établissement, commune ou adresse", etablissements: true, surChangement: () => maj() });
    etapes.push(s);
    const li = el("li");
    const retirer = el("button", "retirer", "×");
    retirer.type = "button";
    retirer.title = "Retirer cette étape";
    retirer.setAttribute("aria-label", "Retirer cette étape");
    retirer.addEventListener("click", () => {
      if (etapes.length < 2) return;
      etapes.splice(etapes.indexOf(s), 1);
      li.remove();
      maj();
    });
    li.append(s.element, retirer);
    listeEtapes.append(li);
    if (focus) s.input.focus();
  };
  for (const l of x?.etapes ?? (o.etape ? [o.etape] : [undefined])) ajouterEtape(l);
  const plusEtape = el("button", "secondaire petit", "+ Étape");
  plusEtape.type = "button";
  plusEtape.addEventListener("click", () => ajouterEtape(undefined, true));
  const retour = Object.assign(el("input"), { type: "checkbox", checked: x ? x.retour : true });
  const lRetour = el("label", "case");
  lRetour.append(retour, document.createTextNode(" Retour au point de départ"));
  retour.addEventListener("change", () => maj());

  // Km : saisis, ou l'estimation (vol d'oiseau × 1,3) acceptée.
  const km = Object.assign(el("input"), { type: "number", min: "0", step: "1", inputMode: "numeric", value: x?.km !== undefined ? String(x.km) : "" });
  let kmEstimes = !!x?.kmEstimes;
  km.addEventListener("input", () => (kmEstimes = false));
  const estimation = el("span", "aide estimation-km");
  const utiliser = el("button", "lien petit", "Utiliser");
  utiliser.type = "button";
  let estime: number | undefined;
  utiliser.addEventListener("click", () => {
    if (estime === undefined) return;
    km.value = String(estime);
    kmEstimes = true;
  });
  const ligneKm = el("div", "ligne-reglage");
  ligneKm.append(km, el("span", "", "km"), estimation, utiliser);

  // OM et frais
  const om = el("select");
  om.append(...ETAPES_OM.map((e) => new Option(e.label, e.id)));
  om.value = x?.om ?? def.om;
  const omNumero = Object.assign(el("input"), { value: x?.omNumero ?? "", placeholder: "N° (facultatif)", autocomplete: "off" });
  omNumero.className = "om-numero";
  const ligneOM = el("div", "ligne-reglage");
  ligneOM.append(om, omNumero);
  const frais = el("select");
  frais.append(...ETAPES_FRAIS.map((e) => new Option(e.label, e.id)));
  frais.value = x?.frais ?? def.frais;
  om.addEventListener("change", () => (omNumero.hidden = om.value === "sans"));
  omNumero.hidden = om.value === "sans";

  // Autres dossiers visités (établissement d'une étape) : le déplacement y apparaît aussi.
  const blocAussi = el("fieldset", "saisie aussi-deplacement");
  const aussiChoisis = new Set(x?.aussi ?? []);
  const aussiVus = new Set<string>(x?.aussi ?? []);
  const note = Object.assign(el("textarea"), { rows: 2, value: x?.note ?? "", placeholder: "Note (facultative)" });

  const maj = () => {
    blocAutre.hidden = depart.value !== "autre";
    const d = departActuel();
    const lus = etapes.map((s) => s.lire()).filter((l): l is LieuDeplacement => !!l);
    estime = d && lus.length ? estimerKm({ depart: d, etapes: lus, retour: retour.checked }, lieux) : undefined;
    estimation.textContent =
      estime !== undefined
        ? `Estimation : ${estime} km (vol d'oiseau × 1,3)`
        : "Pas d'estimation : un lieu n'a pas de position (adresse libre, ou lieu de résidence non renseigné). Saisissez les km.";
    utiliser.hidden = estime === undefined;
    if (kmEstimes && estime !== undefined) km.value = String(estime);
    // Dossiers visités : ceux dont l'établissement est une étape (nouveaux cochés d'office).
    const proposes = new Map<string, { id: string; nom: string; domaineId: string }>();
    for (const l of lus) if (l.uai) for (const dos of ctx?.dossiersDeLUai(l.uai) ?? []) if (dos.id !== o.dossierId) proposes.set(dos.id, dos);
    for (const id of proposes.keys()) {
      if (!aussiVus.has(id)) aussiChoisis.add(id);
      aussiVus.add(id);
    }
    blocAussi.replaceChildren(el("legend", "", "Compter aussi pour"));
    for (const dos of proposes.values()) {
      const c = Object.assign(el("input"), { type: "checkbox", checked: aussiChoisis.has(dos.id) });
      c.addEventListener("change", () => (c.checked ? aussiChoisis.add(dos.id) : aussiChoisis.delete(dos.id)));
      const lab = el("label", "case");
      const dom = ctx?.domaine(dos.domaineId);
      lab.append(c, document.createTextNode(" "), ...(dom ? [marqueDomaine(dom, 12)] : []), document.createTextNode(` ${dos.nom}`));
      blocAussi.append(lab);
    }
    blocAussi.append(el("small", "aide", "Le déplacement apparaît aussi dans ces dossiers ; ses km ne comptent qu'une fois."));
    blocAussi.hidden = !proposes.size;
    for (const id of [...aussiChoisis]) if (!proposes.has(id)) aussiChoisis.delete(id);
  };
  depart.addEventListener("change", maj);

  const erreur = el("p", "conv-erreur");
  erreur.hidden = true;
  const annuler = Object.assign(el("button", "secondaire", "Annuler"), { type: "button" });
  const valider = Object.assign(el("button", "primaire", x ? "Enregistrer" : "Ajouter le déplacement"), { type: "submit" });
  const boutons = el("div", "actions");
  if (x) {
    const supprimer = Object.assign(el("button", "danger", "Supprimer…"), { type: "button" });
    supprimer.addEventListener("click", async () => {
      if (!(await confirmer(`Supprimer le déplacement du ${jourCourt(x.date)} ?`, { titre: "Supprimer le déplacement", ok: "Supprimer" }))) return;
      try {
        await envoyer({ type: "supprimerDeplacement", dossierId: o.dossierId, deplacementId: x.id });
        dlg.close();
        ctx?.annoncer("Déplacement supprimé.");
        ctx?.changes();
        o.apres();
      } catch (e) {
        ctx?.erreur(e);
      }
    });
    boutons.append(supprimer);
  }
  boutons.append(annuler, valider);

  const dates = el("div", "ligne-champs");
  dates.append(champ("Date", date), champ("Retour le (si plusieurs jours)", dateRetour));
  const parcours = el("fieldset", "saisie parcours");
  parcours.append(el("legend", "", "Parcours"), champ("Départ", depart), blocAutre, el("span", "libelle-etapes", "Étapes"), listeEtapes, plusEtape, lRetour);
  const suivi = el("div", "ligne-champs");
  suivi.append(champ("Ordre de mission", ligneOM), champ("Frais", frais));
  form.append(el("h2", "", x ? "Modifier le déplacement" : "Nouveau déplacement"), dates, champ("Objet", objet), parcours, champ("Km", ligneKm), suivi, blocAussi, champ("Note", note), erreur, boutons);
  dlg.append(form);
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  annuler.addEventListener("click", () => dlg.close());
  maj();

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const d = departActuel();
    const lus = etapes.map((s) => s.lire()).filter((l): l is LieuDeplacement => !!l);
    const valeurKm = km.value.trim() === "" ? (estime !== undefined ? estime : undefined) : Number(km.value);
    const saisie: DeplacementSaisi = {
      ...(x ? { id: x.id } : {}),
      date: date.value,
      ...(dateRetour.value ? { dateRetour: dateRetour.value } : {}),
      objet: objet.value,
      depart: d ?? { type: "autre", lieu: { libelle: "" } },
      etapes: lus,
      retour: retour.checked,
      ...(valeurKm !== undefined ? { km: valeurKm } : {}),
      ...(valeurKm !== undefined && (kmEstimes || km.value.trim() === "") ? { kmEstimes: true } : {}),
      om: om.value as EtapeOM,
      ...(omNumero.value.trim() ? { omNumero: omNumero.value } : {}),
      frais: frais.value as EtapeFrais,
      ...(note.value.trim() ? { note: note.value } : {}),
      ...(aussiChoisis.size ? { aussi: [...aussiChoisis] } : {}),
      ...(o.rendezVous ? { rendezVous: o.rendezVous } : {}),
    };
    try {
      await envoyer({ type: "enregistrerDeplacement", dossierId: o.dossierId, deplacement: saisie });
      if (!x) localStorage.setItem(CLE_DEFAUTS, JSON.stringify({ om: saisie.om, frais: saisie.frais, depart: d?.type === "rectorat" ? "rectorat" : "domicile" }));
      dlg.close();
      ctx?.annoncer(x ? "Déplacement enregistré." : "Déplacement ajouté.");
      ctx?.changes();
      o.apres();
    } catch (e) {
      erreur.textContent = e instanceof Error ? e.message : String(e);
      erreur.hidden = false;
    }
  });
  dlg.showModal();
  (x ? objet : etapes[0]?.lire() ? objet : (etapes[0]?.input ?? objet)).focus();
}

// ---------------------------------------------------------------------------
// Sélecteurs rapides (OM, frais) d'une ligne
// ---------------------------------------------------------------------------

function selecteurEtape(l: LigneDeplacement, quoi: "om" | "frais", apres: () => void): HTMLSelectElement {
  const s = el("select", `etape-deplacement ${quoi}`);
  const liste = quoi === "om" ? ETAPES_OM : ETAPES_FRAIS;
  s.append(...liste.map((e) => new Option(e.label, e.id)));
  s.value = l.deplacement[quoi];
  s.setAttribute("aria-label", quoi === "om" ? "Ordre de mission" : "Frais");
  const marquer = () => s.classList.toggle("a-faire", !!liste.find((e) => e.id === s.value)?.aFaire);
  marquer();
  s.addEventListener("change", async () => {
    try {
      await envoyer({ type: "etapesDeplacement", dossierId: l.dossierId, deplacementId: l.deplacement.id, [quoi]: s.value });
      (l.deplacement as unknown as Record<string, string>)[quoi] = s.value;
      marquer();
      ctx?.changes();
      apres();
    } catch (e) {
      ctx?.erreur(e);
    }
  });
  return s;
}

// ---------------------------------------------------------------------------
// Section « Déplacements » de la fiche d'un dossier
// ---------------------------------------------------------------------------

export function remplirDeplacementsFiche(
  dossierId: string,
  etape: LieuDeplacement | undefined,
  corps: HTMLElement,
  titre: HTMLElement,
  changees: (lignes: LigneDeplacement[]) => void,
): void {
  const charger = async () => {
    const [lignes, lieux] = await Promise.all([envoyer<LigneDeplacement[]>({ type: "deplacementsDuDossier", dossierId }), lireLieux()]);
    titre.textContent = `Déplacements (${lignes.length})`;
    changees(lignes);
    const nouveau = el("button", "secondaire petit", "+ Déplacement");
    nouveau.type = "button";
    nouveau.addEventListener("click", () => void ouvrirDeplacement({ dossierId, ...(etape ? { etape } : {}), apres: () => void charger() }).catch((e) => ctx?.erreur(e)));
    const haut = el("div", "boutons");
    haut.append(nouveau);
    if (!lignes.length) {
      corps.replaceChildren(haut, el("p", "vide", "Aucun déplacement. « + Déplacement » : date, parcours, km, ordre de mission et frais."));
      return;
    }
    const ul = el("ul", "deplacements-liste");
    for (const l of lignes) ul.append(ligneFiche(l, dossierId, lieux, () => void charger()));
    const annee = anneeScolaire(jourLocal(0));
    const deLAnnee = lignes.filter((l) => anneeScolaire(l.deplacement.date) === annee);
    const totalKm = deLAnnee.reduce((t, l) => t + (l.deplacement.km ?? 0), 0);
    corps.replaceChildren(haut, el("p", "aide", `Année scolaire ${annee} : ${deLAnnee.length} déplacement${deLAnnee.length > 1 ? "s" : ""}, ${totalKm} km.`), ul);
  };
  void charger().catch((e) => ctx?.erreur(e));
}

function ligneFiche(l: LigneDeplacement, dossierId: string, lieux: LieuxDeplacement, recharger: () => void): HTMLLIElement {
  const d = l.deplacement;
  const af = aFaire(d, jourLocal(0));
  const li = el("li", af.om || af.frais ? "deplacement a-faire" : "deplacement");
  const tete = el("div", "deplacement-tete");
  const modifier = el("button", "lien deplacement-objet", `${dateDuDeplacement(d)} · ${d.objet || "Déplacement"}`);
  modifier.type = "button";
  modifier.title = "Modifier ce déplacement";
  modifier.addEventListener("click", () => void ouvrirDeplacement({ dossierId: l.dossierId, existant: d, apres: recharger }).catch((e) => ctx?.erreur(e)));
  tete.append(modifier, el("span", "deplacement-km", texteKm(d)), selecteurEtape(l, "om", recharger), selecteurEtape(l, "frais", recharger));
  li.append(tete, el("div", "aide deplacement-parcours", resumeParcours(d, lieux)));
  // Créé dans un autre dossier, ou compté aussi ailleurs : on le dit.
  const autres = [...(l.dossierId !== dossierId ? [{ id: l.dossierId, nom: l.dossier }] : []), ...l.aussi.filter((x) => x.id !== dossierId)];
  if (autres.length) {
    const p = el("div", "aide deplacement-aussi", "Aussi pour : ");
    autres.forEach((x, i) => {
      const b = el("button", "lien", x.nom);
      b.type = "button";
      b.addEventListener("click", () => ctx?.ouvrirDossier(x.id));
      p.append(...(i ? [document.createTextNode(", ")] : []), b);
    });
    li.append(p);
  }
  if (d.note) li.append(el("div", "aide", d.note));
  return li;
}

/** Résumé de la tuile « Déplacements » : nombre cette année, km, ce qui reste à faire. */
export function resumeDeplacements(lignes: LigneDeplacement[]): { texte: string; alerte: boolean } {
  if (!lignes.length) return { texte: "Aucun déplacement", alerte: false };
  const annee = anneeScolaire(jourLocal(0));
  const deLAnnee = lignes.filter((l) => anneeScolaire(l.deplacement.date) === annee);
  const km = deLAnnee.reduce((t, l) => t + (l.deplacement.km ?? 0), 0);
  const jour = jourLocal(0);
  const restants = lignes.filter((l) => {
    const f = aFaire(l.deplacement, jour);
    return f.om || f.frais;
  }).length;
  return { texte: `${deLAnnee.length} cette année · ${km} km${restants ? ` · ${restants} à faire` : ""}`, alerte: restants > 0 };
}

// ---------------------------------------------------------------------------
// Synthèse : page du domaine (domaineId) ou vue globale (tous les domaines)
// ---------------------------------------------------------------------------

const CLE_PERIODE = "argos.deplacementsPeriode";

export function syntheseDeplacements(opts: { domaineId?: string }): HTMLElement {
  const zone = el("div", "synthese-deplacements");
  zone.append(el("p", "vide", "Lecture des déplacements…"));
  let domaineFiltre = "";
  const dessiner = async () => {
    const [toutes, lieux] = await Promise.all([
      envoyer<LigneDeplacement[]>({ type: "listerDeplacements", ...(opts.domaineId ? { domaineId: opts.domaineId } : {}) }),
      lireLieux(),
    ]);
    const depart = opts.domaineId ? ligneDepartHabituel(opts.domaineId, lieux) : null;
    if (!toutes.length) {
      zone.replaceChildren(...(depart ? [depart] : []), el("p", "vide", opts.domaineId ? "Aucun déplacement dans ce domaine. On les ajoute dans la fiche d'un dossier (section Déplacements)." : "Aucun déplacement. On les ajoute dans la fiche d'un dossier (section Déplacements), dans un domaine qui les a activés."));
      return;
    }
    const jour = jourLocal(0);
    const annees = [...new Set(toutes.map((l) => anneeScolaire(l.deplacement.date)))].sort().reverse();
    let periode = localStorage.getItem(CLE_PERIODE) ?? anneeScolaire(jour);
    if (periode !== "toutes" && !annees.includes(periode)) periode = annees[0];

    const barre = el("div", "barre-dossiers");
    const choixPeriode = el("select");
    choixPeriode.setAttribute("aria-label", "Période");
    choixPeriode.append(...annees.map((a) => new Option(`Année scolaire ${a}`, a)), new Option("Toutes les années", "toutes"));
    choixPeriode.value = periode;
    choixPeriode.addEventListener("change", () => {
      localStorage.setItem(CLE_PERIODE, choixPeriode.value);
      void dessiner().catch((e) => ctx?.erreur(e));
    });
    barre.append(choixPeriode);
    const domainesPresents = [...new Set(toutes.flatMap((l) => [l.domaineId, ...l.aussi.map((x) => x.domaineId)]))];
    if (!opts.domaineId && domainesPresents.length > 1) {
      const choixDomaine = el("select");
      choixDomaine.setAttribute("aria-label", "Domaine");
      choixDomaine.append(new Option("Tous les domaines", ""), ...domainesPresents.map((id) => new Option(ctx?.domaine(id)?.nom ?? "?", id)));
      choixDomaine.value = domainesPresents.includes(domaineFiltre) ? domaineFiltre : "";
      choixDomaine.addEventListener("change", () => {
        domaineFiltre = choixDomaine.value;
        void dessiner().catch((e) => ctx?.erreur(e));
      });
      barre.append(choixDomaine);
    }
    const lignes = toutes.filter(
      (l) =>
        (periode === "toutes" || anneeScolaire(l.deplacement.date) === periode) &&
        (!domaineFiltre || l.domaineId === domaineFiltre || l.aussi.some((x) => x.domaineId === domaineFiltre)),
    );
    const csv = el("button", "secondaire petit", "Exporter (CSV)…");
    csv.type = "button";
    csv.title = "Les déplacements affichés, dans un tableur (pour préparer une saisie de frais ou un bilan)";
    csv.addEventListener("click", () => telecharger(`${nomHorodate("argos-deplacements")}.csv`, csvDeplacements(lignes, lieux, (id) => ctx?.domaine(id)?.nom ?? ""), "text/csv;charset=utf-8"));
    barre.append(csv);

    const km = lignes.reduce((t, l) => t + (l.deplacement.km ?? 0), 0);
    const estimes = lignes.filter((l) => l.deplacement.kmEstimes).length;
    const sansKm = lignes.filter((l) => l.deplacement.km === undefined).length;
    const om = lignes.filter((l) => aFaire(l.deplacement, jour).om).length;
    const frais = lignes.filter((l) => aFaire(l.deplacement, jour).frais).length;
    const bilan = el("p", "bilan-deplacements");
    bilan.append(
      el("strong", "", `${lignes.length} déplacement${lignes.length > 1 ? "s" : ""} · ${km} km`),
      document.createTextNode(
        [estimes ? `dont ${estimes} estimé${estimes > 1 ? "s" : ""} à vol d'oiseau` : "", sansKm ? `${sansKm} sans km` : ""].filter(Boolean).map((x) => ` · ${x}`).join(""),
      ),
    );
    const restants = el("p", om || frais ? "a-faire-deplacements alerte" : "a-faire-deplacements", om || frais ? `À faire : ${[om ? `${om} OM à demander` : "", frais ? `${frais} frais à saisir` : ""].filter(Boolean).join(" · ")}` : "Rien à faire.");

    const table = el("table", "resume deplacements-table");
    const tete = el("tr");
    for (const t of ["Date", ...(opts.domaineId ? [] : ["Domaine"]), "Dossier", "Objet", "Parcours"]) tete.append(el("th", "", t));
    tete.append(el("th", "nombre", "Km"), el("th", "", "OM"), el("th", "", "Frais"));
    table.append(el("thead"), el("tbody"));
    table.tHead!.append(tete);
    for (const l of lignes) {
      const d = l.deplacement;
      const af = aFaire(d, jour);
      const tr = el("tr", af.om || af.frais ? "a-faire" : "");
      const tdDate = el("td");
      const b = el("button", "lien", dateDuDeplacement(d));
      b.type = "button";
      b.title = "Modifier ce déplacement";
      b.addEventListener("click", () => void ouvrirDeplacement({ dossierId: l.dossierId, existant: d, apres: () => void dessiner() }).catch((e) => ctx?.erreur(e)));
      tdDate.append(b);
      tr.append(tdDate);
      if (!opts.domaineId) {
        const dom = ctx?.domaine(l.domaineId);
        const td = el("td", "cellule-domaine");
        if (dom) td.append(marqueDomaine(dom), document.createTextNode(dom.nom));
        tr.append(td);
      }
      const tdDossier = el("td");
      [{ id: l.dossierId, nom: l.dossier }, ...l.aussi].forEach((x, i) => {
        const lien = el("button", "lien", x.nom);
        lien.type = "button";
        lien.addEventListener("click", () => ctx?.ouvrirDossier(x.id));
        tdDossier.append(...(i ? [document.createTextNode(", ")] : []), lien);
      });
      const tdOM = el("td", af.om ? "etape alerte" : "etape", labelOM(d.om) + (d.omNumero ? ` (${d.omNumero})` : ""));
      const tdFrais = el("td", af.frais ? "etape alerte" : "etape", labelFrais(d.frais));
      tr.append(tdDossier, el("td", "", d.objet), el("td", "parcours-court", resumeParcours(d, lieux)), el("td", "nombre", d.km === undefined ? "—" : `${d.kmEstimes ? "≈ " : ""}${d.km}`), tdOM, tdFrais);
      table.tBodies[0].append(tr);
    }
    zone.replaceChildren(...(depart ? [depart] : []), barre, bilan, restants, lignes.length ? table : el("p", "vide", "Aucun déplacement sur cette période."));
  };
  void dessiner().catch((e) => ctx?.erreur(e));
  return zone;
}

/** Page du domaine : de quelle résidence partent ses déplacements (rôle qui le couvre, sinon principal). */
function ligneDepartHabituel(domaineId: string, lieux: LieuxDeplacement): HTMLElement {
  const p = el("p", "aide depart-habituel");
  const roleId = roleDuDomaine(lieux, domaineId);
  const role = lieux.administratives?.find((r) => r.roleId === roleId);
  if (!role) p.append(document.createTextNode("Départ habituel : aucun rôle dans votre profil (résidence administrative à renseigner). "));
  else {
    const couvre = role.domaines.includes(domaineId);
    p.append(
      document.createTextNode("Départ habituel : résidence administrative de "),
      el("strong", "", role.fonction || "votre rôle"),
      document.createTextNode(` (${role.lieu?.libelle ?? "lieu à renseigner"})${couvre ? "" : ", rôle principal : aucun rôle ne couvre ce domaine"}. `),
    );
  }
  const lien = el("button", "lien", "Mon profil");
  lien.type = "button";
  lien.addEventListener("click", () => ctx?.ouvrirProfil());
  p.append(lien);
  return p;
}

// ---------------------------------------------------------------------------
// Aujourd'hui : OM à demander (déplacement dans les 15 jours), frais à saisir (déplacement passé)
// ---------------------------------------------------------------------------

export async function encartDeplacements(lieux?: LieuxDeplacement): Promise<HTMLElement | null> {
  const lignes = await envoyer<LigneDeplacement[]>({ type: "listerDeplacements" });
  const jour = jourLocal(0);
  const om = lignes.filter((l) => aFaire(l.deplacement, jour).om).reverse(); // le plus proche d'abord
  const frais = lignes.filter((l) => aFaire(l.deplacement, jour).frais);
  if (!om.length && !frais.length) return null;
  const lx = lieux ?? (await lireLieux());
  const bloc = el("div", "encart-deplacements");
  const groupe = (titre: string, liste: LigneDeplacement[], quoi: "om" | "frais", suivant: EtapeOM | EtapeFrais, libelle: string) => {
    if (!liste.length) return;
    bloc.append(el("h3", "", `${titre} (${liste.length})`));
    const ul = el("ul", "deplacements-liste");
    for (const l of liste) {
      const d = l.deplacement;
      const li = el("li", "deplacement");
      const tete = el("div", "deplacement-tete");
      const ouvrir = el("button", "lien", `${dateDuDeplacement(d)} · ${d.objet || l.dossier}`);
      ouvrir.type = "button";
      ouvrir.title = resumeParcours(d, lx);
      ouvrir.addEventListener("click", () => ctx?.ouvrirDossier(l.dossierId));
      const fait = el("button", "secondaire petit", libelle);
      fait.type = "button";
      fait.addEventListener("click", async () => {
        try {
          await envoyer({ type: "etapesDeplacement", dossierId: l.dossierId, deplacementId: d.id, [quoi]: suivant });
          li.remove();
          ctx?.annoncer(`${dateDuDeplacement(d)} : ${quoi === "om" ? labelOM(suivant as EtapeOM) : labelFrais(suivant as EtapeFrais)}.`);
          ctx?.changes();
        } catch (e) {
          ctx?.erreur(e);
        }
      });
      tete.append(ouvrir, el("span", "aide", l.dossier), el("span", "deplacement-km", texteKm(d)), fait);
      li.append(tete);
      ul.append(li);
    }
    bloc.append(ul);
  };
  groupe("Ordres de mission à demander", om, "om", "demande", "OM demandé");
  groupe("Frais de déplacement à saisir", frais, "frais", "saisi", "Frais saisis");
  return bloc;
}
