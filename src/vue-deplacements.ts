// Déplacements côté pages : fenêtre de saisie (parcours, km, OM, frais), section de la fiche,
// synthèses (page du domaine, vue globale), encart d'Aujourd'hui, carte d'Options (domicile, rectorat).
// Calculs : deplacements.ts ; stockage : background.ts (Dossier.deplacements).

import { envoyer, type DeplacementSaisi } from "./messages";
import {
  ORIGINE_IGN,
  decoderPolyline,
  pointsParcours,
  pointsPositionnes,
  type AdresseIgn,
  type ResultatItineraire,
  ETAPES_FRAIS,
  ETAPES_OM,
  anneeScolaire,
  aFaireLigne,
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
  /** Carte affichée : l'onglet la détruit quand on change de vue (une seule à la fois). */
  carteMontee(carte: { detruire(): void }): void;
  ouvrirDossier(id: string): void;
  /** Toast ; avec un dossier : bouton « Ouvrir ». */
  annoncer(message: string, dossierId?: string): void;
  erreur(e: unknown): void;
  /** Un déplacement a changé (l'onglet relit ses dossiers). */
  changes(): void;
  /** Domaines qui activent les déplacements. */
  domainesAvecDeplacements(): string[];
  /** Nom d'un dossier (Général : « Domaine (sans dossier précis) »). */
  nomDossier(id: string): string;
  /** Fenêtre « Classer… » limitée aux domaines à déplacements (Général compris). */
  choisirDossier(domaine: string | undefined, apres: (dossierId: string) => void): void;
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
const dureeLisible = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`);
const jourCourt = (j: string) => new Date(`${j}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const dateDuDeplacement = (d: Deplacement) => (d.dateRetour ? `${jourCourt(d.date)} → ${jourCourt(d.dateRetour)}` : jourCourt(d.date));
const texteKm = (d: Deplacement) => (d.km === undefined ? "km ?" : `${d.kmEstimes ? "≈ " : ""}${d.km} km${d.kmIgn ? " (route)" : ""}`);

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

export function saisieLieu(
  initial: LieuDeplacement | undefined,
  opts: { placeholder: string; etablissements: boolean; surChangement?: () => void; ign?: boolean },
): SaisieLieu {
  const cat = catalogueLieux(opts.etablissements);
  const input = el("input");
  input.placeholder = opts.placeholder;
  input.value = initial?.libelle ?? "";
  let courant = initial;
  const champ = avecSuggestions(input, () => [...cat.keys()]);
  // Adresse libre sans position : « Localiser (IGN) » envoie le texte tapé, propose 5 adresses.
  const localiser = el("button", "lien petit localiser-ign", "Localiser (IGN)");
  localiser.type = "button";
  localiser.title = "Envoie le texte tapé au géocodage de l'IGN (data.geopf.fr) et propose des adresses";
  const choix = el("ul", "choix-ign");
  choix.hidden = true;
  const titre = () => {
    const v = input.value.trim();
    input.title = courant?.lat != null
      ? courant.uai ? "Établissement de l'annuaire (position connue)" : courant.ign ? "Adresse localisée par l'IGN" : "Position approchée : centre de la commune"
      : v ? "Lieu sans position : les km ne peuvent pas être estimés" : "";
    localiser.hidden = !opts.ign || !v || courant?.lat != null;
  };
  const relire = () => {
    const v = input.value.trim();
    const connu = cat.get(v);
    if (connu) {
      courant = connu;
      input.value = connu.libelle;
    } else if (!courant || courant.libelle !== v) courant = v ? { libelle: v } : undefined; // texte libre : pas de position
    choix.hidden = true;
    titre();
    opts.surChangement?.();
  };
  input.addEventListener("change", relire);
  localiser.addEventListener("click", async () => {
    localiser.disabled = true;
    choix.replaceChildren(el("li", "aide", "Recherche à l'IGN…"));
    choix.hidden = false;
    try {
      const adresses = await envoyer<AdresseIgn[]>({ type: "geocoderIgn", q: input.value });
      choix.replaceChildren();
      if (!adresses.length) choix.append(el("li", "aide", "Aucune adresse trouvée : précisez la rue et la commune."));
      for (const a of adresses) {
        const b = el("button", "lien", a.libelle);
        b.type = "button";
        b.addEventListener("click", () => {
          // Établissement de l'annuaire sans position : il garde son nom et son UAI.
          courant = courant?.uai ? { ...courant, lat: a.lat, lon: a.lon, ign: true } : { libelle: a.libelle, lat: a.lat, lon: a.lon, ign: true };
          input.value = courant.libelle;
          choix.hidden = true;
          titre();
          opts.surChangement?.();
        });
        const li = el("li");
        li.append(b);
        choix.append(li);
      }
    } catch (e) {
      choix.replaceChildren(el("li", "conv-erreur", e instanceof Error ? e.message : String(e)));
    } finally {
      localiser.disabled = false;
    }
  });
  titre();
  const element = el("span", "saisie-lieu");
  element.append(champ, localiser, choix);
  return { element, input, lire: () => courant };
}

/** État du service de l'IGN (activé dans Options et autorisé), lu une fois par page. */
/**
 * Première saisie d'un déplacement, IGN jamais choisi : le proposer une fois.
 * Fenêtre maison : la permission doit être demandée dans le clic lui-même.
 */
async function proposerIgn(): Promise<boolean> {
  const e = await envoyer<{ choisi: boolean }>({ type: "etatIgn" }).catch(() => ({ choisi: true }));
  if (e.choisi) return false;
  return new Promise<boolean>((resolve) => {
    const dlg = el("dialog", "dialogue");
    const oui = Object.assign(el("button", "primaire", "Oui, par la route"), { type: "button" });
    const non = Object.assign(el("button", "secondaire", "Non, estimer sur cet ordinateur"), { type: "button" });
    const actions = el("div", "actions");
    actions.append(non, oui);
    const message = el("p", "conv-erreur");
    message.hidden = true;
    dlg.append(
      el("h2", "", "Calculer les km par la route ?"),
      el("p", "", "Argos peut demander l'itinéraire à l'IGN (data.geopf.fr, service public) : les km et le tracé se remplissent seuls à chaque déplacement, et les adresses libres peuvent être localisées."),
      el("p", "aide", "Ce qui part : les coordonnées des points du parcours (dont votre lieu de résidence), et le texte d'une adresse que vous localisez. Jamais de nom, de dossier ni d'objet. Sinon, Argos estime à vol d'oiseau, sans rien envoyer. Modifiable dans Options → Données → Itinéraires (IGN)."),
      message,
      actions,
    );
    let reponse = false;
    oui.addEventListener("click", async () => {
      let accordee = false;
      try {
        accordee = await messenger.permissions.request({ origins: [ORIGINE_IGN] });
      } catch (err) {
        console.error("Argos : permission IGN", err);
      }
      if (!accordee) {
        message.textContent = "Thunderbird n'a pas donné l'autorisation de joindre data.geopf.fr.";
        message.hidden = false;
        return;
      }
      await envoyer({ type: "reglerIgn", actif: true });
      etatIgnLu = null;
      reponse = true;
      dlg.close();
    });
    non.addEventListener("click", async () => {
      await envoyer({ type: "reglerIgn", actif: false }).catch(() => {});
      dlg.close();
    });
    dlg.addEventListener("close", () => {
      dlg.remove();
      resolve(reponse);
    });
    document.body.append(dlg);
    dlg.showModal();
    oui.focus();
  });
}

let etatIgnLu: Promise<boolean> | null = null;
export function ignDisponible(): Promise<boolean> {
  etatIgnLu ??= envoyer<{ actif: boolean; permission: boolean }>({ type: "etatIgn" })
    .then((e) => e.actif && e.permission)
    .catch(() => false);
  return etatIgnLu;
}

// ---------------------------------------------------------------------------
// Fenêtre de saisie d'un déplacement
// ---------------------------------------------------------------------------

/** Dernières étapes choisies, reprises pour le déplacement suivant. */
const CLE_DEFAUTS = "argos.deplacementDefauts";
function defauts(): { om: EtapeOM; frais: EtapeFrais; depart: "domicile" | "rectorat"; omPermanent?: string } {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_DEFAUTS) ?? "{}") as Partial<ReturnType<typeof defauts>>;
    return {
      om: v.om ?? "a_demander",
      frais: v.frais ?? "a_saisir",
      depart: v.depart === "rectorat" ? "rectorat" : "domicile",
      ...(typeof v.omPermanent === "string" ? { omPermanent: v.omPermanent } : {}),
    };
  } catch {
    return { om: "a_demander", frais: "a_saisir", depart: "domicile" };
  }
}

export interface OuvertureDeplacement {
  /**
   * Dossier qui le garde (celui de la fiche, ou celui qui l'a créé pour une modification).
   * Absent (vue Déplacements, page du domaine) : choisi dans la fenêtre (« Pour le dossier »).
   */
  dossierId?: string;
  /** Sans dossier : domaine proposé d'office dans le choix du dossier. */
  domaine?: string;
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
  const ign = (await ignDisponible()) || (await proposerIgn());
  const x = o.existant;
  const def = defauts();
  // Dossier qui garde le déplacement : donné, ou choisi ici (proposé d'après la première étape tant qu'on n'a pas choisi).
  let dossierId = o.dossierId ?? "";
  let dossierChoisi = !!o.dossierId;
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
    const id = roleId && roles.some((r) => r.roleId === roleId) ? roleId : roleDuDomaine(lieux, dossierId ? ctx?.domaineDuDossier(dossierId) : o.domaine);
    return id ? `rectorat:${id}` : "rectorat";
  };
  if (x) depart.value = x.depart.type === "rectorat" ? valeurRectorat(x.depart.roleId) : x.depart.type;
  else depart.value = def.depart === "rectorat" || (!lieux.domicile && roles.length) ? valeurRectorat(undefined) : "domicile";
  const autre = saisieLieu(x?.depart.type === "autre" ? x.depart.lieu : undefined, { placeholder: "Lieu de départ : établissement, commune ou adresse", etablissements: true, ign, surChangement: () => maj() });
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
    const s = saisieLieu(l, { placeholder: "Établissement, commune ou adresse", etablissements: true, ign, surChangement: () => maj() });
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

  // Points du parcours en cours de saisie, s'ils sont tous placés (sinon undefined).
  const pointsActuels = () => {
    const d = departActuel();
    const lus = etapes.map((s) => s.lire()).filter((l): l is LieuDeplacement => !!l);
    return d && lus.length ? pointsPositionnes({ depart: d, etapes: lus, retour: retour.checked }, lieux) : undefined;
  };

  // Km : IGN activé, calculés par la route dès que le parcours est complet (et à chaque changement) ;
  // sinon, ou si l'IGN ne répond pas, estimation à vol d'oiseau. Toujours modifiables à la main.
  const km = Object.assign(el("input"), { type: "number", min: "0", step: "1", inputMode: "numeric", value: x?.km !== undefined ? String(x.km) : "" });
  let kmEstimes = !!x?.kmEstimes;
  let kmIgn = !!x?.kmIgn;
  let trace = x?.trace ?? "";
  // Km tapés à la main : gardés quand l'itinéraire arrive pour le parcours d'origine.
  let kmSaisis = !!x && x.km !== undefined && !kmEstimes && !kmIgn;
  // Parcours de l'itinéraire gardé, et du dernier calcul demandé (un échec n'est pas relancé en boucle).
  let cleCalcul = "";
  let cleDemandee = "";
  let cleInitiale = "";
  let echecIgn = false;
  const cleParcours = () => JSON.stringify(pointsActuels() ?? []);
  const infoRoute = el("span", "aide info-route");
  const reessayer = Object.assign(el("button", "lien petit", "Réessayer"), { type: "button", hidden: true });
  const prendreRoute = Object.assign(el("button", "lien petit", "Utiliser les km de la route"), { type: "button", hidden: true });
  let kmRoute: number | undefined;
  km.addEventListener("input", () => {
    kmEstimes = false;
    kmIgn = false;
    kmSaisis = true;
    prendreRoute.hidden = kmRoute === undefined || Number(km.value) === kmRoute;
  });
  prendreRoute.addEventListener("click", () => {
    if (kmRoute === undefined) return;
    km.value = String(kmRoute);
    kmIgn = true;
    kmEstimes = false;
    kmSaisis = false;
    prendreRoute.hidden = true;
  });
  let minuterie: number | undefined;
  let enCours: Promise<void> | null = null;
  const calculer = async () => {
    const pts = pointsActuels();
    if (!pts) return;
    const cle = cleParcours();
    cleDemandee = cle;
    infoRoute.textContent = "Calcul de l'itinéraire à l'IGN…";
    reessayer.hidden = prendreRoute.hidden = true;
    try {
      const r = await envoyer<ResultatItineraire>({ type: "itineraireIgn", points: pts });
      if (cle !== cleParcours()) return; // parcours changé entre-temps : un autre calcul suit
      trace = r.trace;
      cleCalcul = cle;
      kmRoute = r.km;
      echecIgn = false;
      const duree = r.minutes ? `, environ ${dureeLisible(r.minutes)}` : "";
      if (kmSaisis && cle === cleInitiale && km.value.trim() !== "") {
        infoRoute.textContent = `Par la route (IGN) : ${r.km} km${duree}. Vos km saisis sont gardés.`;
        prendreRoute.hidden = Number(km.value) === r.km;
      } else {
        km.value = String(r.km);
        kmIgn = true;
        kmEstimes = kmSaisis = false;
        infoRoute.textContent = `Par la route (IGN) : ${r.km} km${duree}.`;
      }
    } catch (e) {
      if (cle !== cleParcours()) return;
      echecIgn = true;
      infoRoute.textContent = `${e instanceof Error ? e.message : String(e)} En attendant : estimation à vol d'oiseau.`;
      reessayer.hidden = false;
      if (!kmSaisis && estime !== undefined) {
        km.value = String(estime);
        kmEstimes = true;
        kmIgn = false;
      }
    } finally {
      majEstimation();
    }
  };
  const lancer = (delai: number) => {
    clearTimeout(minuterie);
    minuterie = window.setTimeout(() => {
      minuterie = undefined;
      enCours = calculer();
    }, delai);
  };
  /** Avant l'enregistrement : calcul prévu lancé tout de suite, calcul en cours attendu. */
  const attendreCalcul = async () => {
    if (minuterie !== undefined) {
      clearTimeout(minuterie);
      minuterie = undefined;
      enCours = calculer();
    }
    if (enCours) await enCours.catch(() => {});
  };
  reessayer.addEventListener("click", () => {
    cleDemandee = "";
    lancer(0);
  });
  const estimation = el("span", "aide estimation-km");
  const utiliser = el("button", "lien petit", "Utiliser");
  utiliser.type = "button";
  let estime: number | undefined;
  utiliser.addEventListener("click", () => {
    if (estime === undefined) return;
    km.value = String(estime);
    kmEstimes = true;
    kmIgn = kmSaisis = false;
  });
  const ligneKm = el("div", "ligne-reglage");
  ligneKm.append(km, el("span", "", "km"), estimation, utiliser);
  const ligneRoute = el("div", "ligne-route");
  ligneRoute.append(infoRoute, prendreRoute, reessayer);
  ligneRoute.hidden = !ign;
  /** Estimation à vol d'oiseau : sans IGN, ou en secours quand l'IGN ne répond pas. */
  const majEstimation = () => {
    const visible = !ign || echecIgn;
    estimation.hidden = !visible;
    utiliser.hidden = !visible || estime === undefined;
  };
  const majRoute = () => {
    if (!ign) return;
    const pts = pointsActuels();
    const cle = cleParcours();
    if (cleCalcul && cle !== cleCalcul) {
      // L'itinéraire gardé ne vaut plus pour ce parcours.
      trace = "";
      kmIgn = false;
      cleCalcul = "";
    }
    if (!pts) {
      clearTimeout(minuterie);
      minuterie = undefined;
      cleDemandee = "";
      reessayer.hidden = prendreRoute.hidden = true;
      infoRoute.textContent = "Km par la route dès que chaque lieu a une position (« Localiser (IGN) » pour une adresse libre).";
      return;
    }
    if (cle === cleCalcul || cle === cleDemandee) return;
    cleDemandee = cle;
    infoRoute.textContent = "Calcul de l'itinéraire à l'IGN…";
    lancer(800);
  };

  // OM et frais
  const om = el("select");
  om.append(...ETAPES_OM.map((e) => new Option(e.label, e.id)));
  om.value = x?.om ?? def.om;
  const omNumero = Object.assign(el("input"), { value: x?.omNumero ?? (def.om === "permanent" ? (def.omPermanent ?? "") : ""), placeholder: "N° (facultatif)", autocomplete: "off" });
  const majNumero = () => (omNumero.placeholder = om.value === "permanent" ? "N° de l'OM permanent (facultatif)" : "N° (facultatif)");
  omNumero.className = "om-numero";
  const ligneOM = el("div", "ligne-reglage");
  ligneOM.append(om, omNumero);
  const frais = el("select");
  frais.append(...ETAPES_FRAIS.map((e) => new Option(e.label, e.id)));
  frais.value = x?.frais ?? def.frais;
  om.addEventListener("change", () => {
    omNumero.hidden = om.value === "sans";
    majNumero();
  });
  omNumero.hidden = om.value === "sans";
  majNumero();

  // Autres dossiers visités (établissement d'une étape) : le déplacement y apparaît aussi.
  const blocAussi = el("fieldset", "saisie aussi-deplacement");
  const aussiChoisis = new Set(x?.aussi ?? []);
  const aussiVus = new Set<string>(x?.aussi ?? []);
  const note = Object.assign(el("textarea"), { rows: 2, value: x?.note ?? "", placeholder: "Note (facultative)" });

  const maj = () => {
    majRoute();
    blocAutre.hidden = depart.value !== "autre";
    const d = departActuel();
    const lus = etapes.map((s) => s.lire()).filter((l): l is LieuDeplacement => !!l);
    estime = d && lus.length ? estimerKm({ depart: d, etapes: lus, retour: retour.checked }, lieux) : undefined;
    estimation.textContent =
      estime !== undefined
        ? `Estimation : ${estime} km (vol d'oiseau × 1,3)`
        : "Pas d'estimation : un lieu n'a pas de position (adresse libre, ou lieu de résidence non renseigné). Saisissez les km.";
    majEstimation();
    if (kmEstimes && estime !== undefined) km.value = String(estime);
    // Dossiers visités : ceux dont l'établissement est une étape (nouveaux cochés d'office).
    const proposes = new Map<string, { id: string; nom: string; domaineId: string }>();
    // Dossier pas encore choisi : celui de la première étape qui en a un (dans un domaine à déplacements).
    if (!dossierChoisi) {
      const permis = new Set(ctx?.domainesAvecDeplacements() ?? []);
      const premier = lus.flatMap((l) => (l.uai ? (ctx?.dossiersDeLUai(l.uai) ?? []) : [])).find((dos) => permis.has(dos.domaineId));
      if ((premier?.id ?? "") !== dossierId) {
        dossierId = premier?.id ?? "";
        majDossier();
      }
    }
    for (const l of lus) if (l.uai) for (const dos of ctx?.dossiersDeLUai(l.uai) ?? []) if (dos.id !== dossierId) proposes.set(dos.id, dos);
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
        await envoyer({ type: "supprimerDeplacement", dossierId, deplacementId: x.id });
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

  // « Pour le dossier » : seulement quand la fenêtre est ouverte hors d'une fiche.
  const ligneDossier = el("div", "pour-dossier");
  const nomChoisi = el("span", "nom-dossier");
  const changer = Object.assign(el("button", "secondaire petit"), { type: "button" });
  const origine = el("small", "aide");
  function majDossier(): void {
    nomChoisi.replaceChildren();
    const dom = dossierId ? ctx?.domaine(ctx.domaineDuDossier(dossierId) ?? "") : undefined;
    if (dossierId) nomChoisi.append(...(dom ? [marqueDomaine(dom, 12), document.createTextNode(" ")] : []), el("strong", "", ctx?.nomDossier(dossierId) ?? ""));
    else nomChoisi.append(el("span", "aide", "Aucun dossier choisi"));
    changer.textContent = dossierId ? "Changer…" : "Choisir…";
    origine.textContent = dossierId && !dossierChoisi ? "Proposé d'après l'établissement de l'étape." : "";
  }
  changer.addEventListener("click", () =>
    ctx?.choisirDossier(dossierId ? ctx.domaineDuDossier(dossierId) : o.domaine, (id) => {
      dossierId = id;
      dossierChoisi = true;
      majDossier();
      maj();
    }),
  );
  ligneDossier.append(el("span", "libelle", "Pour le dossier"), nomChoisi, changer, origine);
  majDossier();

  const dates = el("div", "ligne-champs");
  dates.append(champ("Date", date), champ("Retour le (si plusieurs jours)", dateRetour));
  const parcours = el("fieldset", "saisie parcours");
  parcours.append(el("legend", "", "Parcours"), champ("Départ", depart), blocAutre, el("span", "libelle-etapes", "Étapes"), listeEtapes, plusEtape, lRetour);
  const suivi = el("div", "ligne-champs");
  suivi.append(champ("Ordre de mission", ligneOM), champ("Frais", frais));
  form.append(el("h2", "", x ? "Modifier le déplacement" : "Nouveau déplacement"), ...(o.dossierId ? [] : [ligneDossier]), dates, champ("Objet", objet), parcours, champ("Km", ligneKm), ligneRoute, suivi, blocAussi, champ("Note", note), erreur, boutons);
  dlg.append(form);
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  annuler.addEventListener("click", () => dlg.close());
  cleInitiale = cleParcours();
  if (ign && trace) {
    // Itinéraire déjà calculé : vaut pour ce parcours.
    cleCalcul = cleDemandee = cleInitiale;
    infoRoute.textContent = kmIgn ? "Km calculés par la route (IGN)." : "Tracé par la route (IGN) ; km saisis à la main.";
  }
  maj();

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!dossierId) {
      erreur.textContent = "Choisissez le dossier qui garde ce déplacement (« Pour le dossier »).";
      erreur.hidden = false;
      changer.focus();
      return;
    }
    valider.disabled = true;
    await attendreCalcul();
    valider.disabled = false;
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
      ...(valeurKm !== undefined && !kmIgn && (kmEstimes || km.value.trim() === "") ? { kmEstimes: true } : {}),
      ...(valeurKm !== undefined && kmIgn ? { kmIgn: true } : {}),
      ...(trace ? { trace } : {}),
      om: om.value as EtapeOM,
      ...(omNumero.value.trim() ? { omNumero: omNumero.value } : {}),
      frais: frais.value as EtapeFrais,
      ...(note.value.trim() ? { note: note.value } : {}),
      ...(aussiChoisis.size ? { aussi: [...aussiChoisis] } : {}),
      ...(o.rendezVous ? { rendezVous: o.rendezVous } : {}),
    };
    try {
      await envoyer({ type: "enregistrerDeplacement", dossierId, deplacement: saisie });
      if (!x) localStorage.setItem(
          CLE_DEFAUTS,
          JSON.stringify({
            om: saisie.om,
            frais: saisie.frais,
            depart: d?.type === "rectorat" ? "rectorat" : "domicile",
            // N° de l'OM permanent : repris pour les déplacements suivants.
            ...(saisie.om === "permanent" ? { omPermanent: saisie.omNumero ?? "" } : def.omPermanent !== undefined ? { omPermanent: def.omPermanent } : {}),
          }),
        );
      dlg.close();
      // Saisi hors de la fiche : le toast dit où il est rangé, et y mène.
      if (o.dossierId) ctx?.annoncer(x ? "Déplacement enregistré." : "Déplacement ajouté.");
      else ctx?.annoncer(`Déplacement ajouté dans ${ctx.nomDossier(dossierId)}.`, dossierId);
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
  const af = aFaireLigne(l, jourLocal(0));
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
    const f = aFaireLigne(l, jour);
    return f.om || f.frais;
  }).length;
  return { texte: `${deLAnnee.length} cette année · ${km} km${restants ? ` · ${restants} à faire` : ""}`, alerte: restants > 0 };
}

// ---------------------------------------------------------------------------
// Synthèse : page du domaine (domaineId) ou vue globale (tous les domaines)
// ---------------------------------------------------------------------------

/** Encart : calculer par la route les déplacements sans itinéraire (une requête par seconde, sur confirmation). */
function encartTracer(lignes: LigneDeplacement[], apres: () => void): HTMLElement {
  const n = lignes.length;
  const p = el("p", "encart-tracer");
  const b = Object.assign(el("button", "secondaire petit", "Calculer par la route…"), { type: "button" });
  p.append(document.createTextNode(`${n} déplacement${n > 1 ? "s" : ""} sans itinéraire par la route. `), b);
  b.addEventListener("click", async () => {
    const ok = await confirmer(
      `Demander à l'IGN l'itinéraire de ${n} déplacement${n > 1 ? "s" : ""} ? Seules les coordonnées des points de chaque parcours partent, une requête par seconde.\n\nLes km estimés à vol d'oiseau sont remplacés par ceux de la route ; les km saisis à la main sont gardés (le tracé s'ajoute pour la carte).`,
      { titre: "Calculer par la route", ok: "Calculer" },
    );
    if (!ok) return;
    b.disabled = true;
    let faits = 0;
    const erreurs: string[] = [];
    for (const [i, l] of lignes.entries()) {
      p.firstChild!.textContent = `Calcul par la route : ${i + 1} sur ${n}… `;
      try {
        await envoyer({ type: "tracerDeplacement", dossierId: l.dossierId, deplacementId: l.deplacement.id });
        faits++;
      } catch (e) {
        erreurs.push(e instanceof Error ? e.message : String(e));
      }
      if (i < n - 1) await new Promise((r) => setTimeout(r, 1000));
    }
    ctx?.annoncer(`${faits} itinéraire${faits > 1 ? "s" : ""} calculé${faits > 1 ? "s" : ""}${erreurs.length ? ` ; ${erreurs.length} en échec (${erreurs[0]})` : ""}.`);
    ctx?.changes();
    apres();
  });
  return p;
}

const CLE_PERIODE = "argos.deplacementsPeriode";
const CLE_VUE = "argos.deplacementsVue";

/** Carte des parcours : tracé IGN s'il existe, sinon segments à vol d'oiseau (pointillés), à la couleur du domaine. */
async function carteParcours(
  zone: HTMLElement,
  legende: HTMLElement,
  lignes: LigneDeplacement[],
  lieux: LieuxDeplacement,
  rouvrir: (l: LigneDeplacement) => void,
  surCarte: (c: { detruire(): void }) => void,
): Promise<void> {
  const { creerCarte } = await import("./carte");
  if (!zone.isConnected) return;
  const parId = new Map(lignes.map((l) => [l.deplacement.id, l]));
  const carte = creerCarte(zone, { regrouper: false, surClic: (id) => parId.get(id) && rouvrir(parId.get(id)!) });
  // Détruite une seule fois (par la synthèse qui se redessine, ou par l'onglet qui change de vue).
  let detruite = false;
  const unique = { detruire: () => void (detruite || ((detruite = true), carte?.detruire())) };
  if (carte) surCarte(unique);
  if (!carte) {
    zone.replaceChildren(el("p", "vide", "Carte indisponible : l'accélération graphique (WebGL) est désactivée dans Thunderbird."));
    zone.classList.add("sans-carte");
    return;
  }
  ctx?.carteMontee(unique);
  // Un trait par déplacement (domaine du dossier qui le garde), ses étapes en points.
  type Trait = import("./carte").LigneCarte & { domaineId: string };
  const traits: Trait[] = [];
  const etapes: (import("./carte").PointCarte & { trait: string })[] = [];
  for (const l of lignes) {
    const d = l.deplacement;
    const couleur = ctx?.domaine(l.domaineId)?.couleur ?? "#0B5CC2";
    const route = d.trace ? decoderPolyline(d.trace) : [];
    const coords = route.length >= 2
      ? route
      : pointsParcours(d, lieux).filter((p): p is LieuDeplacement & { lat: number; lon: number } => p?.lat != null && p.lon != null).map((p) => [p.lon, p.lat] as [number, number]);
    if (coords.length < 2) continue;
    traits.push({ id: d.id, nom: `${dateDuDeplacement(d)} · ${d.objet || l.dossier}`, detail: `${l.dossier}, ${texteKm(d)}`, couleur, coords, droit: route.length < 2, domaineId: l.domaineId });
    for (const e of d.etapes) if (e.lat != null && e.lon != null) etapes.push({ id: d.id, trait: d.id, nom: e.libelle, lat: e.lat, lon: e.lon, couleur });
  }

  // Légende et filtre : domaines, puis genre de tracé ; ce qui est masqué est retenu.
  const masques = new Set<string>(lireMasques());
  const visibles = () => traits.filter((t) => !masques.has(`dom:${t.domaineId}`) && !masques.has(t.droit ? "trace:droit" : "trace:ign"));
  let premier = true;
  const redessiner = () => {
    const v = visibles();
    const ids = new Set(v.map((t) => t.id));
    // Une étape partagée par plusieurs parcours n'apparaît qu'une fois.
    const vus = new Set<string>();
    const points = etapes.filter((e) => {
      const cle = `${e.lat.toFixed(5)},${e.lon.toFixed(5)}`;
      if (!ids.has(e.trait) || vus.has(cle)) return false;
      vus.add(cle);
      return true;
    });
    carte.tracer(v, points, premier || !v.length ? undefined : false);
    premier = false;
  };
  const puce = (cle: string, libelle: string, n: number, echantillon: HTMLElement) => {
    const c = Object.assign(el("input"), { type: "checkbox", checked: !masques.has(cle) });
    c.addEventListener("change", () => {
      if (c.checked) masques.delete(cle);
      else masques.add(cle);
      localStorage.setItem(CLE_MASQUES_CARTE, JSON.stringify([...masques]));
      redessiner();
    });
    const lab = el("label", "puce-legende");
    lab.append(c, echantillon, document.createTextNode(` ${libelle} (${n})`));
    return lab;
  };
  const trait = (couleur: string, droit = false) => {
    const t = el("span", droit ? "trait-legende droit" : "trait-legende");
    t.style.setProperty("--couleur-trait", couleur);
    return t;
  };
  const parDomaine = new Map<string, number>();
  for (const t of traits) parDomaine.set(t.domaineId, (parDomaine.get(t.domaineId) ?? 0) + 1);
  if (parDomaine.size > 1) {
    const g = el("div", "groupe-legende");
    g.append(el("span", "titre-legende", "Domaines"));
    for (const [id, n] of parDomaine) {
      const dom = ctx?.domaine(id);
      g.append(puce(`dom:${id}`, dom?.nom ?? "?", n, trait(dom?.couleur ?? "#0B5CC2")));
    }
    legende.append(g);
  }
  const g = el("div", "groupe-legende");
  // Genres de tracé présents seulement.
  const nIgn = traits.filter((t) => !t.droit).length;
  const nDroit = traits.length - nIgn;
  g.append(el("span", "titre-legende", "Tracé"));
  if (nIgn) g.append(puce("trace:ign", "par la route (IGN)", nIgn, trait("var(--gris)")));
  if (nDroit) g.append(puce("trace:droit", "sans itinéraire (vol d'oiseau)", nDroit, trait("var(--gris)", true)));
  legende.append(g);
  const sansTrace = lignes.length - traits.length;
  if (sansTrace) legende.append(el("p", "aide", `${sansTrace} déplacement${sansTrace > 1 ? "s" : ""} sans position connue : pas sur la carte. Un clic sur un parcours l'ouvre.`));
  else legende.append(el("p", "aide", "Un clic sur un parcours l'ouvre."));
  redessiner();
}

const CLE_MASQUES_CARTE = "argos.deplacementsCarteMasques";
function lireMasques(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_MASQUES_CARTE) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function syntheseDeplacements(opts: { domaineId?: string }): HTMLElement {
  const zone = el("div", "synthese-deplacements");
  zone.append(el("p", "vide", "Lecture des déplacements…"));
  let domaineFiltre = "";
  // Carte de cette synthèse : libérée à chaque redessin (période, domaine, vue).
  let carte: { detruire(): void } | null = null;
  const dessiner = async () => {
    carte?.detruire();
    carte = null;
    const [toutes, lieux] = await Promise.all([
      envoyer<LigneDeplacement[]>({ type: "listerDeplacements", ...(opts.domaineId ? { domaineId: opts.domaineId } : {}) }),
      lireLieux(),
    ]);
    const depart = opts.domaineId ? ligneDepartHabituel(opts.domaineId, lieux) : null;
    // « + Nouveau déplacement » : le dossier se choisit dans la fenêtre (domaine de la page, ou filtré, d'office).
    const permis = ctx?.domainesAvecDeplacements() ?? [];
    const peutAjouter = opts.domaineId ? permis.includes(opts.domaineId) : permis.length > 0;
    const nouveau = Object.assign(el("button", "primaire petit", "+ Nouveau déplacement"), { type: "button" });
    nouveau.addEventListener("click", () =>
      void ouvrirDeplacement({ domaine: opts.domaineId ?? (domaineFiltre || undefined), apres: () => void dessiner().catch((e) => ctx?.erreur(e)) }).catch((e) => ctx?.erreur(e)),
    );
    if (!toutes.length) {
      zone.replaceChildren(
        ...(depart ? [depart] : []),
        el("p", "vide", peutAjouter ? "Aucun déplacement pour l'instant. « + Nouveau déplacement », ou la section Déplacements de la fiche d'un dossier." : "Aucun déplacement. Activez les déplacements dans un domaine (« Modifier le domaine ») pour en saisir."),
        ...(peutAjouter ? [nouveau] : []),
      );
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
    if (peutAjouter) barre.append(nouveau);
    // Tableau ou carte des parcours.
    const vue = localStorage.getItem(CLE_VUE) === "carte" ? "carte" : "tableau";
    const segments = el("div", "segments");
    segments.setAttribute("role", "group");
    segments.setAttribute("aria-label", "Affichage");
    for (const [id, libelle] of [["tableau", "Tableau"], ["carte", "Carte"]] as const) {
      const b = el("button", id === vue ? "segment actif" : "segment", libelle);
      b.type = "button";
      b.setAttribute("aria-pressed", String(id === vue));
      b.addEventListener("click", () => {
        if (id === vue) return;
        localStorage.setItem(CLE_VUE, id);
        void dessiner().catch((e) => ctx?.erreur(e));
      });
      segments.append(b);
    }
    barre.prepend(segments);

    const km = lignes.reduce((t, l) => t + (l.deplacement.km ?? 0), 0);
    const estimes = lignes.filter((l) => l.deplacement.kmEstimes).length;
    const sansKm = lignes.filter((l) => l.deplacement.km === undefined).length;
    const om = lignes.filter((l) => aFaireLigne(l, jour).om).length;
    const frais = lignes.filter((l) => aFaireLigne(l, jour).frais).length;
    const bilan = el("p", "bilan-deplacements");
    bilan.append(
      el("strong", "", `${lignes.length} déplacement${lignes.length > 1 ? "s" : ""} · ${km} km`),
      document.createTextNode(
        [estimes ? `dont ${estimes} estimé${estimes > 1 ? "s" : ""} à vol d'oiseau` : "", sansKm ? `${sansKm} sans km` : ""].filter(Boolean).map((x) => ` · ${x}`).join(""),
      ),
    );
    const restants = el("p", om || frais ? "a-faire-deplacements alerte" : "a-faire-deplacements", om || frais ? `À faire : ${[om ? `${om} OM à demander` : "", frais ? `${frais} frais à saisir` : ""].filter(Boolean).join(" · ")}` : "Rien à faire.");

    // IGN activé : rattraper les déplacements de la période sans itinéraire (tous les lieux placés).
    const sansTrace = (await ignDisponible()) ? lignes.filter((l) => !l.deplacement.trace && pointsPositionnes(l.deplacement, lieux)) : [];
    const rattrapage = sansTrace.length ? encartTracer(sansTrace, () => void dessiner().catch((e) => ctx?.erreur(e))) : null;

    const table = el("table", "resume deplacements-table");
    const tete = el("tr");
    for (const t of ["Date", ...(opts.domaineId ? [] : ["Domaine"]), "Dossier", "Objet", "Parcours"]) tete.append(el("th", "", t));
    tete.append(el("th", "nombre", "Km"), el("th", "", "OM"), el("th", "", "Frais"));
    table.append(el("thead"), el("tbody"));
    table.tHead!.append(tete);
    for (const l of lignes) {
      const d = l.deplacement;
      const af = aFaireLigne(l, jour);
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
    if (vue === "carte" && lignes.length) {
      const zoneCarte = el("div", "carte carte-deplacements");
      const legende = el("div", "legende-carte");
      zone.replaceChildren(...(depart ? [depart] : []), barre, bilan, restants, ...(rattrapage ? [rattrapage] : []), legende, zoneCarte);
      await carteParcours(zoneCarte, legende, lignes, lieux, (l) => void ouvrirDeplacement({ dossierId: l.dossierId, existant: l.deplacement, apres: () => void dessiner() }).catch((e) => ctx?.erreur(e)), (c) => (carte = c));
      return;
    }
    zone.replaceChildren(...(depart ? [depart] : []), barre, bilan, restants, ...(rattrapage ? [rattrapage] : []), lignes.length ? table : el("p", "vide", "Aucun déplacement sur cette période."));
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
  const om = lignes.filter((l) => aFaireLigne(l, jour).om).reverse(); // le plus proche d'abord
  const frais = lignes.filter((l) => aFaireLigne(l, jour).frais);
  if (!om.length && !frais.length) return null;
  const lx = lieux ?? (await lireLieux());
  const bloc = el("div", "encart-deplacements");
  const groupe = (titre: string, liste: LigneDeplacement[], quoi: "om" | "frais", suivant: EtapeOM | EtapeFrais, libelle: string) => {
    if (!liste.length) return;
    bloc.append(el("h3", "", `${titre} (${liste.length})`));
    const ul = el("ul", `deplacements-liste groupe-${quoi}`);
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

// ---------------------------------------------------------------------------
// Options : itinéraires et géocodage de l'IGN (désactivés par défaut)
// ---------------------------------------------------------------------------

export function installerOptionsIgn(): void {
  const zone = document.getElementById("zone-ign");
  if (!zone) return;
  const actif = Object.assign(el("input"), { type: "checkbox" });
  const lab = el("label", "case");
  lab.append(actif, document.createTextNode(" Calculer les km par la route et localiser les adresses avec l'IGN"));
  const statut = el("p", "aide-options");
  statut.setAttribute("aria-live", "polite");
  zone.replaceChildren(lab, statut);
  const dire = (t: string) => (statut.textContent = t);
  void envoyer<{ actif: boolean; permission: boolean }>({ type: "etatIgn" }).then((e) => {
    actif.checked = e.actif && e.permission;
    if (e.actif && !e.permission) dire("L'autorisation de joindre data.geopf.fr a été retirée : réactivez pour la redonner.");
  });
  actif.addEventListener("change", async () => {
    dire("");
    if (actif.checked) {
      // Demandée au clic : Thunderbird n'accorde une permission qu'à la suite d'un geste.
      let accordee = false;
      try {
        accordee = await messenger.permissions.request({ origins: [ORIGINE_IGN] });
      } catch (e) {
        console.error("Argos : permission IGN", e);
      }
      if (!accordee) {
        actif.checked = false;
        return dire("Sans l'autorisation de joindre data.geopf.fr, Argos ne peut pas interroger l'IGN.");
      }
      await envoyer({ type: "reglerIgn", actif: true });
      dire("Activé. Dans la fenêtre d'un déplacement, les km par la route se calculent seuls ; « Localiser (IGN) » place une adresse libre.");
    } else {
      await envoyer({ type: "reglerIgn", actif: false });
      await messenger.permissions.remove({ origins: [ORIGINE_IGN] }).catch(() => {});
      dire("Désactivé : Argos ne peut plus joindre l'IGN. Les km déjà calculés restent.");
    }
    etatIgnLu = null;
  });
}
