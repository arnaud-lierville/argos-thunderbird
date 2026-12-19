// Vue « Options » de l'onglet « Mes dossiers » : apparence, premiers pas, À classer, relances,
// échéances, annuaire, sauvegarde (export / import JSON), mises à jour.
// Le gabarit est dans dossiers.html (<template id="tpl-options">) ; le sommaire prend la place de
// l'arbre. options.html (entrée « Options » du gestionnaire des modules) ne fait que renvoyer ici.

import { installerOptionsAgendas } from "./vue-agenda";
import { installerOptionsStockage } from "./vue-statistiques";
import { installerOptionsRetours } from "./retours";
import { installerOptionsSauvegardeMail } from "./sauvegarde-mail";
import { installerOptionsAssistant } from "./vue-assistant";
import { installerOptionsDossiersTb } from "./vue-dossiers-thunderbird";
import { installerOptionsProfil } from "./vue-profil";
import { installerOptionsIgn } from "./vue-deplacements";
import { installerOptionsMessageries } from "./vue-messageries";
import type { Messagerie } from "./messageries";
import { toast } from "./toast";
import { envoyer, type CompteArgos, type BilanImport, type InfosMiseAJour, type Reglages, type VerificationMiseAJour } from "./messages";
import { exporter, importerFichier, nomHorodate, telecharger, ouvrirDossierSauvegardes } from "./sauvegarde";
import { alerte, confirmer } from "./ui";
import { appliquerApparence } from "./apparence";
import { APPARENCES, JOURS_A_CLASSER_MAX, REGLES_INTEGREES, type Apparence, type ModeOptions } from "./types";
import { icone, type NomIcone } from "./icones";
import { marquerCroquis, poserCroquis } from "./croquis";
import { ouvrirEditeurRegle, resumeRegle } from "./regles";
import { nomCible } from "./regles";
import type { AgendaAffiche, DomainesEtDossiers, RegleAffichee, StatSuggestion, SuggestionEcartee } from "./messages";
import { SORTES_SUGGESTION } from "./apprentissage";

/** « 3 classements, 1 correction · dernière fois le 04/12 » (vide si la règle n'a pas encore servi). */
function texteBilan(r: RegleAffichee): string {
  const b = r.bilan;
  if (!b) return "";
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  const parties = [
    b.classements && pluriel(b.classements, "classement") + " automatique" + (b.classements > 1 ? "s" : ""),
    b.proposee && `proposée ${b.proposee} fois, suivie ${b.acceptee}`,
    b.corrections && pluriel(b.corrections, "correction"),
  ].filter(Boolean);
  if (!parties.length) return r.inutilisee ? "Inutilisée depuis 90 jours." : "Pas encore servi.";
  const derniere = b.derniere ? ` · dernière fois le ${new Date(b.derniere).toLocaleDateString("fr-FR")}` : "";
  return `${parties.join(", ")}${derniere}${r.inutilisee ? " · inutilisée depuis 90 jours" : ""}.`;
}

export interface ActionsOptions {
  /** « ← Retour aux dossiers ». */
  retour(): void;
  /** « Revoir les premiers pas ». */
  premiersPas(): void;
  /** « Quoi de neuf dans cette version ». */
  nouveautes(): void;
  /** Vue « Statistiques ». */
  statistiques(): void;
  /** Vue « Depuis Thunderbird » (associer des dossiers Thunderbird). */
  dossiersTb(): void;
  /** Agendas ajoutés, modifiés ou supprimés (entrée « Agenda » de l'arbre, Aujourd'hui). */
  agendasChanges(agendas: AgendaAffiche[]): void;
  /** Après un import ou une restauration : l'onglet relit ses données. */
  donneesChangees(): Promise<void>;
  /** Un compte a changé (suivi, nom, couleur). */
  comptesChanges(comptes: CompteArgos[]): void;
  /** Messageries web enregistrées (entrées de l'arbre). */
  messageriesChangees(liste: Messagerie[]): void;
}

/** Dernier onglet ouvert (localStorage) et copie locale du mode, pour l'afficher sans attendre l'arrière-plan. */
const CLE_ONGLET = "argos.ongletOptions";
const CLE_MODE = "argos.modeOptions";

/**
 * Onglets (un groupe de cartes à la fois, sous-sommaire de l'onglet ouvert) et mode Simple / Expert :
 * le mode simple masque les éléments `[data-expert]` (réglages gardés et appliqués, seulement pas affichés).
 */
function installerOngletsEtMode(sommaire: HTMLElement, page: HTMLElement, carte?: string): void {
  const onglets = [...sommaire.querySelectorAll<HTMLButtonElement>(".onglet-options")];
  const groupes = [...page.querySelectorAll<HTMLElement>(".groupe-options")];
  const boutonsMode = [...sommaire.querySelectorAll<HTMLButtonElement>(".mode-options button")];
  const noteTemporaire = sommaire.querySelector(".mode-temporaire") as HTMLElement;
  let mode: ModeOptions = localStorage.getItem(CLE_MODE) === "simple" ? "simple" : "expert";
  let ouvert = "";
  // Libellé dans un <span> : c'est lui que l'apparence Croquis souligne (pas toute la largeur du bouton).
  const libelles = new Map(
    onglets.map((o) => {
      const span = Object.assign(document.createElement("span"), { textContent: o.textContent });
      o.replaceChildren(span);
      return [o, span] as const;
    }),
  );

  const visible = (el: HTMLElement) => mode === "expert" || !el.closest("[data-expert]");
  const ouvrir = (groupeId: string, focus = false) => {
    let g = groupes.find((x) => x.id === groupeId && visible(x));
    g ??= groupes.find(visible) as HTMLElement;
    ouvert = g.id;
    for (const x of groupes) x.hidden = x !== g;
    for (const o of onglets) {
      const actif = o.getAttribute("aria-controls") === g.id;
      o.setAttribute("aria-current", actif ? "page" : "false");
      o.tabIndex = actif ? 0 : -1;
      o.closest("li")?.classList.toggle("ouvert", actif);
      const span = libelles.get(o) as HTMLElement;
      if (actif) marquerCroquis(span, "souligne", `onglet-options:${g.id}`);
      else delete span.dataset.croquis;
      if (actif && focus) o.focus();
    }
    localStorage.setItem(CLE_ONGLET, g.id);
    if (sommaire.parentElement?.isConnected) poserCroquis(sommaire.parentElement);
  };
  const appliquerMode = (m: ModeOptions, temporaire = false) => {
    mode = m;
    sommaire.dataset.mode = page.dataset.mode = m;
    for (const b of boutonsMode) b.setAttribute("aria-pressed", String(b.dataset.mode === m));
    noteTemporaire.hidden = !temporaire;
    ouvrir(ouvert); // l'onglet ouvert peut avoir disparu (Annuaire en simple)
  };

  for (const b of boutonsMode) {
    b.addEventListener("click", () => {
      const m = b.dataset.mode as ModeOptions;
      localStorage.setItem(CLE_MODE, m);
      appliquerMode(m);
      void envoyer({ type: "modifierReglages", reglages: { modeOptions: m } }).catch(console.error);
    });
  }
  for (const o of onglets) {
    o.addEventListener("click", () => {
      ouvrir(o.getAttribute("aria-controls") as string);
      window.scrollTo(0, 0);
    });
    // Flèches haut / bas (et Début / Fin) entre les onglets affichés.
    o.addEventListener("keydown", (ev) => {
      const affiches = onglets.filter((x) => visible(x));
      const i = affiches.indexOf(o);
      const cible = { ArrowDown: affiches[i + 1], ArrowUp: affiches[i - 1], Home: affiches[0], End: affiches.at(-1) }[ev.key];
      if (!cible) return;
      ev.preventDefault();
      ouvrir(cible.getAttribute("aria-controls") as string, true);
    });
  }

  // Carte demandée : son onglet, et le mode expert le temps de l'affichage si elle y est réservée.
  const titre = carte ? page.querySelector<HTMLElement>(`#${CSS.escape(carte)}`) : null;
  const montrer = () => {
    if (!titre) return;
    if (mode === "simple" && titre.closest("[data-expert]")) appliquerMode("expert", true);
    ouvrir((titre.closest(".groupe-options") as HTMLElement).id);
    requestAnimationFrame(() => (titre.closest("[data-expert]") ?? titre.closest(".carte-options"))?.scrollIntoView({ block: "start" }));
  };
  ouvert = localStorage.getItem(CLE_ONGLET) ?? "";
  appliquerMode(mode);
  montrer();
  // Le réglage fait foi (autre ordinateur, sauvegarde importée) : recalé dès qu'il est lu.
  void envoyer<Reglages>({ type: "lireReglages" }).then((r) => {
    localStorage.setItem(CLE_MODE, r.modeOptions);
    if (r.modeOptions === mode || !noteTemporaire.hidden) return;
    appliquerMode(r.modeOptions);
  }, console.error);

  // Sous-sommaire : l'entrée de la carte visible (la plus haute à l'écran) est surlignée.
  const liensSommaire = [...sommaire.querySelectorAll<HTMLAnchorElement>("a")];
  const cartesVisibles = new Set<Element>();
  const observateur = new IntersectionObserver(
    (entrees) => {
      if (!page.isConnected) return observateur.disconnect();
      for (const e of entrees) {
        if (e.isIntersecting) cartesVisibles.add(e.target);
        else cartesVisibles.delete(e.target);
      }
      const haut = [...cartesVisibles].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
      const id = haut?.getAttribute("aria-labelledby");
      for (const a of liensSommaire) a.classList.toggle("actif", !!id && a.hash === `#${id}`);
    },
    { rootMargin: "0px 0px -40% 0px" },
  );
  for (const c of page.querySelectorAll(".carte-options")) observateur.observe(c);
  // Liens du sous-sommaire : défilement jusqu'à la carte, sans changer l'adresse de l'onglet.
  for (const a of liensSommaire) {
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      document.getElementById(a.hash.slice(1))?.closest(".carte-options")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}

/** Saisies numériques pas encore envoyées (envoyées avant de quitter la vue). */
const enAttente = new Map<HTMLInputElement, () => Promise<void>>();

/** Envoie tout de suite les saisies en attente (avant de changer de vue ou de quitter l'onglet). */
export async function enregistrerOptionsEnAttente(): Promise<void> {
  const envois = [...enAttente.values()];
  enAttente.clear();
  await Promise.all(envois.map((e) => e()));
}

/** La vue est-elle affichée ? (au retour sur l'onglet, elle est rafraîchie au lieu d'être redessinée) */
export function optionsAffichees(): boolean {
  return !!document.getElementById("version-argos");
}

/** Version d'Argos à l'ouverture de l'onglet (une mise à jour peut arriver pendant qu'il est ouvert). */
let versionALOuverture: string | undefined;

/** Rafraîchit la section « Version et mises à jour » (retour sur l'onglet, copie prise…). */
export let rafraichirMisesAJour: () => Promise<void> = async () => {};

/**
 * Affiche la vue Options. `carte` : id du titre d'une carte (ex. "t-retours") à montrer tout de suite :
 * son onglet s'ouvre, et une carte réservée au mode expert s'affiche alors sans changer le réglage.
 */
export function afficherOptions(zoneSommaire: HTMLElement, zoneContenu: HTMLElement, actions: ActionsOptions, carte?: string): void {
  const tpl = document.getElementById("tpl-options") as HTMLTemplateElement;
  const copie = tpl.content.cloneNode(true) as DocumentFragment;
  const sommaire = copie.querySelector(".options-sommaire") as HTMLElement;
  const page = copie.querySelector(".page-options") as HTMLElement;
  const retour = document.createElement("button");
  retour.type = "button";
  retour.className = "lien retour-options";
  retour.textContent = "← Retour aux dossiers";
  retour.addEventListener("click", () => actions.retour());
  zoneSommaire.replaceChildren(retour, sommaire);
  zoneContenu.replaceChildren(page);
  window.scrollTo(0, 0);

  // Icône de chaque carte (attribut data-icone), dans une pastille à la couleur de son groupe.
  for (const carte of page.querySelectorAll<HTMLElement>(".carte-options[data-icone]")) {
    const pastille = document.createElement("span");
    pastille.className = "pastille-icone";
    pastille.append(icone(carte.dataset.icone as NomIcone, 16));
    carte.querySelector("h3")?.prepend(pastille);
  }

  installerOngletsEtMode(sommaire, page, carte);

  document.getElementById("premiers-pas")?.addEventListener("click", () => actions.premiersPas());
  // Site de présentation : l'adresse est celle du manifest (homepage_url).
  document.getElementById("voir-nouveautes")?.addEventListener("click", () => actions.nouveautes());
  installerOptionsAgendas(actions.agendasChanges);
  installerOptionsRetours((message) => toast({ message }));
  installerOptionsAssistant();
  // Restaurée : la page repart de zéro (apparence, domaines, réglages), comme après l'import de l'accueil.
  installerOptionsSauvegardeMail(() => location.reload());
  installerOptionsDossiersTb(actions.dossiersTb);
  installerOptionsProfil();
  installerOptionsIgn();
  installerOptionsMessageries(actions.messageriesChangees);
  installerOptionsStockage({ statistiques: actions.statistiques, confirmer: (m, t) => confirmer(m, { titre: t, ok: "Continuer" }) });
  document.getElementById("site-argos")?.addEventListener("click", () => {
    const url = messenger.runtime.getManifest().homepage_url as string | undefined;
    if (url) void envoyer({ type: "ouvrirDansNavigateur", url });
  });

  // Règles de classement : liste dans l'ordre, activer, modifier, monter, descendre, supprimer.
  const listeRegles = document.getElementById("liste-regles") as HTMLOListElement;
  const afficherRegles = async (regles?: RegleAffichee[]) => {
    const [liste, donnees, comptes] = await Promise.all([
      regles ?? envoyer<RegleAffichee[]>({ type: "listerRegles" }),
      envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }),
      envoyer<CompteArgos[]>({ type: "listerComptes" }),
    ]);
    const editer = (regle: Partial<RegleAffichee>) =>
      ouvrirEditeurRegle({ regle, donnees, comptes, apres: (l) => void afficherRegles(l).catch(console.error) });
    (document.getElementById("nouvelle-regle") as HTMLButtonElement).onclick = () => editer({});
    if (!liste.length) {
      listeRegles.replaceChildren(Object.assign(document.createElement("li"), { className: "vide", textContent: "Aucune règle. « Toujours classer ainsi… » (À classer, fenêtre de rattachement) en crée une en un clic ; Argos en propose aussi d'après vos classements." }));
      return;
    }
    const action = (texte: string, titre: string, f: () => Promise<RegleAffichee[]>) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "secondaire petit", textContent: texte, title: titre });
      b.addEventListener("click", () => void f().then(afficherRegles, console.error));
      return b;
    };
    listeRegles.replaceChildren(
      ...liste.map((r, i) => {
        const li = document.createElement("li");
        li.className = r.active && !r.pause ? "" : "inactive";
        const active = Object.assign(document.createElement("input"), { type: "checkbox", checked: r.active, title: "Règle active" });
        active.addEventListener("change", () =>
          void envoyer<RegleAffichee[]>({ type: "enregistrerRegle", regle: { ...r, active: active.checked } }).then(afficherRegles, console.error),
        );
        const texte = document.createElement("div");
        texte.className = "regle-texte";
        const titre = document.createElement("strong");
        titre.textContent = r.nom || `Règle ${i + 1}`;
        const resume = document.createElement("span");
        resume.textContent = resumeRegle(r, donnees, comptes);
        texte.append(titre, resume);
        if (r.pause) texte.append(Object.assign(document.createElement("span"), { className: "conv-erreur", textContent: `En pause : ${r.pause}.` }));
        else if (!r.active && r.pauseAuto) {
          texte.append(
            Object.assign(document.createElement("span"), {
              className: "conv-erreur",
              textContent: `Mise en pause par Argos le ${new Date(r.pauseAuto.le).toLocaleDateString("fr-FR")} : ${r.pauseAuto.corrections} conversations classées par elle ont été déplacées ou retirées. Cochez-la pour la réactiver (son bilan repart de zéro).`,
            }),
          );
        }
        const bilan = texteBilan(r);
        if (bilan) texte.append(Object.assign(document.createElement("span"), { className: "regle-bilan", textContent: bilan }));
        const modifier = Object.assign(document.createElement("button"), { type: "button", className: "secondaire petit", textContent: "Modifier…" });
        modifier.addEventListener("click", () => editer(r));
        li.append(
          active,
          texte,
          action("↑", "Monter (passe avant les suivantes)", () => envoyer({ type: "deplacerRegle", id: r.id, sens: -1 })),
          action("↓", "Descendre", () => envoyer({ type: "deplacerRegle", id: r.id, sens: 1 })),
          modifier,
          action("Supprimer", "Supprimer la règle (les conversations déjà classées restent où elles sont)", async () =>
            (await confirmer(`Supprimer la règle « ${titre.textContent} » ?`, { titre: "Supprimer la règle", ok: "Supprimer", danger: true }))
              ? envoyer({ type: "supprimerRegle", id: r.id })
              : liste,
          ),
        );
        return li;
      }),
    );
  };
  void afficherRegles().catch(console.error);

  // Règles intégrées : un interrupteur chacune (toutes actives par défaut).
  const listeIntegrees = document.getElementById("regles-integrees") as HTMLUListElement;
  const statutIntegrees = document.getElementById("statut-integrees") as HTMLElement;
  void envoyer<Reglages>({ type: "lireReglages" }).then((reglages) => {
    listeIntegrees.replaceChildren(
      ...REGLES_INTEGREES.map((ri) => {
        const li = document.createElement("li");
        const id = `integree-${ri.id}`;
        const caseI = Object.assign(document.createElement("input"), { type: "checkbox", id, checked: reglages.reglesIntegrees[ri.id] });
        caseI.addEventListener("change", async () => {
          try {
            await envoyer({ type: "modifierReglages", reglages: { reglesIntegrees: { [ri.id]: caseI.checked } as Reglages["reglesIntegrees"] } });
            statutIntegrees.textContent = "Enregistré : « À classer » est recalculé.";
          } catch (e) {
            caseI.checked = !caseI.checked;
            statutIntegrees.textContent = "Erreur d'enregistrement : voir la console";
            console.error(e);
          }
        });
        const texte = document.createElement("label");
        texte.className = "regle-texte";
        texte.htmlFor = id;
        texte.append(Object.assign(document.createElement("strong"), { textContent: ri.libelle }), Object.assign(document.createElement("span"), { textContent: ri.aide }));
        li.append(caseI, texte);
        return li;
      }),
    );
  }, console.error);

  // Bilan des suggestions par sorte.
  const tableStats = document.getElementById("stats-suggestions") as HTMLTableElement;
  void envoyer<StatSuggestion[]>({ type: "statsSuggestions" }).then((stats) => {
    const ligne = (cellules: string[], entete = false) => {
      const tr = document.createElement("tr");
      for (const c of cellules) tr.append(Object.assign(document.createElement(entete ? "th" : "td"), { textContent: c }));
      return tr;
    };
    const taux = (s: StatSuggestion) => (s.proposees ? `${Math.round((100 * s.acceptees) / s.proposees)} %` : "—");
    tableStats.replaceChildren(
      ligne(["Sorte", "Affichées", "Suivies", "Refusées", "Taux suivi"], true),
      ...stats.map((s) => ligne([SORTES_SUGGESTION.find((x) => x.id === s.sorte)?.libelle ?? s.sorte, String(s.proposees), String(s.acceptees), String(s.refusees), taux(s)])),
    );
  }, console.error);

  const listeEcartees = document.getElementById("suggestions-ecartees") as HTMLUListElement;
  const afficherEcartees = async (liste?: SuggestionEcartee[]) => {
    const [ecartees, donnees] = await Promise.all([
      liste ?? envoyer<SuggestionEcartee[]>({ type: "listerSuggestionsEcartees" }),
      envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }),
    ]);
    if (!ecartees.length) {
      listeEcartees.replaceChildren(Object.assign(document.createElement("li"), { className: "vide", textContent: "Aucune." }));
      return;
    }
    listeEcartees.replaceChildren(
      ...ecartees.map((e, i) => {
        const li = document.createElement("li");
        const t = Object.assign(document.createElement("div"), { className: "regle-texte" });
        t.append(
          Object.assign(document.createElement("strong"), { textContent: nomCible(e.dossierId, donnees) }),
          Object.assign(document.createElement("span"), { textContent: `plus proposé d'après ${e.nom ?? e.source}` }),
        );
        const b = Object.assign(document.createElement("button"), { type: "button", className: "secondaire petit", textContent: "Rétablir" });
        b.addEventListener("click", () => void envoyer<SuggestionEcartee[]>({ type: "retablirSuggestion", index: i }).then(afficherEcartees, console.error));
        li.append(t, b);
        return li;
      }),
    );
  };
  void afficherEcartees().catch(console.error);

  // Comptes : suivi dans « À classer », nom court, couleur (enregistrés à chaque changement).
  const listeComptes = document.getElementById("liste-comptes") as HTMLUListElement;
  const statutComptes = document.getElementById("statut-comptes") as HTMLElement;
  const modifierCompte = async (compteId: string, modifs: Partial<Pick<CompteArgos, "suivi" | "nom" | "couleur">>) => {
    try {
      actions.comptesChanges(await envoyer<CompteArgos[]>({ type: "modifierCompte", compteId, modifs }));
      statutComptes.textContent = "Enregistré";
    } catch (e) {
      statutComptes.textContent = e instanceof Error ? e.message : "Erreur d'enregistrement : voir la console";
      console.error(e);
    }
  };
  const afficherComptes = (liste: CompteArgos[]) => {
    if (!liste.length) {
      listeComptes.replaceChildren(Object.assign(document.createElement("li"), { className: "vide", textContent: "Aucun compte de messagerie." }));
      return;
    }
    listeComptes.replaceChildren(
      ...liste.map((c) => {
        const li = document.createElement("li");
        const suivi = document.createElement("input");
        suivi.type = "checkbox";
        suivi.checked = c.suivi;
        suivi.setAttribute("aria-label", `Suivre ${c.nomThunderbird} dans « À classer »`);
        suivi.title = "Suivi dans « À classer »";
        suivi.addEventListener("change", () => void modifierCompte(c.id, { suivi: suivi.checked }));
        const couleur = document.createElement("input");
        couleur.type = "color";
        couleur.value = c.couleur;
        couleur.setAttribute("aria-label", `Couleur de ${c.nomThunderbird}`);
        couleur.addEventListener("change", () => void modifierCompte(c.id, { couleur: couleur.value }));
        const nom = document.createElement("input");
        nom.type = "text";
        nom.value = c.nom;
        nom.maxLength = 30;
        nom.setAttribute("aria-label", `Nom court de ${c.nomThunderbird}`);
        nom.addEventListener("change", () => void modifierCompte(c.id, { nom: nom.value }));
        const adresse = document.createElement("span");
        adresse.className = "compte-adresse";
        adresse.textContent = c.adresses.join(", ") || c.nomThunderbird;
        if (c.parDefaut) adresse.textContent += " · compte par défaut";
        couleur.dataset.expert = nom.dataset.expert = "";
        li.append(suivi, couleur, nom, adresse);
        return li;
      }),
    );
  };
  void envoyer<CompteArgos[]>({ type: "listerComptes" }).then(afficherComptes, (e) => {
    statutComptes.textContent = "Erreur : voir la console";
    console.error(e);
  });

  const delai = document.getElementById("delai") as HTMLInputElement;
  const statut = document.getElementById("statut-delai") as HTMLElement;
  const delaiEcheance = document.getElementById("delai-echeance") as HTMLInputElement;
  const statutEcheance = document.getElementById("statut-echeance") as HTMLElement;
  const seuil = document.getElementById("seuil") as HTMLInputElement;
  const statutSeuil = document.getElementById("statut-seuil") as HTMLElement;
  const joursAClasser = document.getElementById("jours-a-classer") as HTMLInputElement;
  const statutAClasser = document.getElementById("statut-a-classer") as HTMLElement;
  const debutAClasser = document.getElementById("debut-a-classer") as HTMLInputElement;
  const periodeJours = document.getElementById("periode-jours") as HTMLInputElement;
  const periodeDate = document.getElementById("periode-date") as HTMLInputElement;
  const rappelSauvegarde = document.getElementById("rappel-sauvegarde") as HTMLInputElement;
  const statutDebut = document.getElementById("statut-debut") as HTMLElement;
  const statutRecalcul = document.getElementById("statut-recalcul") as HTMLElement;
  const fichier = document.getElementById("fichier-import") as HTMLInputElement;

  const boiteApparences = document.getElementById("apparences") as HTMLFieldSetElement;
  const statutApparence = document.getElementById("statut-apparence") as HTMLElement;

  function afficherApparences(actuelle: Apparence): void {
    boiteApparences.replaceChildren(
      ...APPARENCES.map((a) => {
        const label = document.createElement("label");
        label.className = "apparence";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "apparence";
        radio.value = a.id;
        radio.checked = a.id === actuelle;
        radio.addEventListener("change", async () => {
          appliquerApparence(a.id);
          try {
            await envoyer({ type: "modifierReglages", reglages: { apparence: a.id } });
            statutApparence.textContent = "Enregistré";
          } catch (e) {
            statutApparence.textContent = "Erreur d'enregistrement : voir la console";
            console.error(e);
          }
        });
        const titre = document.createElement("span");
        titre.append(radio, document.createTextNode(a.label));
        const aide = document.createElement("small");
        aide.textContent = a.aide;
        label.append(titre, aide);
        return label;
      }),
    );
  }

  async function charger(): Promise<void> {
    const r = await envoyer<Reglages>({ type: "lireReglages" });
    afficherApparences(r.apparence);
    delai.value = String(r.delaiRelanceJours);
    delaiEcheance.value = String(r.delaiEcheanceJours);
    seuil.value = String(r.seuilDiffusion);
    joursAClasser.value = String(r.joursAClasser);
    debutAClasser.value = r.debutAClasser;
    periodeDate.checked = !!r.debutAClasser;
    periodeJours.checked = !r.debutAClasser;
    rappelSauvegarde.value = String(r.rappelSauvegardeJours);
    afficherDerniereSauvegarde(r.derniereSauvegarde);
  }

  function afficherDerniereSauvegarde(derniere: string): void {
    const p = document.getElementById("derniere-sauvegarde") as HTMLElement;
    p.textContent = derniere
      ? `Dernière sauvegarde : le ${new Date(derniere).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}.`
      : "Aucune sauvegarde exportée pour l'instant.";
  }

  /** Réglage numérique enregistré après une courte pause dans la saisie. */
  function reglageNumerique(
    champ: HTMLInputElement,
    zoneStatut: HTMLElement,
    min: number,
    max: number,
    unite: string,
    versReglages: (n: number) => Partial<Reglages>,
  ): void {
    let minuteur: number | undefined;
    champ.addEventListener("input", () => {
      clearTimeout(minuteur);
      enAttente.delete(champ);
      const n = Number(champ.value);
      if (!Number.isInteger(n) || n < min || n > max) {
        zoneStatut.textContent = `Entre ${min} et ${max} ${unite}`;
        return;
      }
      zoneStatut.textContent = "…";
      const envoi = async () => {
        clearTimeout(minuteur);
        enAttente.delete(champ);
        try {
          await envoyer({ type: "modifierReglages", reglages: versReglages(n) });
          zoneStatut.textContent = "Enregistré";
        } catch (e) {
          zoneStatut.textContent = "Erreur d'enregistrement : voir la console";
          console.error(e);
        }
      };
      enAttente.set(champ, envoi);
      minuteur = window.setTimeout(() => void envoi(), 500);
    });
  }

  reglageNumerique(delai, statut, 1, 90, "jours", (n) => ({ delaiRelanceJours: n }));
  reglageNumerique(delaiEcheance, statutEcheance, 1, 90, "jours", (n) => ({ delaiEcheanceJours: n }));
  reglageNumerique(joursAClasser, statutAClasser, 1, JOURS_A_CLASSER_MAX, "jours", (n) => ({ joursAClasser: n }));
  /** Date de début de « À classer » : enregistrée dès qu'elle est complète, ou effacée. */
  async function enregistrerDebut(jour: string): Promise<void> {
    try {
      await envoyer({ type: "modifierReglages", reglages: { debutAClasser: jour } });
      statutDebut.textContent = jour ? "Enregistré" : "";
      statutAClasser.textContent = jour ? "" : "Enregistré";
    } catch (e) {
      statutDebut.textContent = "Erreur d'enregistrement : voir la console";
      console.error(e);
    }
  }
  // Une seule période (12/12/2026) : « les N derniers jours » (date effacée) ou « depuis le … ».
  const ilYA = (jours: number) => {
    const d = new Date(Date.now() - jours * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  debutAClasser.min = ilYA(JOURS_A_CLASSER_MAX);
  debutAClasser.max = ilYA(0);
  const choisirJours = () => {
    if (periodeJours.checked && !debutAClasser.value) return;
    periodeJours.checked = true;
    debutAClasser.value = "";
    void enregistrerDebut("");
  };
  const choisirDate = () => {
    periodeDate.checked = true;
    if (!debutAClasser.value) debutAClasser.value = ilYA(0);
    if (/^\d{4}-\d{2}-\d{2}$/.test(debutAClasser.value)) void enregistrerDebut(debutAClasser.value);
  };
  periodeJours.addEventListener("change", choisirJours);
  joursAClasser.addEventListener("focus", choisirJours);
  periodeDate.addEventListener("change", choisirDate);
  debutAClasser.addEventListener("change", () => {
    if (debutAClasser.value === "") choisirJours();
    else choisirDate();
  });

  reglageNumerique(seuil, statutSeuil, 2, 500, "destinataires", (n) => ({ seuilDiffusion: n }));

  document.getElementById("recalculer")?.addEventListener("click", async () => {
    const ok = await confirmer(
      "Recalculer les interlocuteurs de toutes les conversations avec le seuil actuel ?\n\n" +
        "Les fiches de l'annuaire (noms, rôles, téléphones) sont conservées ; seuls les comptages sont refaits, à la prochaine consultation.",
      { titre: "Recalculer les interlocuteurs", ok: "Recalculer" },
    );
    if (!ok) return;
    statutRecalcul.textContent = "…";
    try {
      await envoyer({ type: "recalculerProtagonistes" });
      statutRecalcul.textContent = "Fait : les comptages seront refaits à la prochaine consultation";
    } catch (e) {
      statutRecalcul.textContent = "Erreur : voir la console";
      console.error(e);
    }
  });

  reglageNumerique(rappelSauvegarde, document.getElementById("statut-rappel") as HTMLElement, 0, 90, "jours", (n) => ({
    rappelSauvegardeJours: n,
  }));
  document.getElementById("exporter")?.addEventListener("click", () => {
    exporter().then(() => afficherDerniereSauvegarde(new Date().toISOString()), (e) => {
      void alerte("Voir la console pour le détail.", "Export impossible");
      console.error(e);
    });
  });
  document.getElementById("ouvrir-dossier-sauvegardes")?.addEventListener("click", () => {
    const statut = document.getElementById("statut-dossier-sauvegardes");
    void ouvrirDossierSauvegardes().then((m) => statut && (statut.textContent = m));
  });
  // Sauvegarde téléchargée avant chaque mise à jour : réglage + permission « downloads » (demandée au clic).
  const avantMaj = document.getElementById("sauvegarde-avant-maj") as HTMLInputElement | null;
  const statutAvantMaj = document.getElementById("statut-sauvegarde-avant-maj");
  if (avantMaj) {
    const PERMISSION = { permissions: ["downloads"] };
    void Promise.all([
      messenger.permissions.contains(PERMISSION).catch(() => false),
      envoyer<boolean>({ type: "sauvegardeAvantMaj" }),
    ]).then(([permission, actif]) => (avantMaj.checked = !!permission && actif), console.error);
    avantMaj.addEventListener("change", async () => {
      try {
        if (avantMaj.checked) {
          // Directement dans le geste : Thunderbird n'accorde une permission qu'à la suite d'un clic.
          const accordee = await messenger.permissions.request(PERMISSION).catch(() => false);
          if (!accordee) {
            avantMaj.checked = false;
            if (statutAvantMaj) statutAvantMaj.textContent = "Sans l'autorisation « Téléchargements », Argos ne peut pas télécharger de sauvegarde.";
            return;
          }
        }
        await envoyer({ type: "reglerSauvegardeAvantMaj", actif: avantMaj.checked });
        if (statutAvantMaj) statutAvantMaj.textContent = "Enregistré";
      } catch (e) {
        if (statutAvantMaj) statutAvantMaj.textContent = "Erreur d'enregistrement : voir la console";
        console.error(e);
      }
    });
  }
  document.getElementById("repartir-zero")?.addEventListener("click", () => void repartirDeZero());
  document.getElementById("importer")?.addEventListener("click", () => {
    fichier.value = "";
    fichier.click();
  });
  fichier.addEventListener("change", async () => {
    const f = fichier.files?.[0];
    if (f && (await importerFichier(f))) {
      await charger();
      await actions.donneesChangees();
    }
  });

  // --- Version et mises à jour --------------------------------------------------------

  const statutMaj = document.getElementById("statut-maj") as HTMLElement;

  const dateLongue = (iso: string) =>
    new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });


  async function chargerMisesAJour(): Promise<void> {
    const infos = await envoyer<InfosMiseAJour>({ type: "infosMiseAJour" });
    versionALOuverture ??= infos.version;
    const faite = document.getElementById("maj-faite") as HTMLElement;
    faite.hidden = infos.version === versionALOuverture;
    if (!faite.hidden) {
      (document.getElementById("texte-maj-faite") as HTMLElement).textContent =
        `Argos vient d'être mis à jour en ${infos.version}, depuis l'ouverture de cet onglet. ` +
        "Rechargez-le pour afficher la nouvelle version.";
    }
    const version = document.getElementById("version-argos") as HTMLElement;
    version.textContent =
      `Version installée : ${infos.version}` +
      (infos.derniere ? ` (mise à jour depuis la ${infos.derniere.de} le ${dateLongue(infos.derniere.le)})` : "");
    const attente = document.getElementById("maj-en-attente") as HTMLElement;
    attente.hidden = !infos.enAttente;
    if (infos.enAttente) {
      (document.getElementById("texte-en-attente") as HTMLElement).textContent =
        `La version ${infos.enAttente} est prête. Elle s'installera au prochain démarrage de Thunderbird, ` +
        "ou tout de suite (les onglets d'Argos se fermeront).";
    }
    afficherInstantanes(infos.instantanes);
  }

  function afficherInstantanes(liste: InfosMiseAJour["instantanes"]): void {
    const ul = document.getElementById("instantanes") as HTMLUListElement;
    if (!liste.length) {
      const li = document.createElement("li");
      li.className = "vide";
      li.textContent = "Aucune copie pour l'instant.";
      ul.replaceChildren(li);
      return;
    }
    ul.replaceChildren(
      ...liste.map((i) => {
        const li = document.createElement("li");
        const quand = document.createElement("span");
        quand.className = "quand";
        quand.textContent = dateLongue(i.le);
        const raison = document.createElement("small");
        raison.textContent = `${i.raison} · Argos ${i.versionArgos}`;
        quand.append(raison);

        const dl = document.createElement("button");
        dl.type = "button";
        dl.className = "secondaire";
        dl.textContent = "Télécharger";
        dl.addEventListener("click", async () => {
          try {
            const s = await envoyer<unknown>({ type: "lireInstantane", id: i.id });
            telecharger(`${nomHorodate("argos-copie")}.json`, JSON.stringify(s, null, 2), "application/json");
          } catch (e) {
            void alerte("Voir la console pour le détail.", "Téléchargement impossible");
            console.error(e);
          }
        });

        const rest = document.createElement("button");
        rest.type = "button";
        rest.className = "secondaire";
        rest.textContent = "Restaurer…";
        rest.addEventListener("click", async () => {
          const ok = await confirmer(
            [
              `Revenir aux données du ${dateLongue(i.le)} (${i.raison}) ?`,
              "Toutes les données Argos actuelles seront REMPLACÉES. Une copie des données actuelles est faite d'abord : elle apparaîtra dans cette liste.",
              "Les mails ne sont pas modifiés.",
            ].join("\n\n"),
            { titre: "Restaurer une copie", ok: "Restaurer", danger: true },
          );
          if (!ok) return;
          try {
            const b = await envoyer<BilanImport>({ type: "restaurerInstantane", id: i.id });
            await alerte(
              `${b.domaines} domaine(s), ${b.dossiers} dossier(s), ${b.conversations} conversation(s), ${b.rattachements} rattachement(s).`,
              "Copie restaurée",
            );
            await charger();
            await chargerMisesAJour();
            await actions.donneesChangees();
          } catch (e) {
            await alerte(e instanceof Error ? e.message : String(e), "Restauration impossible");
            console.error(e);
          }
        });
        li.append(quand, dl, rest);
        return li;
      }),
    );
  }

  document.getElementById("verifier-maj")?.addEventListener("click", async () => {
    statutMaj.textContent = "…";
    try {
      const v = await envoyer<VerificationMiseAJour>({ type: "verifierMiseAJour" });
      statutMaj.textContent = v.disponible
        ? `La version ${v.disponible} est disponible. Thunderbird la téléchargera à sa prochaine vérification ; ` +
          "pour ne pas attendre : menu Outils → Modules et thèmes → roue dentée → Rechercher des mises à jour."
        : `Argos est à jour (${v.installee}).`;
      await chargerMisesAJour();
    } catch (e) {
      statutMaj.textContent = "Vérification impossible (réseau ?) : voir la console";
      console.error(e);
    }
  });

  document.getElementById("installer-maj")?.addEventListener("click", async () => {
    const ok = await confirmer("Installer la nouvelle version maintenant ? Les onglets d'Argos vont se fermer.", {
      titre: "Installer la mise à jour",
      ok: "Installer",
    });
    if (ok) await envoyer({ type: "installerMiseAJour" });
  });


  rafraichirMisesAJour = chargerMisesAJour;
  document.getElementById("recharger-page")?.addEventListener("click", () => location.reload());

  chargerMisesAJour().catch((e) => {
    statutMaj.textContent = "Erreur : voir la console";
    console.error(e);
  });

  charger().catch((e) => {
    statut.textContent = "Erreur : voir la console";
    console.error(e);
  });
}


/** Mémoire de l'onglet qui désigne des données effacées (domaines dépliés, récents, domaine choisi). */
const MEMOIRE_DE_DONNEES = ["argos.domainesDeplies", "argos.dossiersRecents", "argos.dossiersDomaine"];

/**
 * Après « Repartir de zéro » : la mémoire de l'onglet (localStorage) qui désigne des données part
 * toujours ; sans « Garder les réglages », toute la mémoire d'Argos part aussi (encarts fermés, tuiles
 * choisies, affichages), sauf l'apparence : l'onglet se montre comme à l'installation.
 */
function oublierMemoireOnglet(garderReglages: boolean): void {
  for (const cle of Object.keys(localStorage)) {
    if (!cle.startsWith("argos.") || cle === "argos.apparence") continue;
    if (!garderReglages || MEMOIRE_DE_DONNEES.includes(cle)) localStorage.removeItem(cle);
  }
}

/** « Repartir de zéro… » : réglages gardés ou non (case), confirmation en tapant EFFACER, sauvegarde d'abord. */
async function repartirDeZero(): Promise<void> {
  const dlg = document.createElement("dialog");
  dlg.className = "dialogue";
  const form = document.createElement("form");
  form.method = "dialog";
  const titre = document.createElement("h2");
  titre.textContent = "Repartir de zéro";
  const texte = document.createElement("p");
  texte.textContent =
    "Seront effacés : domaines, dossiers (champs, notes, tâches, déplacements), le classement de vos mails (quel fil est dans quel dossier, avec son état), l'annuaire, les règles et les dossiers Thunderbird associés. " +
    "Une sauvegarde complète est d'abord téléchargée, et une copie automatique permet d'annuler (Options → Version et mises à jour → Restaurer). Les mails ne sont pas touchés.";
  const garder = document.createElement("label");
  garder.className = "case";
  const caseGarder = document.createElement("input");
  caseGarder.type = "checkbox";
  caseGarder.checked = true;
  garder.append(caseGarder, " Garder les réglages de cet ordinateur (apparence, comptes, agendas, clé Albert, délais, affichages). Sinon, Argos repart comme à l'installation, Options en mode simple.");
  const saisie = document.createElement("label");
  saisie.className = "saisie";
  const champ = document.createElement("input");
  champ.autocomplete = "off";
  saisie.append("Pour confirmer, tapez EFFACER", champ);
  const erreur = document.createElement("p");
  erreur.className = "conv-erreur";
  const actions = document.createElement("div");
  actions.className = "actions";
  const annuler = Object.assign(document.createElement("button"), { type: "submit", className: "secondaire", textContent: "Annuler" });
  const ok = Object.assign(document.createElement("button"), { type: "button", className: "danger", textContent: "Tout effacer", disabled: true });
  actions.append(annuler, ok);
  form.append(titre, texte, garder, saisie, erreur, actions);
  dlg.append(form);
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  champ.addEventListener("input", () => (ok.disabled = champ.value.trim().toUpperCase() !== "EFFACER"));
  ok.addEventListener("click", async () => {
    ok.disabled = annuler.disabled = true;
    erreur.textContent = "Sauvegarde, puis effacement…";
    try {
      await exporter("argos-avant-remise-a-zero");
      await envoyer({ type: "repartirDeZero", garderReglages: caseGarder.checked });
      oublierMemoireOnglet(caseGarder.checked);
      location.reload();
    } catch (e) {
      erreur.textContent = `Rien n'a été effacé : ${e instanceof Error ? e.message : String(e)}`;
      annuler.disabled = false;
    }
  });
  dlg.showModal();
  champ.focus();
}
