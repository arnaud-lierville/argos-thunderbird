// Onglet « Mes dossiers » (ouvert depuis le bouton « Dossiers » de la barre d'espaces).
// Vue Aujourd'hui, arbre domaines → dossiers, fiche éditable avec le fil des conversations.

import {
  envoyer,
  PERSONNE_TRANSVERSALE_DOSSIERS,
  type Avis,
  type DomaineSaisi,
  type DomainesEtDossiers,
  type DomaineModifie,
  type FicheContact,
  type FicheEtablissement,
  type ListeEtablissements,
  type LigneAnnuaire,
  type ProtagonistesDuDossier,
  type ContenuMail,
  type FilConversation,
  type MailDuFil,
  type LigneConversation,
  type ModifsDossier,
  type ResumeDossier,
  type VueAujourdhui,
  type EtatSauvegardesMail,
  type LigneEcheance,
  type Reglages,
  type BilanClassement,
  type LotClassement,
  type DocumentDossier,
  type GenreDocument,
  type CategorieLien,
  type LienDossier,
  type GroupeAClasser,
  type AideRattachement,
  type SuggestionClassement,
  type VueAClasser,
  type CompteArgos,
  type ResultatsRecherche,
  type RegleAffichee,
  type BilanDetachement,
  type Detachement,
  type InfosMiseAJour,
  type ActionAnnulable,
  type AgendaAffiche,
} from "./messages";
import { toast, toastApres } from "./toast";
import { echeanceFaite } from "./echeances";
import { iconeMessagerie } from "./vue-messageries";
import type { Messagerie } from "./messageries";
import { afficherStatistiques } from "./vue-statistiques";
import { afficherDossiersTb } from "./vue-dossiers-thunderbird";
import { verifierModeBase } from "./mode-base-page";
import { messageErreur } from "./retours";
import { assistantPour, ouvrirRapport, remplirRapports } from "./vue-assistant";
import { definirActionsTaches, listeTachesAujourdhui, remplirTachesFiche } from "./vue-taches";
import { etapeProfilAccueil, enregistrerProfilAccueil, type BrouillonProfil } from "./vue-profil";
import { definirContexteDeplacements, encartDeplacements, ouvrirDeplacement, remplirDeplacementsFiche, resumeDeplacements, syntheseDeplacements } from "./vue-deplacements";
import { JOURS_RAPPEL_OM, lieuEtablissement, type LigneDeplacement } from "./deplacements";
import { afficherVueAgenda, blocAgendaAujourdhui, definirActionsRendezVous, encartRendezVousSupprimes, remplirRendezVousFiche } from "./vue-agenda";
import journalArgos from "../CHANGELOG.md?raw";
import { notesDepuis, versionLisible } from "./nouveautes";
import { exporter, importerFichier, nomHorodate, telecharger } from "./sauvegarde";
import { encartSauvegardeRecue, restaurerSauvegardeMail } from "./sauvegarde-mail";
import { estIcone, icone, type NomIcone } from "./icones";
import { ICONES_DOMAINES, iconeDomaine, marqueDomaine } from "./icones-domaines";
import { alerte, confirmer, installerDialoguesDeplacables, installerInfobulles } from "./ui";
import { appliquerApparence, installerApparence } from "./apparence";
import { MODELES_DOMAINE, PALETTE, type ModeleDomaine } from "./modeles";
import { afficherDomaineRapide } from "./domaine-rapide";
import { ouvrirEditeurRegle, type SaisieRegle } from "./regles";
import { avecSuggestions } from "./suggestions";
import { installerCroquis, marquerCroquis, poserCroquis, tracerCoche } from "./croquis";
import { definirOuvertureLiens, editeurMarkdown, texteSansMarques } from "./editeur-markdown";
import { afficherOptions, enregistrerOptionsEnAttente, optionsAffichees, rafraichirMisesAJour } from "./vue-options";
import { barreFiltres, correspondTexte, dansPeriode, filtresActifs, filtresDe, rendreFocusFiltre, trier, type FiltresListe } from "./filtres-listes";
import {
  APPARENCES,
  ETATS_RATTACHEMENT,
  JOURS_A_CLASSER_MAX,
  type Apparence,
  type ChampPropre,
  type Contact,
  type Domaine,
  type Dossier,
  type Etablissement,
  type EtatDossier,
  type EtatRattachement,
  type Participant,
} from "./types";

const ETATS_DOSSIER: { id: EtatDossier; label: string }[] = [
  { id: "actif", label: "Actif" },
  { id: "veille", label: "En veille" },
  { id: "clos", label: "Clos" },
];
/** Hors de l'arbre et des listes, jamais proposé ; retrouvé par la recherche et la page du domaine. */
const ARCHIVE: EtatDossier = "archive";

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
const clTitre = document.getElementById("cl-titre") as HTMLElement;
const clEtatsBloc = document.getElementById("cl-etats-bloc") as HTMLFieldSetElement;
const clEtats = document.getElementById("cl-etats") as HTMLElement;

/** Préfixe des sélections « vue d'ensemble d'un domaine » (les autres sont des id de dossier ou « aujourdhui »). */
const DOMAINE = "domaine:";
/** Sélections de l'annuaire : la liste, ou la fiche d'une personne (« contact:adresse »). */
const ANNUAIRE = "annuaire";
const CONTACT = "contact:";

/** Fiches de l'annuaire (hors ignorées), pour la recherche de l'arbre. */
let contacts: Contact[] = [];
/** Comptes de Thunderbird (pastilles, filtre, compte habituel d'un domaine). */
let comptes: CompteArgos[] = [];

/** Établissements de l'académie (données publiques gardées en local). */
const ETABLISSEMENTS = "etablissements";
const ETAB = "etab:";
/** « Quoi de neuf » : ouvert une fois après une mise à jour, ou depuis Options. */
const NOUVEAUTES = "nouveautes";
/** Agendas Google (lecture seule) : la vue (son état est dans vue-agenda.ts), la liste des agendas. */
const AGENDA = "agenda";
/** Vue « Statistiques » (ouverte depuis Options → Stockage). */
const STATISTIQUES = "statistiques";
/** Vue « Depuis Thunderbird » : rattacher les fils des dossiers de rangement de Thunderbird (1.6). */
const DOSSIERS_TB = "dossiersTb";
/** Vue d'ensemble des dossiers de tous les domaines (titre « Dossiers » de l'arbre). */
const DOSSIERS = "dossiers";
/** Synthèse des déplacements de tous les domaines. */
const DEPLACEMENTS = "deplacements";
/** « Récents » replié dans l'arbre ("1") ; ouvert par défaut. */
const CLE_RECENTS_REPLIES = "argos.recentsReplies";
let agendas: AgendaAffiche[] = [];
/** Messageries web (Zulip…) : une entrée de l'arbre chacune. */
let messageries: Messagerie[] = [];
let etablissements: Etablissement[] = [];
let etablissementsMajLe: string | null = null;
let etabParUai = new Map<string, Etablissement>();
/** Libellé de choix dans les listes → UAI. */
let uaiParLibelle = new Map<string, string>();
/** « Prénom Nom <adresse> » → adresse, pour les champs « Personne » (liste dl-personnes). */
let emailParLibelle = new Map<string, string>();

/** Carte affichée dans le contenu (une seule à la fois) : détruite à chaque changement de vue. */
let carteActive: { detruire(): void } | null = null;
/** Autres cartes de la vue (parcours des déplacements) : détruites avec elle. */
let cartesAnnexes: { detruire(): void }[] = [];

/** Domaine dont ce dossier est le dossier Général (jamais affiché comme un dossier), s'il l'est. */
function domaineDuGeneral(dossierId: string): Domaine | undefined {
  return donnees.domaines.find((x) => x.dossierGeneralId === dossierId);
}

let donnees: DomainesEtDossiers = { domaines: [], dossiers: [] };
let selection: string | "aujourdhui" = "aujourdhui";
/** Numéro du dernier affichage demandé : une réponse arrivée en retard est ignorée. */
let tour = 0;

/** Ajoute une icône au début d'un élément (bouton icône seule ou avec libellé). */
function avecIcone<T extends HTMLElement>(e: T, nom: NomIcone, taille = 16): T {
  e.prepend(icone(nom, taille));
  return e;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

// ---------------------------------------------------------------------------
// Mise en forme
// ---------------------------------------------------------------------------

/** Échéance « proche », surlignée dans l'apparence Croquis (d'aujourd'hui à ce nombre de jours). */
const ECHEANCE_PROCHE_JOURS = 3;

/** Vue Aujourd'hui : dates « échéance » des dossiers, de la plus proche à la plus lointaine. */
function listeEcheances(lignes: LigneEcheance[], apres: () => void): HTMLElement {
  if (!lignes.length) return el("p", "vide", "Aucune échéance proche.");
  const ul = el("ul", "echeances");
  for (const l of lignes) {
    const li = el("li", l.jours < 0 ? "depassee" : "");
    const nom = el("button", "lien", l.dossier.nom);
    nom.addEventListener("click", () => choisir(l.dossier.id));
    const pastille = marqueDomaine(l.domaine);
    const quand =
      l.jours === 0 ? "aujourd'hui" : l.jours > 0 ? `dans ${l.jours} j` : `dépassée de ${-l.jours} j`;
    const caseQuand = el("span", l.jours < 0 ? "echeance-quand fort" : "echeance-quand");
    const texteQuand = el("span", "", quand);
    if (l.jours >= 0 && l.jours <= ECHEANCE_PROCHE_JOURS) marquerCroquis(texteQuand, "surligne", `${l.dossier.id}:${l.champ}`);
    caseQuand.append(texteQuand);
    li.append(
      el("span", "echeance-date", new Date(`${l.date}T12:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })),
      caseQuand,
      pastille,
      nom,
      el("span", "aide", `${l.domaine.nom} · ${l.champ}`),
    );
    // « Faite » à tout moment (avant, le jour même, après) : elle reste jusque-là (ou la clôture du dossier).
    const champ = l.domaine.champs.find((x) => x.id === l.champId);
    if (champ) {
      const faite = boutonFaite(champ);
      faite.classList.add("echeance-vu");
      faite.addEventListener("click", () => {
        faite.disabled = true;
        void validerEcheance(l.dossier, champ, l.date, apres).catch((e) => {
          faite.disabled = false;
          erreur(e);
        });
      });
      li.append(faite);
    }
    ul.append(li);
  }
  return ul;
}

/** Bouton « ✓ Faite » d'une échéance ; l'infobulle annonce la suite réglée dans le domaine. */
function boutonFaite(c: ChampPropre): HTMLButtonElement {
  const b = avecIcone(el("button", "secondaire petit bouton-faite", "Faite"), "coche", 14);
  b.type = "button";
  b.title =
    c.apresEcheance === "suivante"
      ? `Marquer « ${c.label} » faite, puis saisir la date suivante`
      : c.apresEcheance === "clore"
        ? `Marquer « ${c.label} » faite ; Argos proposera de clore le dossier`
        : `Marquer « ${c.label} » faite : elle ne sera plus rappelée (une autre date le sera)`;
  return b;
}

/** Copie locale du dossier à jour (arbre, fiche) après une réponse de l'arrière-plan. */
function remplacerDossierLocal(d: Dossier): void {
  donnees.dossiers = donnees.dossiers.map((x) => (x.id === d.id ? d : x));
}

/**
 * Marque faite l'échéance d'un champ pour cette date (toast « Annuler »), puis propose la suite réglée
 * dans le domaine : saisir la date suivante, ou clore le dossier (bouton du toast). Jamais imposée.
 */
async function validerEcheance(d: Dossier, c: ChampPropre, date: string, apres: () => void): Promise<void> {
  const marquer = async (faite: boolean) => remplacerDossierLocal(await envoyer<Dossier>({ type: "echeanceFaite", dossierId: d.id, champId: c.id, date, faite }));
  await marquer(true);
  const clore = c.apresEcheance === "clore" && d.etat !== "clos" && d.etat !== ARCHIVE;
  toast({
    message: `« ${c.label} » de ${d.nom} : faite.`,
    icone: "coche",
    annulerLocal: () => marquer(false).then(apres),
    ...(clore
      ? {
          action: {
            libelle: "Clore le dossier",
            faire: () =>
              enregistrer(d.id, { etat: "clos" }).then(() => {
                afficherArbre();
                apres();
              }),
          },
        }
      : {}),
  });
  apres();
  if (c.apresEcheance === "suivante") await demanderDateSuivante(d, c, date, apres);
}

/** Échéance qui revient (visite, séance…) : « Date suivante ? » ; « Plus tard » ou Échap ne change rien. */
async function demanderDateSuivante(d: Dossier, c: ChampPropre, date: string, apres: () => void): Promise<void> {
  const zone = el("label", "champ date-suivante");
  const saisie = el("input");
  saisie.type = "date";
  saisie.min = date;
  zone.append(el("span", "libelle", c.label), saisie);
  // Entrée dans la saisie : « Enregistrer » (le premier bouton du formulaire est « Plus tard »).
  saisie.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    saisie.form?.requestSubmit(saisie.form.querySelector<HTMLButtonElement>('button[value="ok"]'));
  });
  queueMicrotask(() => saisie.focus());
  const ok = await confirmer(`« ${c.label} » du ${jourCourt(date)} est faite. Quelle est la date suivante ?`, {
    titre: d.nom,
    ok: "Enregistrer",
    annuler: "Plus tard",
    contenu: zone,
  });
  const v = saisie.value;
  if (!ok || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v === date) return;
  await enregistrer(d.id, { valeurs: { [c.id]: v } });
  toast({ message: `« ${c.label} » de ${d.nom} : ${jourCourt(v)}.`, icone: "calendrier" });
  apres();
}

/** Fiche : sous un champ échéance, « ✓ Faite » ou « Faite le … · Annuler », selon la date saisie. */
function noteEcheance(d: Dossier, c: ChampPropre, saisie: SaisieChamp, apres: () => void): HTMLElement {
  const note = el("span", "note-echeance");
  const maj = () => {
    note.replaceChildren();
    const date = saisie.lire();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const courant = donnees.dossiers.find((x) => x.id === d.id) ?? d;
    const faite = echeanceFaite(courant, c.id, date);
    if (faite === null) {
      const b = boutonFaite(c);
      b.addEventListener("click", () => {
        b.disabled = true;
        // La date tapée peut ne pas être encore enregistrée : elle l'est d'abord.
        void enregistrerEnAttenteDe(`${d.id}:${c.id}`)
          .then(() => validerEcheance(courant, c, date, apres))
          .catch((e) => {
            b.disabled = false;
            erreur(e);
          });
      });
      note.append(b);
      return;
    }
    const texte = el("span", "faite");
    texte.append(icone("coche", 13), faite ? ` Faite le ${jourCourt(faite)}` : " Faite");
    const defaire = el("button", "lien", "Annuler");
    defaire.type = "button";
    defaire.title = "Remettre cette échéance à faire";
    defaire.addEventListener("click", () => {
      void envoyer<Dossier>({ type: "echeanceFaite", dossierId: d.id, champId: c.id, date, faite: false }).then((r) => {
        remplacerDossierLocal(r);
        maj();
      }, erreur);
    });
    note.append(texte, defaire);
  };
  saisie.surChangement(maj);
  maj();
  return note;
}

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
  const deplier = el("button", "deplier");
  deplier.append(icone("droite", 14));
  deplier.title = "Afficher les mails de la conversation";
  deplier.setAttribute("aria-controls", fil.id);
  const basculer = (ouvert: boolean) => {
    deplier.replaceChildren(icone(ouvert ? "bas" : "droite", 14));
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
    const p = marqueDomaine(l.domaine);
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
  haut.append(sujet);
  // Pastille du compte seulement quand c'est inhabituel (autre que le compte habituel du domaine,
  // ou à défaut que le compte par défaut de Thunderbird).
  const reference = l.domaine?.compteHabituel ?? comptes.find((c) => c.parDefaut)?.id;
  for (const id of l.conversation.comptes ?? []) if (id !== reference) haut.append(...pastillesComptes([id]));
  haut.append(el("span", "conv-date", dateCourte(l.conversation.dernierMail)));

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
    b.dataset.etat = e.id;
    b.addEventListener("click", () => changerEtat(l, e.id, b));
    etats.append(b);
  }
  bas.append(etats);

  const actions = el("div", "conv-actions");
  const deplacer = el("button", "secondaire petit", domaineDuGeneral(l.dossierId) ? "Attribuer…" : "Déplacer…");
  deplacer.title = "Mettre cette conversation dans un autre dossier (ex. sortir de « Général »)";
  deplacer.addEventListener("click", () => ouvrirDeplacer(l));
  actions.append(deplacer);
  const nomCible = domaineDuGeneral(l.dossierId) ? (l.domaine?.nom ?? "ce domaine") : (l.dossier?.nom ?? "ce dossier");
  const retirer = avecIcone(el("button", "retirer"), "x", 14);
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

/** Conversations retenues par les filtres d'une liste (objet et correspondants, période, états, compte), triées. */
function filtrerConversations(lignes: LigneConversation[], f: FiltresListe): LigneConversation[] {
  const gardees = lignes.filter((l) => {
    const c = l.conversation;
    if (!dansPeriode(f, c.dernierMail)) return false;
    if (f.etats.length && !f.etats.includes(l.etat)) return false;
    // Comptes pas encore relevés : la conversation reste (comme le filtre d'Aujourd'hui).
    if (f.compte && c.comptes?.length && !c.comptes.includes(f.compte)) return false;
    if (!f.texte.trim()) return true;
    const adresses = (c.contacts ?? []).map((x) => x.email);
    return correspondTexte(f, [c.sujet, ...c.participants, ...adresses, ...adresses.map(nomPersonne)].join(" "));
  });
  return trier(gardees, f, (l) => l.conversation.dernierMail);
}

/** Au-dessous de ce nombre de conversations, pas de barre de filtres (elle encombrerait). */
const SEUIL_FILTRES = 4;

/**
 * Liste de conversations avec sa barre de filtres (« à attribuer » de la page du domaine, conversations
 * de la fiche). Un changement de filtre ne redessine que cette liste ; les filtres restent le temps de la session.
 */
function listeFiltrable(cle: string, lignes: LigneConversation[], opts: { dossier: boolean; vide: string }): HTMLElement {
  const zone = el("div", "liste-filtrable");
  const f = filtresDe(cle);
  const dessiner = () => {
    const avant = document.activeElement;
    const affichees = filtrerConversations(lignes, f);
    const avecBarre = lignes.length >= SEUIL_FILTRES || filtresActifs(f);
    const barre = avecBarre
      ? [barreFiltres(f, { cle, total: lignes.length, affiches: affichees.length, etats: ETATS_RATTACHEMENT, comptes, changer: dessiner })]
      : [];
    const liste = lignes.length && !affichees.length ? el("p", "vide", "Aucune conversation avec ces filtres.") : listeConversations(affichees, opts);
    zone.replaceChildren(...barre, liste);
    rendreFocusFiltre(cle, avant);
  };
  dessiner();
  return zone;
}

/** « RE: TR: Objet » → « objet », pour ne répéter l'objet d'un mail que s'il change vraiment. */
function sujetDeBase(s: string): string {
  return s.replace(/^\s*((re|tr|fwd?|aw|wg)\s*(\[\d+\])?\s*:\s*)+/i, "").trim().toLowerCase();
}

function dateHeure(iso: string): string {
  return `${dateCourte(iso)} ${new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

function taille(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

// ---------------------------------------------------------------------------
// « Quoi de neuf » après une mise à jour (notes du CHANGELOG intégré au build)
// ---------------------------------------------------------------------------

/** « Quoi de neuf » ouvert par Argos après une mise à jour (et non depuis Options) : confettis. */
let nouveautesAuto = false;

function afficherNouveautes(infos: InfosMiseAJour, rendreMarkdown: (texte: string) => string): void {
  const jour = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  // La dernière mise à jour notée est celle qui a installé cette version : notes depuis la précédente.
  const maj = infos.derniere?.vers === infos.version ? infos.derniere : null;
  const notes = notesDepuis(journalArgos, maj?.de ?? null, infos.version);
  const page = el("section", "nouveautes");

  // En-tête : l'œil d'Argos et un titre accueillant.
  const entete = el("div", "nouveautes-entete");
  const logo = el("img", "nouveautes-logo") as HTMLImageElement;
  logo.src = "icons/argos.svg";
  logo.alt = "";
  const titres = el("div");
  titres.append(
    el("h2", "", "Du nouveau dans Argos !"),
    el("p", "", `Version ${versionLisible(journalArgos, infos.version)}${maj ? ` · depuis la ${versionLisible(journalArgos, maj.de)}` : ""}`),
  );
  entete.append(logo, titres);
  page.append(entete);

  // Une carte par nouveauté (rubrique « En bref ») ; un intertitre par version s'il y en a plusieurs.
  let rang = 0;
  const avecCartes = notes.filter((n) => n.enBref.length);
  for (const n of avecCartes) {
    if (avecCartes.length > 1) page.append(el("h3", "nouveautes-intertitre", n.version ? `Version ${n.version}` : "En préparation"));
    const cartes = el("ul", "nouveautes-cartes");
    for (const b of n.enBref) {
      const li = el("li");
      li.style.setProperty("--rang", String(rang++));
      const pastille = el("span", "nouveautes-icone");
      pastille.append(icone(estIcone(b.icone) ? b.icone : "etincelles", 22));
      li.append(pastille, el("strong", "", b.titre), el("span", "", b.texte));
      cartes.append(li);
    }
    page.append(cartes);
  }
  if (!avecCartes.length && !notes.length) page.append(el("p", "vide", "Pas de notes pour cette version."));

  // La rubrique « Données » du CHANGELOG, technique, est remplacée par cette phrase.
  const recente = (i: InfosMiseAJour["instantanes"][number]) => !maj || Math.abs(new Date(i.le).getTime() - new Date(maj.le).getTime()) < 6 * 3600 * 1000;
  const migration = infos.instantanes.some((i) => i.raison.startsWith("avant la migration") && i.versionArgos === infos.version && recente(i));
  const copie = migration || infos.instantanes.some((i) => i.raison.startsWith("avant la mise à jour") && i.raison.endsWith(`→ ${infos.version}`));
  const donnees = el("p", "nouveautes-donnees");
  donnees.append(
    icone("coche", 16),
    (migration ? "Vos données ont été converties au nouveau format." : "Vos données sont intactes.") +
      (copie ? " Une copie en a été faite avant la mise à jour." : ""),
  );
  page.append(donnees);

  // Tout le détail (le CHANGELOG, sans la rubrique « Données »), replié.
  if (notes.some((n) => n.resume || n.rubriques.length)) {
    const detail = el("details", "nouveautes-detail");
    detail.append(el("summary", "", `Tout le détail (${notes.map((n) => n.version ?? "en préparation").join(", ")})`));
    for (const n of notes) {
      detail.append(el("h3", "", n.version ? `${n.version}${n.date ? ` · ${jour(n.date)}` : ""}` : "En préparation (pas encore publiée)"));
      const rendu = (md: string) => {
        const d = el("div", "md-rendu nouveautes-texte");
        // HTML sûr : markdown-it sans HTML brut (rendu-markdown.ts).
        d.innerHTML = rendreMarkdown(md);
        return d;
      };
      if (n.resume) detail.append(rendu(n.resume));
      for (const r of n.rubriques) detail.append(el("h4", "", r.titre), rendu(r.markdown));
    }
    page.append(detail);
  }

  // Dernière carte : un problème, une idée ?
  const retour = el("section", "nouveautes-retours");
  const versRetours = el("button", "secondaire", "Le dire");
  versRetours.type = "button";
  versRetours.addEventListener("click", ouvrirRetours);
  const texteRetour = el("div");
  texteRetour.append(el("strong", "", "Un problème, une idée ?"), el("span", "aide", " Dites-le en deux clics, sur GitHub ou par mail."));
  retour.append(icone("bulle", 18), texteRetour, versRetours);
  page.append(retour);
  const parti = el("button", "primaire", "C'est parti !");
  parti.addEventListener("click", () => choisir("aujourdhui"));
  const actions = el("div", "actions");
  actions.append(parti);
  page.append(actions);
  contenu.replaceChildren(page);
  window.scrollTo(0, 0);
  if (nouveautesAuto) {
    nouveautesAuto = false;
    lancerConfettis(couleursConfettis());
  }
}

/** Couleurs des domaines (sinon la palette des modèles), pour les confettis. */
function couleursConfettis(): string[] {
  const c = donnees.domaines.map((d) => d.couleur).filter(Boolean);
  return c.length >= 3 ? c : [...c, ...PALETTE.map((p) => p.couleur)];
}

/** Une seconde de confettis par-dessus la page ; rien si le système demande moins d'animations. */
function lancerConfettis(couleurs: string[]): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const toile = document.createElement("canvas");
  toile.className = "confettis";
  toile.setAttribute("aria-hidden", "true");
  const ratio = devicePixelRatio || 1;
  toile.width = innerWidth * ratio;
  toile.height = innerHeight * ratio;
  document.body.append(toile);
  const ctx = toile.getContext("2d");
  if (!ctx) return toile.remove();
  ctx.scale(ratio, ratio);
  const morceaux = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.3,
    y: innerHeight * 0.25,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 12 - 4,
    angle: Math.random() * Math.PI,
    vitesseAngle: (Math.random() - 0.5) * 0.3,
    l: 6 + Math.random() * 6,
    h: 3 + Math.random() * 4,
    couleur: couleurs[Math.floor(Math.random() * couleurs.length)],
  }));
  const debut = performance.now();
  const DUREE = 1800;
  const image = (t: number) => {
    const ecoule = t - debut;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, ecoule - DUREE * 0.6) / (DUREE * 0.4));
    for (const m of morceaux) {
      m.vy += 0.35;
      m.vx *= 0.99;
      m.x += m.vx;
      m.y += m.vy;
      m.angle += m.vitesseAngle;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.fillStyle = m.couleur;
      ctx.fillRect(-m.l / 2, -m.h / 2, m.l, m.h);
      ctx.restore();
    }
    if (ecoule < DUREE) requestAnimationFrame(image);
    else toile.remove();
  };
  requestAnimationFrame(image);
}

// ---------------------------------------------------------------------------
// « Détacher ce mail… » (fil d'une conversation)
// ---------------------------------------------------------------------------

const dlgDetacher = document.getElementById("dlg-detacher") as HTMLDialogElement;
let aDetacher: Detachement | null = null;

async function ouvrirDetacher(headerMessageId: string): Promise<void> {
  const d = await envoyer<Detachement | null>({ type: "preparerDetachement", headerMessageId });
  if (!d) return;
  aDetacher = d;
  const sujet = `« ${d.sujet || "(sans objet)"} »`;
  const reponses = d.mails.length - 1;
  document.getElementById("dt-mails")!.replaceChildren(
    ...d.mails.map((m, i) => el("li", "", `${i ? "↳ " : ""}${m.deMoi ? "Moi" : nomParticipant(m.auteur)}, ${dateHeure(m.date)}`)),
  );
  document.getElementById("dt-question")!.textContent = d.toutLeFil
    ? `Ce mail et ses réponses forment toute la conversation ${sujet} : retirez-la plutôt de son dossier (×).`
    : reponses
      ? `Retirer ce mail et ${reponses === 1 ? "la réponse qu'il a reçue" : `les ${reponses} réponses qu'il a reçues`} de la conversation ${sujet} ?`
      : `Retirer ce mail de la conversation ${sujet} ?`;
  for (const id of ["dt-a-classer", "dt-ailleurs", "dt-aide"]) document.getElementById(id)!.hidden = d.toutLeFil;
  dlgDetacher.showModal();
}

async function detacherChoisis(ailleurs: boolean): Promise<void> {
  const d = aDetacher;
  dlgDetacher.close();
  if (!d) return;
  const ids = d.mails.map((m) => m.headerMessageId);
  let bilan: BilanDetachement;
  try {
    bilan = await envoyer<BilanDetachement>({ type: "detacherMails", conversationId: d.conversationId, headerMessageIds: ids });
  } catch (e) {
    await alerte(e instanceof Error ? e.message : String(e), "Détacher ce mail");
    return;
  }
  await toutRedessiner();
  const quoi = `${d.mails.length === 1 ? "1 mail détaché" : `${d.mails.length} mails détachés`} de « ${d.sujet || "(sans objet)"} »`;
  const rendu = bilan.etatRendu ? ` État d'avant rendu : ${ETATS_RATTACHEMENT.find((e) => e.id === bilan.etatRendu)?.label}.` : "";
  toast({
    message: `${quoi}. ${d.mails.length === 1 ? "Il attend" : "Ils attendent"} dans À classer.${rendu}`,
    icone: "ciseaux",
    annulations: [bilan.annulation],
    apresAnnulation: toutRedessiner,
  });
  if (!ailleurs) return;
  const dernier = d.mails[d.mails.length - 1];
  ouvrirClasser(ids, `${quoi.charAt(0).toUpperCase()}${quoi.slice(1)}`, dernier.deMoi ? "en_attente" : "a_traiter", (b, dossierId) => {
    // Un seul toast pour les deux étapes ; « Annuler » défait le classement puis le détachement.
    toast({
      message: `${quoi} et classé${d.mails.length > 1 ? "s" : ""} dans ${nomDossier(dossierId)}.${rendu}`,
      icone: "ciseaux",
      annulations: [b.annulation, bilan.annulation],
      apresAnnulation: toutRedessiner,
    });
    void toutRedessiner();
  });
}

/**
 * Après un détachement, un import ou une annulation : dossiers relus (un import en crée, son
 * annulation en retire ; sinon une destination neuve s'affiche « dossier supprimé »), puis arbre,
 * compteurs et vue redessinés (même si un mail est déplié).
 */
async function toutRedessiner(): Promise<void> {
  const [d] = await Promise.all([envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }), chargerAClasser()]);
  donnees = d;
  afficherArbre();
  majInfoAClasser();
  await afficherContenu();
}

document.getElementById("dt-annuler")?.addEventListener("click", () => dlgDetacher.close());
document.getElementById("dt-a-classer")?.addEventListener("click", () => void detacherChoisis(false));
document.getElementById("dt-ailleurs")?.addEventListener("click", () => void detacherChoisis(true));
dlgDetacher.addEventListener("close", () => (aDetacher = null));

/** Contenu complet d'un mail (texte seul), lu sans quitter l'onglet. */
async function remplirContenu(headerMessageId: string, zone: HTMLElement): Promise<void> {
  zone.replaceChildren(el("p", "vide", "Chargement…"));
  let c: ContenuMail | null;
  try {
    c = await envoyer<ContenuMail | null>({ type: "contenuDuMail", headerMessageId });
  } catch (e) {
    zone.replaceChildren(messageErreur("Impossible de lire ce mail.", e));
    console.error(e);
    return;
  }
  if (!c) {
    zone.replaceChildren(el("p", "conv-erreur", "Ce mail n'est plus dans Thunderbird."));
    return;
  }
  const entete = el("dl", "fil-entete");
  const champ = (nom: string, valeur: string) => {
    if (!valeur) return;
    entete.append(el("dt", "", nom), el("dd", "", valeur));
  };
  champ("De", c.de);
  champ("À", c.a.join(", "));
  champ("Cc", c.cc.join(", "));
  champ("Date", dateHeure(c.date));
  const elements: HTMLElement[] = [entete];
  elements.push(el("div", "fil-texte", c.texte || "(Aucun texte lisible dans ce mail.)"));
  if (c.cite) {
    const details = el("details", "fil-cite");
    details.append(el("summary", "", "Afficher le message cité"), el("div", "fil-texte", c.cite));
    elements.push(details);
  }
  if (c.piecesJointes.length) {
    const ul = el("ul", "fil-pj");
    for (const pj of c.piecesJointes) {
      const li = el("li", "", ` ${pj.nom} (${taille(pj.taille)})`);
      li.prepend(icone("trombone", 13));
      ul.append(li);
    }
    elements.push(ul);
  }
  if (c.images) {
    elements.push(
      el(
        "p",
        "vide fil-note",
        c.images === 1
          ? "1 image dans ce mail : bouton « Ouvrir dans Thunderbird » pour la voir."
          : `${c.images} images dans ce mail : bouton « Ouvrir dans Thunderbird » pour les voir.`,
      ),
    );
  }
  zone.replaceChildren(...elements);
}

async function afficherFil(l: LigneConversation, fil: HTMLElement): Promise<void> {
  fil.replaceChildren(el("p", "vide", "Recherche des mails…"));
  let res: FilConversation;
  try {
    res = await envoyer<FilConversation>({ type: "filDeConversation", conversationId: l.conversation.id });
  } catch (e) {
    fil.replaceChildren(messageErreur("Impossible de lire le fil.", e));
    console.error(e);
    return;
  }
  if (!res.mails.length) {
    fil.replaceChildren(el("p", "vide", "Aucun mail de cette conversation n'a été trouvé dans Thunderbird."));
    return;
  }
  const base = sujetDeBase(l.conversation.sujet);
  const parMail = new Map(res.mails.map((m) => [m.headerMessageId, m]));
  const enfants = new Map<string, MailDuFil[]>();
  const racines: MailDuFil[] = [];
  for (const m of res.mails) {
    // res.mails est trié par date : les listes d'enfants le sont aussi.
    if (m.parent && parMail.has(m.parent)) {
      const liste = enfants.get(m.parent) ?? [];
      liste.push(m);
      enfants.set(m.parent, liste);
    } else racines.push(m);
  }

  // Arbre compact : une réponse unique reste au même niveau ; on ne décale qu'aux branches.
  const PROFONDEUR_MAX = 4;
  const vus = new Set<string>();
  let precedent: string | undefined;

  const ligneMail = (m: MailDuFil): HTMLLIElement => {
    const li = el("li");
    const b = el("button", m.deMoi ? "fil-mail moi" : "fil-mail");
    b.append(
      el("span", "fil-date", dateHeure(m.date)),
      el("span", "fil-auteur", m.deMoi ? "Moi" : nomParticipant(m.auteur)),
      ...pastillesComptes(m.compte ? [m.compte] : []),
    );
    if (sujetDeBase(m.sujet) !== base) b.append(el("span", "fil-sujet", m.sujet));
    const p = m.parent ? parMail.get(m.parent) : undefined;
    if (p && p.headerMessageId !== precedent) {
      const qui = p.deMoi ? "moi" : nomParticipant(p.auteur);
      b.append(el("span", "fil-repond", `↳ répond à ${qui}, ${dateHeure(p.date)}`));
    }
    if (m.apercu) b.append(el("span", "fil-apercu", m.apercu));
    b.title = "Lire ce mail ici";
    b.setAttribute("aria-expanded", "false");

    const ouvrir = avecIcone(el("button", "fil-ouvrir"), "externe", 14);
    ouvrir.title = "Ouvrir dans Thunderbird";
    ouvrir.setAttribute("aria-label", "Ouvrir dans Thunderbird");
    ouvrir.addEventListener("click", async () => {
      const ok = await envoyer<boolean>({ type: "ouvrirMail", headerMessageId: m.headerMessageId });
      if (!ok) b.append(el("span", "conv-erreur", " introuvable"));
    });

    const contenu = el("div", "fil-contenu");
    contenu.hidden = true;
    let charge = false;
    b.addEventListener("click", async () => {
      const deplier = contenu.hidden;
      contenu.hidden = !deplier;
      li.classList.toggle("deplie", deplier);
      b.setAttribute("aria-expanded", String(deplier));
      if (deplier && !charge) {
        charge = true;
        await remplirContenu(m.headerMessageId, contenu);
      }
    });

    const ligne = el("div", "fil-ligne");
    ligne.append(b, ouvrir);
    // Pas sur le premier mail : c'est lui qui ouvre la conversation.
    if (m !== res.mails[0]) {
      const detacher = avecIcone(el("button", "fil-ouvrir fil-detacher"), "ciseaux", 14);
      detacher.title = "Détacher ce mail : il parle d'autre chose";
      detacher.setAttribute("aria-label", "Détacher ce mail de la conversation");
      detacher.addEventListener("click", () => void ouvrirDetacher(m.headerMessageId));
      ligne.append(detacher);
    }
    li.append(ligne, contenu);
    precedent = m.headerMessageId;
    return li;
  };

  /** Ajoute à `ol` le mail `m`, puis sa suite tant qu'elle ne se ramifie pas. */
  const chaine = (m: MailDuFil | undefined, ol: HTMLElement, profondeur: number): void => {
    while (m && !vus.has(m.headerMessageId)) {
      vus.add(m.headerMessageId);
      ol.append(ligneMail(m));
      const suite = (enfants.get(m.headerMessageId) ?? []).filter((e) => !vus.has(e.headerMessageId));
      if (suite.length > 1 && profondeur < PROFONDEUR_MAX) {
        for (const e of suite) {
          const branche = el("li", "fil-branche");
          const sous = el("ol", "fil-mails");
          branche.append(sous);
          ol.append(branche);
          chaine(e, sous, profondeur + 1);
        }
        return;
      }
      if (suite.length > 1) {
        // Au-delà de la profondeur maximale, les branches restent au même niveau, l'une après l'autre.
        for (const e of suite) chaine(e, ol, profondeur);
        return;
      }
      m = suite[0];
    }
  };

  const ol = el("ol", "fil-mails");
  for (const r of racines) chaine(r, ol, 0);
  // Cas improbable (boucle de parents) : les mails restants s'affichent à la suite.
  for (const m of res.mails) chaine(m, ol, 0);
  // Les Message-ID cités mais introuvables ne sont pas signalés : ce sont surtout des brouillons
  // enregistrés par le webmail académique (voir CLAUDE.md, Pièges). Compte laissé dans la console.
  if (res.introuvables) console.debug(`Argos : ${res.introuvables} Message-ID cités introuvables dans ce fil.`);
  fil.replaceChildren(ol);
}

/** « « Objet » » pour les toasts. */
function sujetCite(l: LigneConversation): string {
  return `Conversation « ${l.conversation.sujet || "(sans objet)"} »`;
}

async function changerEtat(l: LigneConversation, etat: EtatRattachement, bouton: HTMLElement): Promise<void> {
  if (etat === l.etat) return;
  const res = await envoyer<ActionAnnulable>({ type: "changerEtat", rattachementId: l.id, etat });
  const libelle = ETATS_RATTACHEMENT.find((e) => e.id === etat)?.label ?? etat;
  toast({ message: `${sujetCite(l)} : ${libelle}.`, icone: etat === "fait" ? "coche" : "drapeau", annulations: [res?.annulation], apresAnnulation: toutRedessiner });
  // Croquis : la coche se trace avant que la ligne ne soit redessinée (ou ne quitte la vue).
  if (etat === "fait") await tracerCoche(bouton);
  await afficherContenu();
}

async function detacher(l: LigneConversation, nomCible: string): Promise<void> {
  const ok = await confirmer(`Retirer « ${l.conversation.sujet} » de « ${nomCible} » ?\n\nLes mails ne sont pas modifiés.`, {
    titre: "Retirer la conversation",
    ok: "Retirer",
  });
  if (!ok) return;
  const res = await envoyer<ActionAnnulable | null>({ type: "detacher", rattachementId: l.id });
  toast({ message: `${sujetCite(l)} retirée de ${nomCible}.`, icone: "x", annulations: [res?.annulation], apresAnnulation: toutRedessiner });
  await afficherContenu();
}

async function ouvrir(l: LigneConversation, li: HTMLElement): Promise<void> {
  const ok = await envoyer<boolean>({ type: "ouvrirConversation", conversationId: l.conversation.id });
  if (!ok && !li.querySelector(".conv-erreur")) {
    li.append(el("p", "conv-erreur", "Aucun mail de cette conversation n'a été trouvé (supprimé ou compte retiré ?)."));
  }
}

/** Titre de la fiche, avec un bouton ✎ qui le transforme en champ de saisie (Entrée : valider, Échap : annuler). */
function titreRenommable(d: Dossier): HTMLElement {
  const bloc = el("div", "titre-dossier");
  const h1 = el("h1", "", d.nom);
  const crayon = avecIcone(el("button", "renommer"), "crayon", 16);
  crayon.title = "Renommer le dossier";
  crayon.setAttribute("aria-label", "Renommer le dossier");
  bloc.append(h1, crayon);

  crayon.addEventListener("click", () => {
    const saisie = el("input", "saisie-titre");
    saisie.value = d.nom;
    saisie.setAttribute("aria-label", "Nom du dossier");
    bloc.replaceChildren(saisie);
    saisie.focus();
    saisie.select();
    let fini = false;
    const terminer = async (valider: boolean) => {
      if (fini) return;
      fini = true;
      const nom = saisie.value.trim();
      if (valider && nom && nom !== d.nom) {
        const doublon = donnees.dossiers.some(
          (x) => x.id !== d.id && x.domaineId === d.domaineId && x.nom.toLowerCase() === nom.toLowerCase(),
        );
        if (doublon && !(await confirmer(`Un autre dossier de ce domaine s'appelle déjà « ${nom} ». Renommer quand même ?`, { titre: "Nom déjà utilisé", ok: "Renommer" }))) {
          fini = false;
          saisie.focus();
          return;
        }
        d.nom = nom;
        h1.textContent = nom;
        await enregistrer(d.id, { nom });
        afficherArbre();
      }
      bloc.replaceChildren(h1, crayon);
      crayon.focus();
    };
    saisie.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") void terminer(true);
      else if (ev.key === "Escape") {
        ev.stopPropagation();
        void terminer(false);
      }
    });
    saisie.addEventListener("blur", () => void terminer(true));
  });
  return bloc;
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

/** Envoie tout de suite la saisie en cours d'une clé, s'il y en a une. */
async function enregistrerEnAttenteDe(cle: string): Promise<void> {
  const m = enAttente.get(cle);
  if (!m) return;
  clearTimeout(m.minuteur);
  await m.envoyer();
}

/** Saisie d'un champ propre : ce qui s'affiche, la valeur à enregistrer, quand l'enregistrer. */
interface SaisieChamp {
  element: HTMLElement;
  /** Valeur à enregistrer (chaîne, voir ChampPropre.type). */
  lire(): string;
  /** Appelle `f` à chaque modification à enregistrer. */
  surChangement(f: () => void): void;
  /** Le libellé peut-il entourer la saisie (un seul contrôle) ? */
  simple: boolean;
}

/** Contrôle de saisie adapté au type du champ propre. */
function champSaisie(c: ChampPropre, valeur: string): SaisieChamp {
  if (c.type === "choix") {
    const s = el("select");
    s.append(new Option("—", ""), ...(c.options ?? []).map((o) => new Option(o, o)));
    // Une valeur qui n'est plus dans la liste reste visible.
    if (valeur && !(c.options ?? []).includes(valeur)) s.append(new Option(valeur, valeur));
    s.value = valeur;
    return { element: s, lire: () => s.value, surChangement: (f) => s.addEventListener("change", f), simple: true };
  }
  if (c.type === "choix_multiple") {
    const coches = new Set(valeur.split("\n").filter(Boolean));
    // Une option cochée puis retirée de la liste reste visible.
    const options = [...(c.options ?? []), ...[...coches].filter((v) => !(c.options ?? []).includes(v))];
    const groupe = el("span", "cases");
    groupe.setAttribute("role", "group");
    groupe.setAttribute("aria-label", c.label);
    const boites = options.map((o) => {
      const l = el("label", "case");
      const b = el("input");
      b.type = "checkbox";
      b.value = o;
      b.checked = coches.has(o);
      l.append(b, document.createTextNode(o));
      groupe.append(l);
      return b;
    });
    return {
      element: groupe,
      lire: () => boites.filter((b) => b.checked).map((b) => b.value).join("\n"),
      surChangement: (f) => groupe.addEventListener("change", f),
      simple: false,
    };
  }
  if (c.type === "ouinon") {
    const l = el("label", "case");
    const b = el("input");
    b.type = "checkbox";
    b.checked = valeur === "oui";
    b.setAttribute("aria-label", c.label);
    l.append(b, document.createTextNode("Oui"));
    return { element: l, lire: () => (b.checked ? "oui" : ""), surChangement: (f) => b.addEventListener("change", f), simple: false };
  }
  if (c.type === "personnes") return saisieParticipants(c, valeur);
  if (c.type === "texte_long") {
    const e = editeurMarkdown(valeur, { libelle: c.label, lignes: 3 });
    // Plusieurs contrôles (barre d'outils, saisie) : pas de <label> autour.
    return { ...e, simple: false };
  }
  const i = el("input");
  i.autocomplete = "off";
  i.type = c.type === "date" ? "date" : "text";
  i.value = valeur;
  let lire = () => i.value;
  if (c.type === "etablissement") {
    // On affiche son libellé, on enregistre son UAI.
    i.value = libelleUai(valeur);
    i.placeholder = "Nom, commune ou UAI…";
    lire = () => {
      const t = i.value.trim();
      return uaiParLibelle.get(t) ?? (etabParUai.has(t.toUpperCase()) ? t.toUpperCase() : t);
    };
  } else if (c.type === "personne") {
    // On affiche « Nom <adresse> », on enregistre l'adresse.
    i.value = libellePersonne(valeur);
    i.placeholder = "Nom ou adresse e-mail…";
    lire = () => adresseDePersonne(i.value);
  } else if (c.type === "lien") {
    i.type = "url";
    i.placeholder = "https://…";
    lire = () => normaliserLien(i.value);
  }
  // Texte et lien : à chaque frappe ; date, établissement, personne : une fois la saisie choisie.
  const evenement = c.type === "texte" || c.type === "lien" ? "input" : "change";
  const element =
    c.type === "etablissement"
      ? avecSuggestions(i, () => libellesEtablissements)
      : c.type === "personne"
        ? avecSuggestions(i, () => libellesPersonnes)
        : i;
  return { element, lire, surChangement: (f) => i.addEventListener(evenement, f), simple: true };
}


/** Largeur d'un champ dans la fiche, selon ce qu'il peut contenir (CSS .champs.souples). */
const TAILLE_CHAMP: Record<ChampPropre["type"], string> = {
  date: "taille-courte",
  ouinon: "taille-courte",
  choix: "taille-courte",
  texte: "taille-moyenne",
  personne: "taille-moyenne",
  lien: "taille-moyenne",
  etablissement: "taille-longue",
  texte_long: "taille-ligne",
  choix_multiple: "taille-ligne",
  personnes: "taille-ligne",
};

/** Largeur d'une saisie (en caractères) pour la plus longue des valeurs proposées, bornée. */
function largeurPour(valeurs: string[], min: number, max: number): string {
  const plusLongue = Math.max(0, ...valeurs.map((v) => v.length));
  return `${Math.min(max, Math.max(min, plusLongue + 4))}ch`;
}

/** Saisie d'une personne (« Nom <adresse> », adresse tapée…) → adresse ; un autre texte est gardé tel quel. */
function adresseDePersonne(saisie: string): string {
  const t = saisie.trim();
  const connue = emailParLibelle.get(t);
  if (connue) return connue;
  const m = t.match(/<([^<>\s]+@[^<>\s]+)>$/);
  if (m) return m[1].toLowerCase();
  // Une adresse tapée est gardée (en minuscules) ; un autre texte reste « à revoir ».
  return /^[^\s@]+@[^\s@]+$/.test(t) ? t.toLowerCase() : t;
}

/** Valeur d'un champ « Liste de personnes » → lignes (une valeur abîmée donne une liste vide). */
function lireParticipants(valeur: string): Participant[] {
  try {
    const v: unknown = JSON.parse(valeur || "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter((x): x is Participant => !!x && typeof x === "object")
      .map((x) => ({ email: String(x.email ?? ""), role: String(x.role ?? "") }));
  } catch {
    return [];
  }
}

/**
 * Champ « Liste de personnes » : une ligne par participant (personne de l'annuaire + rôle libre,
 * avec les rôles du champ en suggestion). Enregistré en JSON.
 */
function saisieParticipants(c: ChampPropre, valeur: string): SaisieChamp {
  const bloc = el("div", "participants");
  bloc.setAttribute("role", "group");
  bloc.setAttribute("aria-label", c.label);
  const lignes = el("ul", "participants-lignes");
  const ecouteurs: (() => void)[] = [];
  const signaler = () => ecouteurs.forEach((f) => f());

  const lire = (): string => {
    const liste = [...lignes.children].map((li) => {
      const [personne, role] = [...li.querySelectorAll("input")];
      return { email: adresseDePersonne(personne.value), role: role.value.trim() };
    });
    const remplies = liste.filter((p) => p.email || p.role);
    return remplies.length ? JSON.stringify(remplies) : "";
  };

  const ajouterLigne = (p: Participant): HTMLInputElement => {
    const li = el("li");
    const personne = el("input");
    personne.placeholder = "Nom ou adresse e-mail…";
    personne.setAttribute("aria-label", "Personne");
    personne.value = p.email ? libellePersonne(p.email) : "";
    const role = el("input");
    role.placeholder = "Rôle";
    role.setAttribute("aria-label", "Rôle");
    role.value = p.role;
    // Lien vers la fiche de la personne, si elle est dans l'annuaire.
    const fiche = el("span", "participants-fiche");
    const majFiche = () => {
      const email = adresseDePersonne(personne.value);
      const connu = contacts.find((x) => x.email === email);
      fiche.replaceChildren();
      if (connu) {
        const b = avecIcone(el("button", "retirer"), "externe", 14);
        b.type = "button";
        b.title = "Voir la fiche de la personne";
        b.setAttribute("aria-label", `Voir la fiche de ${nomComplet(connu)}`);
        b.addEventListener("click", () => choisir(CONTACT + connu.email));
        fiche.append(b);
      }
    };
    const retirer = avecIcone(el("button", "retirer"), "x", 14);
    retirer.type = "button";
    retirer.setAttribute("aria-label", "Retirer ce participant");
    retirer.addEventListener("click", () => {
      li.remove();
      signaler();
    });
    personne.addEventListener("change", () => {
      majFiche();
      signaler();
    });
    role.addEventListener("change", signaler);
    majFiche();
    const blocRole = avecSuggestions(role, () => c.options ?? []);
    // Rôle : à la largeur de la plus longue suggestion ; la personne prend le reste.
    blocRole.classList.add("largeur-fixe");
    blocRole.style.width = largeurPour(c.options?.length ? c.options : ["Rôle (libre)"], 10, 22);
    li.append(avecSuggestions(personne, () => libellesPersonnes), blocRole, fiche, retirer);
    lignes.append(li);
    return personne;
  };

  for (const p of lireParticipants(valeur)) ajouterLigne(p);
  const ajouter = el("button", "secondaire petit", "+ Ajouter");
  ajouter.type = "button";
  ajouter.addEventListener("click", () => ajouterLigne({ email: "", role: "" }).focus());
  bloc.append(lignes, ajouter);
  return { element: bloc, lire, surChangement: (f) => ecouteurs.push(f), simple: false };
}

/** « www.exemple.fr/page » → « https://www.exemple.fr/page » ; le reste tel quel (espaces retirés). */
function normaliserLien(v: string): string {
  const t = v.trim();
  if (!t || /^[a-z][a-z0-9+.-]*:/i.test(t)) return t;
  return /^[\w-]+(\.[\w-]+)+(\/|$)/.test(t) ? `https://${t}` : t;
}

/** Adresse web ouvrable dans le navigateur (http ou https seulement). */
function lienOuvrable(v: string): string | undefined {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Indication sous une saisie : lien vers la fiche (établissement, personne), bouton « Ouvrir »
 * (lien), ou valeur à revoir. Rien pour les autres types.
 */
function noteDeSaisie(c: ChampPropre, saisie: SaisieChamp): HTMLElement | null {
  if (c.type !== "etablissement" && c.type !== "personne" && c.type !== "lien") return null;
  const note = el("span", "aide");
  const bouton = (texte: string, action: () => void) => {
    const b = el("button", "lien", texte);
    b.type = "button";
    b.addEventListener("click", (ev) => {
      ev.preventDefault();
      action();
    });
    note.replaceChildren(b);
  };
  const maj = () => {
    const v = saisie.lire();
    note.replaceChildren();
    if (!v) return;
    if (c.type === "etablissement") {
      const e = etabParUai.get(v);
      if (e) bouton("Voir la fiche de l'établissement", () => choisir(ETAB + e.uai));
      else note.textContent = "Non reconnu : choisissez dans la liste";
    } else if (c.type === "personne") {
      const p = contacts.find((x) => x.email === v);
      if (p) bouton("Voir la fiche de la personne", () => choisir(CONTACT + p.email));
      else note.textContent = v.includes("@") ? "Adresse hors annuaire" : "Non reconnu : choisissez dans la liste ou tapez une adresse";
    } else {
      const url = lienOuvrable(v);
      if (url) bouton("Ouvrir dans le navigateur", () => void envoyer({ type: "ouvrirDansNavigateur", url }).catch(erreur));
      else note.textContent = "Adresse web invalide (https://…)";
    }
  };
  saisie.surChangement(maj);
  maj();
  return note;
}

/** « Prénom Nom <adresse> » pour une adresse de l'annuaire, sinon la valeur telle quelle. */
function libellePersonne(email: string): string {
  const c = contacts.find((x) => x.email === email);
  return c ? `${nomComplet(c)} <${c.email}>` : email;
}

/** « Collège Pasteur — Orléans (0450049X) » pour un UAI connu, sinon la valeur telle quelle. */
function libelleUai(valeur: string): string {
  const e = etabParUai.get(valeur);
  return e ? libelleEtablissement(e) : valeur;
}

function libelleEtablissement(e: Etablissement): string {
  return `${e.nom} — ${e.commune} (${e.uai})`;
}

/** Adresse d'un établissement de l'académie (ce.UAI@ac-orleans-tours.fr) → UAI. */
function uaiDeAdresse(email: string): string | undefined {
  const m = email.match(/^ce\.(\d{7}[a-z])@ac-orleans-tours\.fr$/i);
  return m ? m[1].toUpperCase() : undefined;
}

/** Suggestions des champs « Personne » et des participants : les fiches de l'annuaire. */
let libellesPersonnes: string[] = [];
/** Suggestions des champs « Établissement » et des lieux des rôles (sans les sections). */
let libellesEtablissements: string[] = [];

function majListePersonnes(): void {
  emailParLibelle = new Map(contacts.map((c) => [libellePersonne(c.email), c.email]));
  libellesPersonnes = [...emailParLibelle.keys()].sort((a, b) => a.localeCompare(b, "fr"));
}

function majListeEtablissements(): void {
  libellesEtablissements = etablissements
    .filter((e) => !e.section)
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
    .map(libelleEtablissement);
}

// ---------------------------------------------------------------------------
// Arbre et contenu
// ---------------------------------------------------------------------------

/** Domaines dépliés dans l'arbre (repliés par défaut). */
const CLE_DEPLIES = "argos.domainesDeplies";
/** Dossiers montrés sous un domaine déplié, au plus (ensuite : « Tous les N dossiers → »). */
const MAX_DEPLIES = 15;
function domainesDeplies(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_DEPLIES) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

/** Un domaine a les déplacements, ou un dossier en a déjà : l'entrée « Déplacements » de l'arbre. */
function avecDeplacements(): boolean {
  return donnees.domaines.some((d) => d.deplacements) || donnees.dossiers.some((d) => d.deplacements?.length);
}

/** Titre de section de l'arbre (« Répertoires »). */
function titreArbre(texte: string): HTMLElement {
  return el("div", "titre-arbre", texte);
}

/** Au-delà de ce nombre de dossiers, un domaine tient sur une ligne dans « Classer… ». */
const SEUIL_REPLI = 10;

/** Derniers dossiers ouverts dans l'onglet (localStorage, le plus récent d'abord), montrés dans l'arbre. */
const CLE_DOSSIERS_RECENTS = "argos.dossiersRecents";
const NB_RECENTS = 5;

function dossiersRecentsIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_DOSSIERS_RECENTS) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Note l'ouverture d'un dossier (pas un Général : il s'affiche comme la page de son domaine). */
function noterDossierOuvert(id: string): void {
  const d = donnees.dossiers.find((x) => x.id === id);
  if (!d || donnees.domaines.some((x) => x.dossierGeneralId === id)) return;
  const liste = [id, ...dossiersRecentsIds().filter((x) => x !== id)].slice(0, 20); // marge : supprimés, archivés
  localStorage.setItem(CLE_DOSSIERS_RECENTS, JSON.stringify(liste));
}

/** Les récents encore là, hors archivés. */
function dossiersRecents(): Dossier[] {
  return dossiersRecentsIds()
    .map((id) => donnees.dossiers.find((d) => d.id === id))
    .filter((d): d is Dossier => !!d && d.etat !== ARCHIVE)
    .slice(0, NB_RECENTS);
}

/** Nœud d'un dossier dans l'arbre (`recent` : dans « Récents », au niveau des domaines). */
function noeudDossier(d: Dossier, avecDomaine = false, recent = false, sousDomaine = false): HTMLElement {
  // La classe « actif » désigne le nœud sélectionné : pas l'état « actif » du dossier.
  const cls = ["noeud", "dossier", recent ? "recent dans-bloc" : "", sousDomaine ? "sous-domaine" : "", d.etat === "actif" ? "" : d.etat, selection === d.id ? "actif" : ""].filter(Boolean).join(" ");
  const b = el("button", cls);
  const nom = el("span", "nom-noeud", d.nom);
  const dom = donnees.domaines.find((x) => x.id === d.domaineId);
  b.title = dom ? `${d.nom} · ${dom.nom}` : d.nom;
  if (selection === d.id) marquerCroquis(nom, "souligne", d.id);
  if (avecDomaine && dom) b.append(marqueDomaine(dom));
  if (sousDomaine && dom) {
    // Sous la ligne de son domaine : filet à sa couleur et petite icône de dossier (≠ ligne du domaine).
    b.style.setProperty("--couleur-domaine", dom.couleur);
    const ic = icone("dossier", 13);
    ic.classList.add("icone-dossier");
    b.append(ic);
  }
  b.append(nom);
  if (d.etat !== "actif") b.append(el("span", "noeud-etat", { clos: "clos", veille: "en veille", archive: "archivé" }[d.etat]));
  b.addEventListener("click", () => choisir(d.id));
  return b;
}


function afficherArbre(): void {
  if (selection === OPTIONS) return; // Options : vue pleine largeur, l'arbre est masqué (gardé tel quel)
  const t = q.value.trim().toLowerCase();
  const items: HTMLElement[] = [];

  // Trois blocs : le travail (sans titre), Répertoires (annuaire, établissements), Dossiers (filtre par état).
  const auj = avecIcone(el("button", selection === "aujourdhui" ? "noeud vue actif" : "noeud vue", "Aujourd'hui"), "soleil");
  auj.addEventListener("click", () => choisir("aujourdhui"));
  items.push(auj);
  const acl = avecIcone(el("button", selection === A_CLASSER ? "noeud vue actif" : "noeud vue", "À classer"), "boite");
  acl.title = "Mails récents qui ne sont dans aucun dossier";
  const n = nombreAClasser();
  if (n) acl.append(el("span", "compteur", String(n)));
  acl.addEventListener("click", () => choisir(A_CLASSER));
  items.push(acl);
  // Agenda : avec des agendas Google, ou des tâches à échéance à placer dans le calendrier.
  if (agendas.length || donnees.dossiers.some((d) => d.taches?.some((t) => t.echeance && !t.faiteLe))) {
    const ag = avecIcone(el("button", selection === AGENDA ? "noeud vue actif" : "noeud vue", "Agenda"), "calendrier");
    ag.title = agendas.length ? "Vos agendas Google (lecture seule) et vos tâches" : "Vos tâches à échéance";
    ag.addEventListener("click", () => choisir(AGENDA));
    items.push(ag);
  }
  if (avecDeplacements()) {
    const dep = avecIcone(el("button", selection === DEPLACEMENTS ? "noeud vue actif" : "noeud vue", "Déplacements"), "voiture");
    dep.title = "Tous les déplacements : km, ordres de mission, frais à saisir";
    dep.addEventListener("click", () => choisir(DEPLACEMENTS));
    items.push(dep);
  }
  // Messageries web : un clic ouvre (ou retrouve) leur onglet ; on reste sur la vue en cours.
  for (const m of messageries) {
    const b = el("button", "noeud vue", m.nom);
    b.prepend(iconeMessagerie(m.icone, 16));
    b.title = `Ouvrir ${m.nom} dans un onglet de Thunderbird`;
    b.addEventListener("click", () => void envoyer({ type: "ouvrirMessagerie", id: m.id }).catch(erreur));
    items.push(b);
  }

  const dansAnnuaire = selection === ANNUAIRE || selection.startsWith(CONTACT);
  const dansEtabs = selection === ETABLISSEMENTS || selection.startsWith(ETAB);
  const etabsNoeud = avecIcone(el("button", dansEtabs ? "noeud vue dans-bloc actif" : "noeud vue dans-bloc", "Établissements"), "batiment");
  etabsNoeud.addEventListener("click", () => choisir(ETABLISSEMENTS));
  const ann = avecIcone(el("button", dansAnnuaire ? "noeud vue dans-bloc actif" : "noeud vue dans-bloc", "Annuaire"), "personnes");
  ann.addEventListener("click", () => choisir(ANNUAIRE));
  items.push(titreArbre("Répertoires"), ann);
  // Pendant une recherche : les personnes qui correspondent (8 au plus).
  if (t) {
    const trouves = contacts.filter((c) => texteContact(c).includes(t)).slice(0, 8);
    for (const c of trouves) {
      const b = el("button", selection === CONTACT + c.email ? "noeud dossier actif" : "noeud dossier", nomComplet(c));
      b.title = c.email;
      b.addEventListener("click", () => choisir(CONTACT + c.email));
      items.push(b);
    }
  }

  items.push(etabsNoeud);
  // Pendant une recherche : les établissements qui correspondent (8 au plus, sections exclues).
  if (t) {
    const trouves = etablissements.filter((e) => !e.section && texteEtablissement(e).includes(t)).slice(0, 8);
    for (const e of trouves) {
      const b = el("button", selection === ETAB + e.uai ? "noeud dossier actif" : "noeud dossier", `${e.nom} (${e.commune})`);
      b.title = e.uai;
      b.addEventListener("click", () => choisir(ETAB + e.uai));
      items.push(b);
    }
  }

  // Dossiers : la vue d'ensemble, les récents, puis une ligne par domaine (clic : sa page).
  const tous = avecIcone(el("button", selection === DOSSIERS ? "noeud vue dans-bloc actif" : "noeud vue dans-bloc", "Tous les dossiers"), "tuiles");
  tous.title = "Tous les dossiers, de tous les domaines (tuiles ou tableau)";
  tous.addEventListener("click", () => choisir(DOSSIERS));
  items.push(titreArbre("Dossiers"), tous);
  const affiches = new Set<string>();
  if (!t) {
    const recents = dossiersRecents();
    if (recents.length) {
      // Une ligne comme celle d'un domaine (chevron, icône, nom, nombre) ; repliable, ouverte par défaut.
      // Repliée, ses dossiers restent à leur place sous leur domaine.
      const replies = localStorage.getItem(CLE_RECENTS_REPLIES) === "1";
      const basculer = (replier: boolean) => {
        localStorage.setItem(CLE_RECENTS_REPLIES, replier ? "1" : "0");
        afficherArbre();
        (arbre.querySelector(".noeud.recents-arbre") as HTMLElement | null)?.focus();
      };
      const ligne = el("div", "ligne-domaine dans-bloc");
      const chevron = el("button", "plier-domaine");
      chevron.type = "button";
      chevron.tabIndex = -1;
      chevron.append(icone(replies ? "droite" : "bas", 14));
      chevron.setAttribute("aria-hidden", "true");
      chevron.addEventListener("click", () => basculer(!replies));
      const titre = el("button", "noeud domaine recents-arbre");
      titre.type = "button";
      titre.setAttribute("aria-expanded", String(!replies));
      titre.title = replies ? "Afficher les dossiers ouverts récemment" : "Replier les dossiers récents";
      const n = el("span", "nombre-dossiers", `· ${recents.length}`);
      titre.append(icone("horloge", 16), el("span", "nom-noeud", "Récents"), n);
      titre.addEventListener("click", () => basculer(!replies));
      titre.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowRight" && replies) basculer(false);
        else if (ev.key === "ArrowLeft" && !replies) basculer(true);
        else return;
        ev.preventDefault();
      });
      ligne.append(chevron, titre);
      items.push(ligne);
      if (!replies)
        for (const d of recents) {
          items.push(noeudDossier(d, true, true, true));
          affiches.add(d.id);
        }
    }
  }
  const deplies = domainesDeplies();
  for (const dom of donnees.domaines) {
    const cle = DOMAINE + dom.id;
    const siens = donnees.dossiers.filter((x) => x.domaineId === dom.id && x.id !== dom.dossierGeneralId);
    const visibles = siens.filter((x) => x.etat !== ARCHIVE);
    const deplie = visibles.length > 0 && deplies.has(dom.id);
    // Ligne du domaine : chevron (plier / déplier ses dossiers), puis marque, nom et nombre de dossiers ;
    // le nom ouvre sa page (où l'on crée un dossier).
    const ligne = el("div", "ligne-domaine dans-bloc");
    ligne.style.setProperty("--couleur-domaine", dom.couleur);
    const basculer = (ouvrir: boolean) => {
      const s = domainesDeplies();
      if (ouvrir) s.add(dom.id);
      else s.delete(dom.id);
      localStorage.setItem(CLE_DEPLIES, JSON.stringify([...s]));
      afficherArbre();
      (arbre.querySelector(`[data-domaine="${dom.id}"]`) as HTMLElement | null)?.focus();
    };
    if (visibles.length) {
      const chevron = el("button", "plier-domaine");
      chevron.type = "button";
      chevron.dataset.domaine = dom.id;
      chevron.append(icone(deplie ? "bas" : "droite", 14));
      chevron.setAttribute("aria-expanded", String(deplie));
      chevron.setAttribute("aria-label", `${deplie ? "Replier" : "Déplier"} les dossiers de ${dom.nom}`);
      chevron.title = deplie ? "Replier" : "Voir ses dossiers";
      chevron.addEventListener("click", () => basculer(!deplie));
      ligne.append(chevron);
    } else ligne.append(el("span", "plier-domaine vide"));
    const titre = el("button", selection === cle ? "noeud domaine actif" : "noeud domaine");
    titre.title = `Page du domaine ${dom.nom} : description, à attribuer, dossiers`;
    const nb = visibles.length;
    const n = el("span", "nombre-dossiers", `· ${nb}`);
    n.title = `${nb} dossier${nb > 1 ? "s" : ""}`;
    titre.append(marqueDomaine(dom), el("span", "nom-noeud", dom.nom), n);
    // Conversations pas encore dans un dossier : visibles même quand le domaine n'a aucun dossier.
    const nbAAttribuer = donnees.aAttribuer?.[dom.id] ?? 0;
    if (nbAAttribuer) {
      const a = el("span", "a-attribuer-arbre", String(nbAAttribuer));
      a.title = `${nbAAttribuer} conversation${nbAAttribuer > 1 ? "s" : ""} à attribuer à un dossier`;
      titre.append(a);
    }
    titre.addEventListener("click", () => choisir(cle));
    // Clavier : → déplie, ← replie (comme un arbre).
    titre.addEventListener("keydown", (ev) => {
      if (!visibles.length) return;
      if (ev.key === "ArrowRight" && !deplie) basculer(true);
      else if (ev.key === "ArrowLeft" && deplie) basculer(false);
      else return;
      ev.preventDefault();
    });
    ligne.append(titre);
    items.push(ligne);
    if (t) {
      // Recherche : ses dossiers qui correspondent (archivés : seulement l'ouvert).
      siens
        .filter((d) => d.nom.toLowerCase().includes(t) && (d.etat !== ARCHIVE || d.id === selection))
        .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
        .forEach((d) => items.push(noeudDossier(d, false, false, true)));
    } else if (deplie) {
      // Déplié : actifs et en veille par nom (15 au plus), puis un renvoi vers la page du domaine.
      const ouverts = visibles.filter((d) => d.etat !== "clos").sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
      const montres = ouverts.slice(0, MAX_DEPLIES);
      const courant = siens.find((d) => d.id === selection);
      if (courant && !montres.includes(courant)) montres.push(courant); // dossier ouvert : toujours là
      for (const d of montres) items.push(noeudDossier(d, false, false, true));
      const clos = visibles.length - ouverts.length;
      const reste = ouverts.length - Math.min(ouverts.length, MAX_DEPLIES);
      const renvoi = reste ? `Tous les ${visibles.length} dossiers →` : clos ? `+ ${clos} clos →` : "";
      if (renvoi) {
        const b = el("button", "noeud renvoi-domaine", renvoi);
        b.type = "button";
        b.style.setProperty("--couleur-domaine", dom.couleur);
        b.title = `Page du domaine ${dom.nom}`;
        b.addEventListener("click", () => choisir(cle));
        items.push(b);
      }
    } else {
      // Replié : le dossier ouvert s'il n'est pas déjà dans les récents (repère).
      siens.filter((d) => d.id === selection && !affiches.has(d.id)).forEach((d) => items.push(noeudDossier(d, false, false, true)));
    }
  }
  const ajout = el("button", "noeud ajout", "+ Nouveau domaine");
  ajout.addEventListener("click", () => ouvrirDomaine());
  items.push(ajout);

  // Toujours à portée : signaler un problème, proposer une idée (carte d'Options).
  const retours = el("button", "noeud retours-arbre", "Un problème, une idée ?");
  retours.type = "button";
  retours.addEventListener("click", ouvrirRetours);
  items.push(retours);
  arbre.replaceChildren(...items);
  poserCroquis(arbre);
}

/** Dessine la vue choisie, puis repose les annotations de l'apparence Croquis. */
async function afficherContenu(): Promise<void> {
  try {
    await dessinerContenu();
  } finally {
    poserCroquis(contenu);
    // Options : vue seule, pleine largeur (onglets en haut), sans l'arbre.
    document.body.classList.toggle("vue-seule", selection === OPTIONS);
    document.getElementById("statistiques")?.setAttribute("aria-pressed", String(selection === STATISTIQUES));
    document.getElementById("options")?.setAttribute("aria-pressed", String(selection === OPTIONS));
  }
}

async function dessinerContenu(): Promise<void> {
  const monTour = ++tour;
  carteActive?.detruire();
  carteActive = null;
  for (const c of cartesAnnexes.splice(0)) c.detruire();
  if (selection === ACCUEIL) {
    await afficherAccueil();
    return;
  }
  if (etapeAffichee) {
    // Accueil quitté sans terminer : l'apparence essayée n'est pas gardée.
    etapeAffichee = 0; // en revenant à l'accueil, on repartira du haut
    if (apparenceEssayee) {
      apparenceEssayee = null;
      void envoyer<Reglages>({ type: "lireReglages" }).then((r) => (document.documentElement.dataset.theme = r.apparence), erreur);
    }
  }
  if (selection === OPTIONS) {
    // Retour sur l'onglet : la vue reste telle quelle (saisies, défilement), seules les mises à jour sont relues.
    if (optionsAffichees() && !carteOptions) return void rafraichirMisesAJour().catch(console.error);
    afficherOptions(contenu, {
      retour: () => choisir(avantOptions),
      premiersPas: () => revoirPremiersPas(),
      nouveautes: () => choisir(NOUVEAUTES),
      agendasChanges: (liste) => (agendas = liste),
      messageriesChangees: (liste) => (messageries = liste),
      statistiques: () => choisir(STATISTIQUES),
      dossiersTb: () => choisir(DOSSIERS_TB),
      donneesChangees: async () => {
        [donnees, contacts, comptes] = await Promise.all([
          envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }),
          envoyer<Contact[]>({ type: "listerContacts" }),
          envoyer<CompteArgos[]>({ type: "listerComptes" }),
        ]);
        vueAClasser = null;
      },
      comptesChanges: (liste) => {
        comptes = liste;
        vueAClasser = null; // un compte suivi de plus ou de moins change « À classer »
      },
    }, carteOptions);
    carteOptions = undefined;
    return;
  }
  if (selection === ETABLISSEMENTS) {
    afficherEtablissements();
    return;
  }
  if (selection === DOSSIERS_TB) {
    await afficherDossiersTb(contenu, {
      donnees: () => donnees,
      relire: relireDomaines,
      apres: toutRedessiner,
      ouvrirOptions: () => choisir(OPTIONS),
      estAJour: () => monTour === tour,
    });
    return;
  }
  if (selection === STATISTIQUES) {
    await afficherStatistiques(contenu, { ouvrirDossier: (id) => choisir(id), estAJour: () => monTour === tour });
    return;
  }
  if (selection === AGENDA) {
    await afficherVueAgenda(contenu, {
      // Une tâche cochée ici : les dossiers sont relus (arbre, fiche).
      redessiner: () => void relireDomaines().then(afficherContenu).catch(erreur),
      options: () => choisir(OPTIONS),
      estAJour: () => monTour === tour,
    });
    return;
  }
  if (selection === NOUVEAUTES) {
    const infos = await envoyer<InfosMiseAJour>({ type: "infosMiseAJour" });
    const { rendreMarkdown } = await import("./rendu-markdown");
    if (monTour !== tour) return;
    afficherNouveautes(infos, rendreMarkdown);
    return;
  }
  if (selection.startsWith(ETAB)) {
    const fiche = await envoyer<FicheEtablissement>({ type: "ficheEtablissement", uai: selection.slice(ETAB.length) });
    if (monTour !== tour) return;
    afficherEtablissement(fiche);
    return;
  }
  if (selection === ANNUAIRE) {
    contenu.replaceChildren(el("h1", "", "Annuaire"), el("p", "vide", "Collecte des adresses…"));
    const lignes = await envoyer<LigneAnnuaire[]>({ type: "annuaire" });
    if (monTour !== tour) return;
    afficherAnnuaire(lignes);
    return;
  }
  if (selection.startsWith(CONTACT)) {
    const fiche = await envoyer<FicheContact>({ type: "ficheContact", email: selection.slice(CONTACT.length) });
    if (monTour !== tour) return;
    afficherContact(fiche);
    return;
  }
  if (selection === RECHERCHE) {
    await afficherRecherche();
    return;
  }
  if (selection === A_CLASSER) {
    if (!vueAClasser) contenu.replaceChildren(el("h1", "titre-manuscrit", "À classer"), el("p", "vide", "Lecture des mails récents…"));
    await chargerAClasser();
    if (monTour !== tour) return;
    afficherAClasser();
    return;
  }
  if (selection === "aujourdhui") {
    const vue = await envoyer<VueAujourdhui>({ type: "vueAujourdhui" });
    if (monTour !== tour) return;
    // Filtre par compte : une conversation dont les comptes sont inconnus reste affichée.
    const duCompte = (l: LigneConversation) =>
      !filtreCompte() || !l.conversation.comptes?.length || l.conversation.comptes.includes(filtreCompte());
    const aTraiter = vue.aTraiter.filter(duCompte);
    const relances = vue.relances.filter(duCompte);
    afficherAujourdhui(vue, aTraiter, relances);
    return;
  }
  if (selection === DEPLACEMENTS) {
    contenu.replaceChildren(el("h1", "titre-manuscrit", "Déplacements"), syntheseDeplacements({}));
    return;
  }
  if (selection === DOSSIERS) {
    const resume = await envoyer<ResumeDossier[]>({ type: "resumeDomaine" });
    if (monTour !== tour) return;
    afficherDossiers(resume);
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

/** Nombre de conversations à traiter d'un dossier (entouré dans l'apparence Croquis). */
function celluleATraiter(r: ResumeDossier): HTMLElement {
  const td = el("td", r.aTraiter ? "nombre fort" : "nombre");
  const nombre = el("span", "", String(r.aTraiter));
  if (r.aTraiter) marquerCroquis(nombre, "entoure", r.dossier.id);
  const ancre = el("span", "croquis-ancre");
  ancre.append(nombre);
  td.append(ancre);
  return td;
}

/**
 * Page d'un domaine : conversations à attribuer (son dossier Général, jamais affiché
 * comme un dossier), ses dossiers, puis sa description.
 */
function afficherDomaine(domaineId: string, resume: ResumeDossier[], aAttribuer: LigneConversation[]): void {
  const dom = donnees.domaines.find((x) => x.id === domaineId);
  if (!dom) return;
  const entete = el("div", "entete entete-domaine");
  entete.style.setProperty("--couleur-domaine", dom.couleur);
  const sur = el("div", "surtitre", "Domaine");
  sur.style.color = dom.couleur;
  const ic = iconeDomaine(dom.icone, 13);
  if (ic) sur.prepend(ic);
  const modifier = el("button", "secondaire petit", "Modifier le domaine");
  modifier.addEventListener("click", () => ouvrirDomaine(dom));
  const supprimer = el("button", "danger petit", "Supprimer le domaine…");
  supprimer.addEventListener("click", () => ouvrirSuppressionDomaine(dom, tousLesDossiers, aAttribuer.length));
  const statut = el("span", "statut");
  statut.id = "statut";
  statut.setAttribute("aria-live", "polite");
  const ligneTitre = el("div", "ligne-titre");
  // « + Nouveau dossier » dans l'en-tête : toujours à portée, quelle que soit la longueur de la page.
  const nouveau = el("button", "primaire petit", "+ Nouveau dossier");
  nouveau.addEventListener("click", () => ouvrirNouveau({ domaineId: dom.id, nom: "" }));
  ligneTitre.append(el("h1", "titre-manuscrit", dom.nom), nouveau, modifier, supprimer, statut);
  entete.append(sur, ligneTitre);

  // Description libre du domaine, enregistrée au fil de la saisie.
  const editeurDescription = editeurMarkdown(dom.description ?? "", {
    libelle: "Description du domaine",
    placeholder: "Description du domaine : objet, interlocuteurs, liens, calendrier…",
    lignes: 4,
  });
  const zoneDescription = editeurDescription.element;
  editeurDescription.surChangement(() => {
    const description = editeurDescription.lire();
    planifier(`domaine:${dom.id}:description`, async () => {
      const maj = await envoyer<Domaine>({ type: "decrireDomaine", domaineId: dom.id, description });
      donnees.domaines = donnees.domaines.map((x) => (x.id === maj.id ? maj : x));
    });
  });

  const ordreEtat = { actif: 0, veille: 1, clos: 2, archive: 3 } as const;
  const tousLesDossiers = resume; // archivés compris : le bilan d'une suppression les compte
  const archives = resume.filter((r) => r.dossier.etat === ARCHIVE).sort((a, b) => a.dossier.nom.localeCompare(b.dossier.nom, "fr"));
  resume = resume.filter((r) => r.dossier.etat !== ARCHIVE);
  const lignesTriees = [...resume].sort(
    (a, b) =>
      ordreEtat[a.dossier.etat] - ordreEtat[b.dossier.etat] ||
      b.aTraiter - a.aTraiter ||
      a.dossier.nom.localeCompare(b.dossier.nom, "fr"),
  );

  // Carte des dossiers du domaine qui ont un champ « Établissement » renseigné.
  const champsEtab = dom.champs.filter((c) => c.type === "etablissement" && !c.masque);
  const pointsDossiers: PointCarteLocal[] = [];
  for (const r of resume) {
    for (const c of champsEtab) {
      const e = etabParUai.get(r.dossier.valeurs[c.id] ?? "");
      if (e?.lat != null && e.lon != null) {
        pointsDossiers.push({ id: r.dossier.id, nom: r.dossier.nom, detail: `${e.nom}, ${e.commune}`, lat: e.lat, lon: e.lon, couleur: dom.couleur });
        break;
      }
    }
  }
  // Dossiers : Tuiles (par défaut) | Tableau | Carte, filtrés par état.
  const zoneDossiers = el("div", "dossiers-domaine");
  const dessinerDossiers = () => {
    let vue = localStorage.getItem(CLE_VUE_DOMAINE) ?? "tuiles";
    if (vue === "carte" && !pointsDossiers.length) vue = "tuiles";
    const etat = localStorage.getItem(CLE_ETAT_DOMAINE) ?? "tous";
    const garder = (r: ResumeDossier) => etat === "tous" || (etat === "actifs" ? r.dossier.etat === "actif" : r.dossier.etat !== "clos");
    const lignes = lignesTriees.filter(garder);

    const segments = (cle: string, actuel: string, choix: [string, string, NomIcone?][], aide: string) => {
      const g = el("div", "segments");
      g.setAttribute("role", "group");
      g.setAttribute("aria-label", aide);
      for (const [id, libelle, ic] of choix) {
        const b = el("button", id === actuel ? "segment actif" : "segment", libelle);
        if (ic) b.prepend(icone(ic, 14));
        b.type = "button";
        b.setAttribute("aria-pressed", String(id === actuel));
        b.addEventListener("click", () => {
          localStorage.setItem(cle, id);
          dessinerDossiers();
        });
        g.append(b);
      }
      return g;
    };
    const barre = el("div", "barre-dossiers");
    barre.append(
      segments(CLE_ETAT_DOMAINE, etat, [["actifs", "Actifs"], ["ouverts", "+ en veille"], ["tous", "Tous"]], "Dossiers affichés selon leur état"),
      segments(
        CLE_VUE_DOMAINE,
        vue,
        [["tuiles", "Tuiles", "tuiles"], ["tableau", "Tableau", "liste"], ...(pointsDossiers.length ? ([["carte", "Carte", "batiment"]] as [string, string, NomIcone][]) : [])],
        "Affichage des dossiers",
      ),
    );
    let corps: HTMLElement;
    if (!lignesTriees.length) corps = el("p", "vide", "Aucun dossier dans ce domaine. Créez-en un avec « + Nouveau dossier » (en haut de la page).");
    else if (!lignes.length) corps = el("p", "vide", "Aucun dossier avec ces filtres.");
    else if (vue === "tableau") corps = tableauDossiers(lignes);
    else if (vue === "carte") {
      corps = el("div", "carte");
      const ids = new Set(lignes.map((r) => r.dossier.id));
      void monterCarte(corps, pointsDossiers.filter((x) => ids.has(x.id)), { regrouper: true, surClic: (id) => choisir(id) });
    } else {
      corps = el("div", "tuiles-fiche tuiles-dossiers");
      for (const r of lignes) corps.append(tuileDossier(r, dom));
    }
    zoneDossiers.replaceChildren(...(lignesTriees.length ? [barre] : []), corps);
    if (zoneDossiers.isConnected) poserCroquis(contenu);
  };

  dessinerDossiers();
  contenu.replaceChildren(
    entete,
    ...(resume.length || aAttribuer.length ? [] : [pourCommencer()]),
    // Sans dossier, les conversations à attribuer sont tout le domaine : la section s'ouvre d'office.
    // Rien à attribuer : pas de section.
    ...(aAttribuer.length ? [blocAAttribuer(aAttribuer, !lignesTriees.length)] : []),
    el("h2", "", `Dossiers (${lignesTriees.length})`),
    zoneDossiers,
    el("h2", "", "Description"),
    zoneDescription,
    ...(dom.deplacements || resume.some((r) => r.dossier.deplacements?.length) ? [el("h2", "", "Déplacements"), syntheseDeplacements({ domaineId: dom.id })] : []),
    ...(archives.length ? [blocArchives(archives.map((r) => r.dossier))] : []),
  );
}

/**
 * Section repliable (titre h2 + contenu rempli à la première ouverture), repliée par défaut ;
 * ouverte ou repliée : retenu dans `localStorage` sous `cle` ("1" / "0").
 */
function blocRepliable(cle: string, titre: string, remplir: () => HTMLElement, classe = "", ouvertDOffice = false): HTMLElement {
  const details = el("details", `section-fiche ${classe}`.trim());
  const resume = el("summary");
  resume.append(el("h2", "", titre));
  const corps = el("div", "section-corps");
  details.append(resume, corps);
  let rempli = false;
  const ouvrir = () => {
    if (rempli) return;
    rempli = true;
    corps.append(remplir());
    poserCroquis(corps);
  };
  details.open = ouvertDOffice || localStorage.getItem(cle) === "1";
  if (details.open) ouvrir();
  details.addEventListener("toggle", () => {
    if (details.open) ouvrir();
    localStorage.setItem(cle, details.open ? "1" : "0");
  });
  return details;
}

/**
 * « À attribuer » de la page du domaine : repliable, replié par défaut (retenu pour tous les domaines) ;
 * ouvert d'office quand le domaine n'a pas encore de dossier (le choix retenu n'est pas modifié).
 */
function blocAAttribuer(aAttribuer: LigneConversation[], ouvertDOffice = false): HTMLElement {
  return blocRepliable("argos.aAttribuerOuvert", `À attribuer à un dossier (${aAttribuer.length})`, () =>
    listeFiltrable(`attribuer:${aAttribuer[0]?.domaineId ?? ""}`, aAttribuer, { dossier: false, vide: "Aucune conversation en attente d'attribution." }),
  "section-a-attribuer", ouvertDOffice);
}

// ---------------------------------------------------------------------------
// Aujourd'hui : chiffres, puis sections en tuiles (défaut) ou en liste
// ---------------------------------------------------------------------------

const CLE_AFFICHAGE_AUJOURDHUI = "argos.aujourdhuiAffichage";
const CLE_TUILE_AUJOURDHUI = "argos.aujourdhuiTuile";
const CLE_SECTIONS_AUJOURDHUI = "argos.aujourdhuiSections";
/** En liste : sections repliées par défaut. */
const REPLIEES_AUJOURDHUI = new Set(["aTraiter", "deplacements"]);

function lireSectionsVue(cle: string): Record<string, boolean> {
  try {
    const v = JSON.parse(localStorage.getItem(cle) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** Réglages d'une vue en sections (Aujourd'hui, À classer) : tuiles ou liste, et leur mémoire. */
interface OptionsSectionsVue {
  tuiles: boolean;
  /** Tuile choisie (localStorage). */
  cleTuile: string;
  /** En liste : sections ouvertes ou repliées (localStorage). */
  cleSections: string;
  /** En liste : sections repliées par défaut. */
  repliees: Set<string>;
}

/** Une section d'une vue en tuiles ou en liste (même rôle que `sectionRepliable` dans la fiche). */
/** Règle d'une section (Aujourd'hui, À classer) : rappelée en tête, avec « Changer » si elle dépend d'un réglage. */
interface AideSection {
  texte: string;
  /** Carte d'Options du réglage (id de son titre). */
  carte?: string;
}

function ligneAide(a: AideSection): HTMLElement {
  const p = el("p", "aide repli-aide", a.texte);
  const carte = a.carte;
  if (carte) {
    const b = el("button", "lien", "Changer");
    b.type = "button";
    b.addEventListener("click", () => ouvrirOptionsSur(carte));
    p.append(" · ", b);
  }
  return p;
}

function sectionVue(cle: string, titre: string, contenu: HTMLElement, o: OptionsSectionsVue, aide?: AideSection): HTMLDetailsElement {
  const details = el("details", "section-fiche section-aujourdhui");
  details.dataset.section = cle;
  const resume = el("summary");
  resume.append(el("h2", "", titre));
  const corps = el("div", "section-corps");
  if (aide) corps.append(ligneAide(aide));
  corps.append(contenu);
  details.append(resume, corps);
  details.open = o.tuiles ? localStorage.getItem(o.cleTuile) === cle : (lireSectionsVue(o.cleSections)[cle] ?? !o.repliees.has(cle));
  details.addEventListener("toggle", () => {
    if (details.open) poserCroquis(corps);
    if (o.tuiles) {
      if (!details.open && localStorage.getItem(o.cleTuile) === cle) {
        localStorage.setItem(o.cleTuile, "");
        details.dispatchEvent(new Event("argos-tuile", { bubbles: true }));
      }
      return;
    }
    localStorage.setItem(o.cleSections, JSON.stringify({ ...lireSectionsVue(o.cleSections), [cle]: details.open }));
  });
  return details;
}

function afficherAujourdhui(vue: VueAujourdhui, aTraiter: LigneConversation[], relances: LigneConversation[]): void {
  const redessiner = () => void afficherContenu().catch(erreur);
  const tuiles = localStorage.getItem(CLE_AFFICHAGE_AUJOURDHUI) !== "liste";
  // Première fois en tuiles : « À traiter » ouvert.
  if (tuiles && localStorage.getItem(CLE_TUILE_AUJOURDHUI) === null) localStorage.setItem(CLE_TUILE_AUJOURDHUI, "aTraiter");
  const optionsSections: OptionsSectionsVue = { tuiles, cleTuile: CLE_TUILE_AUJOURDHUI, cleSections: CLE_SECTIONS_AUJOURDHUI, repliees: REPLIEES_AUJOURDHUI };
  const section = (cle: string, titre: string, contenu: HTMLElement) => sectionVue(cle, titre, contenu, optionsSections, AIDES[cle]);
  const jours = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;
  const AIDES: Record<string, AideSection> = {
    agenda: { texte: "Événements d'aujourd'hui et de demain des agendas Google affichés (filtre de la vue Agenda).", carte: "t-agendas" },
    taches: { texte: "Tâches pas encore faites dont l'échéance est passée, aujourd'hui ou demain, dans les dossiers ni clos ni archivés. Les tâches sans échéance restent dans la fiche de leur dossier." },
    deplacements: { texte: `Ordres de mission à demander (départ dans ${JOURS_RAPPEL_OM} jours ou moins) et frais à saisir une fois le déplacement passé.` },
    aTraiter: { texte: "Conversations à l'état À traiter, dans des dossiers ni clos ni archivés. Un mail reçu dans une conversation suivie la remet ici, quel que soit son état." },
    echeances: {
      texte: `Dates des champs marqués « échéance », dans les dossiers ni clos ni archivés, à partir de ${jours(vue.delaiEcheanceJours)} avant la date. Chacune reste jusqu'à « Faite » ou la clôture du dossier (dépassée : ${jours(Math.max(30, vue.delaiEcheanceJours))} au plus). Selon le champ, « Faite » propose ensuite la date suivante ou de clore le dossier (réglage du domaine).`,
      carte: "t-echeance",
    },
    relances: {
      texte: `Conversations En attente sans réponse depuis plus de ${jours(vue.delaiJours)}, comptés depuis votre dernier envoi (une relance remet le compteur à zéro) ou depuis que vous les avez mises En attente. Un mail reçu les repasse À traiter.`,
      carte: "t-relance",
    },
  };

  const sections: HTMLDetailsElement[] = [];
  const defs: TuileFiche[] = [];
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  // Agenda (agendas Google affichés) : aujourd'hui et demain.
  if (agendas.some((a) => !a.masque)) {
    const bloc = blocAgendaAujourdhui(() => choisir(AGENDA), redessiner);
    bloc.classList.add("dans-section");
    const voir = el("button", "lien", "Voir l'agenda");
    voir.type = "button";
    voir.addEventListener("click", () => choisir(AGENDA));
    const corps = el("div");
    corps.append(bloc, voir);
    sections.push(section("agenda", "Agenda — aujourd'hui et demain", corps));
    const compter = (jour: number) => bloc.querySelectorAll(`.agenda-jour:nth-of-type(${jour + 1}) ul.evenements > li`).length;
    defs.push({
      cle: "agenda", titre: "Agenda", icone: "calendrier", aide: AIDES.agenda.texte,
      resume: () => (bloc.querySelector(".agenda-jours") ? `${compter(0)} aujourd'hui · ${compter(1)} demain` : "Lecture des agendas…"),
      vide: () => !!bloc.querySelector(".agenda-jours") && !bloc.querySelector("ul.evenements > li"),
    });
    new MutationObserver(() => grille?.maj()).observe(bloc, { childList: true });
  }

  // Tâches du jour ou en retard.
  const taches = vue.taches ?? [];
  const enRetard = taches.filter((t) => (t.tache.echeance ?? "") < aujourdhuiAAAAMMJJ()).length;
  const pourDemain = taches.filter((t) => (t.tache.echeance ?? "") > aujourdhuiAAAAMMJJ()).length;
  sections.push(section("taches", `Tâches — en retard, aujourd'hui et demain (${taches.length})`,
    taches.length ? listeTachesAujourdhui(taches, () => void relireDomaines().then(afficherContenu).catch(erreur)) : el("p", "vide", "Aucune tâche pour aujourd'hui ni demain.")));
  defs.push({
    cle: "taches", titre: "Tâches", icone: "coche", aide: AIDES.taches.texte,
    resume: () =>
      taches.length
        ? [enRetard ? `${enRetard} en retard` : "", taches.length - enRetard - pourDemain ? `${taches.length - enRetard - pourDemain} aujourd'hui` : "", pourDemain ? `${pourDemain} demain` : ""].filter(Boolean).join(" · ")
        : "Rien aujourd'hui ni demain",
    alerte: () => enRetard > 0,
    vide: () => !taches.length,
  });

  // Déplacements : OM à demander, frais à saisir (lus après coup).
  if (avecDeplacements()) {
    const corps = el("div");
    corps.append(el("p", "vide", "Lecture des déplacements…"));
    let om = 0, frais = 0, lu = false;
    const sec = section("deplacements", "Déplacements", corps);
    sections.push(sec);
    defs.push({
      cle: "deplacements", titre: "Déplacements", icone: "voiture", aide: AIDES.deplacements.texte,
      resume: () => (!lu ? "Lecture…" : om || frais ? [om ? `${pluriel(om, "OM")} à demander` : "", frais ? `${frais} frais à saisir` : ""].filter(Boolean).join(" · ") : "Rien à faire"),
      alerte: () => om + frais > 0,
      vide: () => lu && !om && !frais,
    });
    void encartDeplacements().then((e) => {
      lu = true;
      if (e) {
        om = e.querySelectorAll(".groupe-om li").length;
        frais = e.querySelectorAll(".groupe-frais li").length;
        corps.replaceChildren(e);
      } else corps.replaceChildren(el("p", "vide", "Aucun ordre de mission à demander ni frais à saisir."));
      sec.querySelector("summary h2")!.textContent = `Déplacements (${om + frais})`;
      grille?.maj();
    }, erreur);
  }

  // À traiter, échéances, relances.
  const plusAncien = aTraiter.reduce((m, l) => (l.etatDepuis < m ? l.etatDepuis : m), "9999");
  const joursDepuis = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 864e5));
  sections.push(section("aTraiter", `À traiter (${aTraiter.length})`,
    listeConversations(aTraiter, { dossier: true, vide: filtreCompte() ? "Rien à traiter sur ce compte." : "Rien à traiter." })));
  defs.push({
    cle: "aTraiter", titre: "À traiter", icone: "boite", aide: AIDES.aTraiter.texte,
    resume: () => (aTraiter.length ? `${aTraiter.length} · la plus ancienne depuis ${pluriel(joursDepuis(plusAncien), "jour")}` : "Rien à traiter"),
    alerte: () => aTraiter.length > 0,
    vide: () => !aTraiter.length,
  });
  const depassees = vue.echeances.filter((e) => e.jours < 0).length;
  const prochaine = vue.echeances.find((e) => e.jours >= 0);
  sections.push(section("echeances", `Échéances — dans les ${vue.delaiEcheanceJours} jours ou dépassées (${vue.echeances.length})`, listeEcheances(vue.echeances, redessiner)));
  defs.push({
    cle: "echeances", titre: "Échéances", icone: "horloge", aide: AIDES.echeances.texte,
    resume: () => (vue.echeances.length ? [depassees ? `${pluriel(depassees, "dépassée")}` : "", prochaine ? `prochaine ${jourCourt(prochaine.date)}` : ""].filter(Boolean).join(" · ") : `Aucune dans les ${vue.delaiEcheanceJours} jours`),
    alerte: () => depassees > 0,
    vide: () => !vue.echeances.length,
  });
  const plusVieille = relances.reduce((m, l) => (l.etatDepuis < m ? l.etatDepuis : m), "9999");
  sections.push(section("relances", `Relances — en attente depuis plus de ${vue.delaiJours} jours (${relances.length})`,
    listeConversations(relances, { dossier: true, relance: true, vide: "Aucune relance." })));
  defs.push({
    cle: "relances", titre: "Relances", icone: "bulle", aide: AIDES.relances.texte,
    resume: () => (relances.length ? `${relances.length} · jusqu'à ${pluriel(joursDepuis(plusVieille), "jour")} sans réponse` : "Aucune relance"),
    alerte: () => relances.length > 0,
    vide: () => !relances.length,
  });

  const grille: ReturnType<typeof grilleTuiles> | null = tuiles ? grilleTuiles(sections, defs, CLE_TUILE_AUJOURDHUI, "Sections d'Aujourd'hui") : null;
  const ouvrirSection = (cle: string) => {
    if (grille) return grille.choisir(cle);
    const d = sections.find((x) => x.dataset.section === cle);
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  // Deux lignes de chiffres : maintenant, et la semaine en cours.
  const chiffre = (n: number, libelle: string, action?: () => void) => {
    const c = el(action ? "button" : "span", action ? "chiffre lien" : "chiffre");
    if (c instanceof HTMLButtonElement) {
      c.type = "button";
      c.addEventListener("click", action!);
    }
    c.append(el("strong", "", String(n)), document.createTextNode(` ${libelle}`));
    return c;
  };
  const ligne = (titre: string, items: HTMLElement[]) => {
    const p = el("p", "chiffres-aujourdhui");
    p.append(el("span", "titre-chiffres", titre));
    items.forEach((x, i) => p.append(...(i ? [document.createTextNode(" · ")] : []), x));
    return p;
  };
  const sem = vue.chiffres.semaine;
  const maintenant = ligne("Maintenant", [
    chiffre(nombreAClasser(), "à classer", () => choisir(A_CLASSER)),
    chiffre(aTraiter.length, "à traiter", () => ouvrirSection("aTraiter")),
    chiffre(vue.chiffres.enAttente, "en attente"),
    chiffre(relances.length, relances.length > 1 ? "relances" : "relance", () => ouvrirSection("relances")),
    // « Maintenant » : le jour et le retard (pas demain).
    chiffre(taches.length - pourDemain, taches.length - pourDemain > 1 ? "tâches" : "tâche", () => ouvrirSection("taches")),
  ]);
  const semaine = ligne("Cette semaine", [
    chiffre(sem.classees, sem.classees > 1 ? "classées" : "classée", () => choisir(STATISTIQUES)),
    chiffre(sem.faites, sem.faites > 1 ? "passées à Fait" : "passée à Fait", () => choisir(STATISTIQUES)),
    chiffre(sem.tachesFaites, sem.tachesFaites > 1 ? "tâches faites" : "tâche faite", () => choisir(STATISTIQUES)),
    ...(avecDeplacements() ? [chiffre(sem.deplacements, `${sem.deplacements > 1 ? "déplacements" : "déplacement"}, ${sem.km} km`, () => choisir(DEPLACEMENTS))] : []),
  ]);

  const entete = el("div", "entete-aujourdhui");
  entete.append(el("h1", "titre-manuscrit", "Aujourd'hui"), basculeAffichageFiche(redessiner, CLE_AFFICHAGE_AUJOURDHUI, "Affichage d'Aujourd'hui"));
  contenu.replaceChildren(
    entete,
    maintenant,
    semaine,
    ...(vue.sauvegardeRecue ? [encartSauvegardeRecue(vue.sauvegardeRecue, () => location.reload())] : []),
    ...(vue.rappelSauvegarde ? [rappelSauvegarde(vue.rappelSauvegarde.derniere)] : []),
    infoAClasser(),
    ...vue.reglesEnPause.map(encartPause),
    ...(vue.rendezVousSupprimes?.length ? [encartRendezVousSupprimes(vue.rendezVousSupprimes, redessiner)] : []),
    ...(vue.classeesParRegle.length ? [encartRegles(vue.classeesParRegle)] : []),
    ...barreComptes(redessiner),
    ...(grille ? [grille.element] : []),
    ...sections,
  );
}

/** Vue Dossiers : domaine montré (id, ou "" : tous), tri, affichage (tuiles / tableau). */
const CLE_DOMAINE_DOSSIERS = "argos.dossiersDomaine";
const CLE_TRI_DOSSIERS = "argos.dossiersTri";
const CLE_VUE_DOSSIERS = "argos.dossiersVue";

/**
 * Vue d'ensemble des dossiers de tous les domaines (titre « Dossiers » de l'arbre) : tuiles ou tableau,
 * par domaine et par nom (défaut), ou en une liste « à traiter d'abord » / « activité récente » ;
 * filtres : domaine, état (le même que sur la page d'un domaine), nom. Archivés et Généraux exclus.
 */
function afficherDossiers(resume: ResumeDossier[]): void {
  resume = resume.filter((r) => r.dossier.etat !== ARCHIVE);
  const doms = donnees.domaines.filter((d) => resume.some((r) => r.dossier.domaineId === d.id));
  let texte = "";
  const zone = el("div", "dossiers-domaine");
  const corps = el("div");

  const segments = (cle: string, actuel: string, choix: [string, string, NomIcone?][], aide: string, ensuite: () => void) => {
    const g = el("div", "segments");
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", aide);
    for (const [id, libelle, ic] of choix) {
      const b = el("button", id === actuel ? "segment actif" : "segment", libelle);
      if (ic) b.prepend(icone(ic, 14));
      b.type = "button";
      b.setAttribute("aria-pressed", String(id === actuel));
      b.addEventListener("click", () => {
        localStorage.setItem(cle, id);
        ensuite();
      });
      g.append(b);
    }
    return g;
  };

  const dessinerCorps = () => {
    const vue = localStorage.getItem(CLE_VUE_DOSSIERS) === "tableau" ? "tableau" : "tuiles";
    const tri = localStorage.getItem(CLE_TRI_DOSSIERS) ?? "nom";
    const etat = localStorage.getItem(CLE_ETAT_DOMAINE) ?? "tous";
    let domaine = localStorage.getItem(CLE_DOMAINE_DOSSIERS) ?? "";
    if (!doms.some((d) => d.id === domaine)) domaine = "";
    // Mots sans accents, tous présents : dans le nom, ou dans les champs (établissement et commune, personnes, textes).
    const mots = sansAccents(texte.trim().toLowerCase()).split(/\s+/).filter(Boolean);
    const correspond = (r: ResumeDossier) => {
      if (!mots.length) return true;
      const dom = donnees.domaines.find((x) => x.id === r.dossier.domaineId);
      const tout = sansAccents([r.dossier.nom, ...(dom ? textesDossier(r.dossier, dom).map((t) => t.valeur) : [])].join(" ").toLowerCase());
      return mots.every((m) => tout.includes(m));
    };
    const lignes = resume.filter(
      (r) =>
        (!domaine || r.dossier.domaineId === domaine) &&
        (etat === "tous" || (etat === "actifs" ? r.dossier.etat === "actif" : r.dossier.etat !== "clos")) &&
        correspond(r),
    );
    const parNom = (a: ResumeDossier, b: ResumeDossier) => a.dossier.nom.localeCompare(b.dossier.nom, "fr");
    if (tri === "a-traiter") lignes.sort((a, b) => b.aTraiter - a.aTraiter || b.enAttente - a.enAttente || parNom(a, b));
    else if (tri === "activite") lignes.sort((a, b) => b.activite.localeCompare(a.activite) || parNom(a, b));
    else lignes.sort(parNom);

    const domDe = (r: ResumeDossier) => donnees.domaines.find((x) => x.id === r.dossier.domaineId) as Domaine;
    const bloc = (ls: ResumeDossier[], avecDomaine: boolean) => {
      if (vue === "tableau") return tableauDossiers(ls, avecDomaine);
      const t = el("div", "tuiles-fiche tuiles-dossiers");
      for (const r of ls) t.append(tuileDossier(r, domDe(r), avecDomaine));
      return t;
    };
    if (!resume.length) corps.replaceChildren(el("p", "vide", "Aucun dossier. Créez-en un avec le « + » d'un domaine, dans l'arbre."));
    else if (!lignes.length) corps.replaceChildren(el("p", "vide", "Aucun dossier avec ces filtres."));
    else if (tri !== "nom" || domaine || doms.length < 2) corps.replaceChildren(bloc(lignes, tri !== "nom" && !domaine && doms.length > 1));
    else {
      // Par domaine, dans l'ordre des domaines ; le titre ouvre la page du domaine.
      corps.replaceChildren(
        ...doms.flatMap((dom) => {
          const siens = lignes.filter((r) => r.dossier.domaineId === dom.id);
          if (!siens.length) return [];
          const titre = el("button", "lien titre-groupe-dossiers");
          titre.type = "button";
          titre.title = `Page du domaine ${dom.nom}`;
          titre.append(marqueDomaine(dom), document.createTextNode(`${dom.nom} (${siens.length})`));
          titre.addEventListener("click", () => choisir(DOMAINE + dom.id));
          const h = el("h2", "groupe-dossiers");
          h.append(titre);
          return [h, bloc(siens, false)];
        }),
      );
    }
    if (corps.isConnected) poserCroquis(contenu);
  };

  const dessinerBarre = () => {
    const etat = localStorage.getItem(CLE_ETAT_DOMAINE) ?? "tous";
    const tri = localStorage.getItem(CLE_TRI_DOSSIERS) ?? "nom";
    const vue = localStorage.getItem(CLE_VUE_DOSSIERS) === "tableau" ? "tableau" : "tuiles";
    const domaine = localStorage.getItem(CLE_DOMAINE_DOSSIERS) ?? "";
    const tout = () => {
      dessinerBarre();
      dessinerCorps();
    };
    // Une ligne d'outils (filtre, état, ordre, affichage), puis les domaines en puces.
    const barre = el("div", "barre-dossiers barre-tous-dossiers");
    const liste = (cle: string, actuel: string, choix: [string, string][], aide: string) => {
      const sel = el("select", "liste-compacte");
      sel.setAttribute("aria-label", aide);
      sel.title = aide;
      for (const [id, libelle] of choix) {
        const o = el("option", "", libelle);
        o.value = id;
        o.selected = id === actuel;
        sel.append(o);
      }
      sel.addEventListener("change", () => {
        localStorage.setItem(cle, sel.value);
        tout();
      });
      const env = el("span", "avec-chevron largeur-libre");
      env.append(sel);
      return env;
    };
    const droite = el("div", "outils-droite");
    droite.append(segments(CLE_VUE_DOSSIERS, vue, [["tuiles", "Tuiles", "tuiles"], ["tableau", "Tableau", "liste"]], "Affichage des dossiers", tout));
    barre.append(
      filtre,
      liste(CLE_ETAT_DOMAINE, etat, [["actifs", "Actifs"], ["ouverts", "Actifs et en veille"], ["tous", "Tous les états"]], "Dossiers affichés selon leur état"),
      liste(CLE_TRI_DOSSIERS, tri, [["nom", "Par nom"], ["a-traiter", "À traiter d'abord"], ["activite", "Activité récente"]], "Ordre des dossiers"),
      droite,
    );
    const elementsBarre: HTMLElement[] = [barre];
    if (doms.length > 1) {
      const actuel = doms.some((d) => d.id === domaine) ? domaine : "";
      const puces = el("div", "cl-puces puces-domaines");
      puces.setAttribute("role", "group");
      puces.setAttribute("aria-label", "Domaine");
      const puce = (id: string, libelle: string, dom?: Domaine) => {
        const b = el("button", actuel === id ? "filtre actif" : "filtre");
        b.type = "button";
        b.setAttribute("aria-pressed", String(actuel === id));
        if (dom) b.append(marqueDomaine(dom));
        b.append(el("span", "", libelle));
        // Second clic sur le domaine choisi : tous les domaines.
        b.addEventListener("click", () => {
          localStorage.setItem(CLE_DOMAINE_DOSSIERS, id === actuel ? "" : id);
          tout();
        });
        puces.append(b);
      };
      puce("", "Tous");
      for (const d of doms) puce(d.id, d.nom, d);
      elementsBarre.push(puces);
    }
    zone.replaceChildren(...(resume.length ? elementsBarre : []), corps);
  };

  // Filtre par nom : seul le corps est redessiné (la saisie garde le focus).
  const filtre = el("input", "filtre-dossiers");
  filtre.type = "search";
  filtre.placeholder = "Filtrer : nom, établissement, commune, personne…";
  filtre.setAttribute("aria-label", "Filtrer les dossiers (nom, établissement, commune, personne)");
  filtre.addEventListener("input", () => {
    texte = filtre.value;
    dessinerCorps();
  });

  dessinerBarre();
  dessinerCorps();
  const ligneTitre = el("div", "ligne-titre");
  const nouveau = el("button", "secondaire petit", "+ Nouveau dossier");
  nouveau.addEventListener("click", () => ouvrirNouveau({ nom: "" }));
  ligneTitre.append(el("h1", "titre-manuscrit", `Tous les dossiers (${resume.length})`), nouveau);
  contenu.replaceChildren(ligneTitre, zone);
}

/** Page du domaine : affichage des dossiers (tuiles, tableau, carte) et filtres, gardés pour tous les domaines. */
const CLE_VUE_DOMAINE = "argos.vueDomaine";
const CLE_ETAT_DOMAINE = "argos.etatDomaine";

/** Tableau des dossiers (affichage « Tableau ») ; `avecDomaine` : colonne Domaine (vue Dossiers). */
function tableauDossiers(lignes: ResumeDossier[], avecDomaine = false): HTMLElement {
  const table = el("table", "resume");
  const tete = el("tr");
  for (const t of ["Dossier", ...(avecDomaine ? ["Domaine"] : []), "État"]) tete.append(el("th", "", t));
  for (const t of ["À traiter", "En attente", "Conversations"]) tete.append(el("th", "nombre", t));
  table.append(el("thead"), el("tbody"));
  table.tHead!.append(tete);
  for (const r of lignes) {
    const tr = el("tr", r.dossier.etat);
    const nom = el("button", "lien", r.dossier.nom);
    nom.addEventListener("click", () => choisir(r.dossier.id));
    const tdNom = el("td");
    tdNom.append(nom);
    const etat = ETATS_DOSSIER.find((e) => e.id === r.dossier.etat)?.label ?? r.dossier.etat;
    if (avecDomaine) {
      const dom = donnees.domaines.find((x) => x.id === r.dossier.domaineId);
      const td = el("td", "cellule-domaine");
      if (dom) td.append(marqueDomaine(dom), document.createTextNode(dom.nom));
      tr.append(tdNom, td);
    } else tr.append(tdNom);
    tr.append(el("td", "", etat), celluleATraiter(r), el("td", "nombre", String(r.enAttente)), el("td", "nombre", String(r.total)));
    table.tBodies[0].append(tr);
  }
  return table;
}

/** Nom lisible d'une adresse (fiche de l'annuaire, sinon l'adresse). */
function nomPersonne(email: string): string {
  const c = contacts.find((x) => x.email === email.toLowerCase());
  return (c && (`${c.prenom} ${c.nom}`.trim() || c.nomAffiche)) || email;
}

/** Valeur courte d'un champ pour une tuile (vide : rien à montrer ; certains types ne s'y prêtent pas). */
function valeurCourte(c: ChampPropre, v: string): string {
  if (!v) return "";
  switch (c.type) {
    case "personne":
      return nomPersonne(v);
    case "personnes":
      try {
        return (JSON.parse(v) as { email: string }[]).map((p) => nomPersonne(p.email)).join(", ");
      } catch {
        return "";
      }
    case "choix_multiple":
      return v.split("\n").filter(Boolean).join(", ");
    case "date":
      return jourCourt(v);
    case "texte":
    case "choix":
      return v;
    default:
      // Établissement (sa ligne à part), texte long, lien, oui / non : pas sur la tuile.
      return "";
  }
}

/**
 * Tuile d'un dossier (page du domaine) : nom et état, établissement, deux champs remplis choisis
 * d'office (ordre du domaine, hors échéances), ce qui attend.
 */
function tuileDossier(r: ResumeDossier, dom: Domaine, avecDomaine = false): HTMLElement {
  const d = r.dossier;
  const visibles = dom.champs.filter((c) => !c.masque && !d.champsMasques?.includes(c.id));
  const b = el("button", `tuile-fiche tuile-dossier etat-${d.etat}`);
  b.type = "button";
  b.addEventListener("click", () => choisir(d.id));

  const tete = el("span", "tuile-titre");
  const nom = el("span", "tuile-nom", d.nom);
  if (avecDomaine) {
    nom.prepend(marqueDomaine(dom));
    nom.title = `${d.nom} · ${dom.nom}`;
  }
  tete.append(nom);
  const etat = ETATS_DOSSIER.find((e) => e.id === d.etat)?.label ?? d.etat;
  tete.append(el("span", `pastille-etat ${d.etat}`, etat));
  b.append(tete);

  const champEtab = visibles.find((c) => c.type === "etablissement" && d.valeurs[c.id]);
  const e = champEtab ? etabParUai.get(d.valeurs[champEtab.id]) : undefined;
  if (champEtab) b.append(el("span", "tuile-resume", e ? `${e.nom}, ${e.commune}` : d.valeurs[champEtab.id]));

  const cles = visibles
    .filter((c) => !(c.type === "date" && c.echeance))
    .map((c) => ({ c, v: valeurCourte(c, d.valeurs[c.id] ?? "") }))
    .filter((x) => x.v)
    .slice(0, 2);
  if (cles.length) {
    const l = el("span", "tuile-resume", cles.map((x) => x.v).join(" · "));
    l.title = cles.map((x) => `${x.c.label} : ${x.v}`).join("\n");
    b.append(l);
  }

  // Ce qui attend : conversations, prochaine échéance (champ échéance ou tâche à faire).
  const jour = aujourdhuiAAAAMMJJ();
  const echeances = [
    ...visibles.filter((c) => c.type === "date" && c.echeance && echeanceFaite(d, c.id, d.valeurs[c.id] ?? "") === null).map((c) => d.valeurs[c.id] ?? ""),
    ...(d.taches ?? []).filter((t) => !t.faiteLe).map((t) => t.echeance ?? ""),
  ].filter(Boolean).sort();
  const prochaine = echeances.find((x) => x >= jour) ?? echeances.at(-1);
  // En retard (alerte), comme dans Aujourd'hui : à partir du lendemain de la date ; une échéance de champ
  // marquée faite, ou dépassée depuis plus de 30 jours, ne compte plus ; rien pour un dossier clos.
  const ilYa30 = new Date(Date.now() - 30 * 864e5).toLocaleDateString("sv-SE");
  const enRetard =
    d.etat !== "clos" &&
    (visibles.some((c) => {
      const v = d.valeurs[c.id] ?? "";
      return c.type === "date" && !!c.echeance && !!v && v < jour && v >= ilYa30 && echeanceFaite(d, c.id, v) === null;
    }) ||
      (d.taches ?? []).some((t) => !t.faiteLe && !!t.echeance && t.echeance < jour));
  const parts = [
    r.aTraiter ? `${r.aTraiter} à traiter` : "",
    r.enAttente ? `${r.enAttente} en attente` : "",
    prochaine ? `éch. ${jourCourt(prochaine)}` : "",
  ].filter(Boolean);
  const activite = el("span", "tuile-resume tuile-activite", parts.length ? parts.join(" · ") : r.total ? "Rien à traiter" : "Aucune conversation");
  b.append(activite);
  b.classList.toggle("alerte", r.aTraiter > 0 || enRetard);
  return b;
}

/** Page du domaine : dossiers archivés, repliés, avec « Désarchiver ». */
function blocArchives(dossiers: Dossier[]): HTMLElement {
  const d = el("details", "repli archives");
  d.append(el("summary", "", `Archives (${dossiers.length})`));
  const ul = el("ul", "liste-archives");
  for (const x of dossiers) {
    const li = el("li");
    const nom = el("button", "lien", x.nom);
    nom.addEventListener("click", () => choisir(x.id));
    const rendre = el("button", "secondaire petit", "Désarchiver");
    rendre.title = "Le dossier retrouve son état d'avant l'archivage, et ses conversations sont de nouveau suivies";
    rendre.addEventListener("click", () => void desarchiver(x).then(afficherContenu).catch(erreur));
    li.append(nom, el("span", "aide", `modifié le ${dateCourte(x.modifieLe)}`), rendre);
    ul.append(li);
  }
  d.append(el("p", "aide", "Archivés : hors de l'arbre, de la carte, des suggestions et d'Aujourd'hui, et leurs conversations ne sont plus suivies. La recherche les retrouve."), ul);
  return d;
}

/** Rend l'état d'avant l'archivage (actif s'il n'est pas connu). */
async function desarchiver(d: Dossier): Promise<void> {
  await enregistrer(d.id, { etat: d.etatAvantArchive ?? "actif" });
  afficherArbre();
}

async function archiver(d: Dossier): Promise<void> {
  const ok = await confirmer(
    `Archiver « ${d.nom} » ?\n\nIl quitte l'arbre, la carte, les suggestions et Aujourd'hui, et ses conversations ne sont plus suivies : une nouvelle réponse arrivera dans « À classer ». Rien n'est effacé ; la recherche et la page du domaine le retrouvent, et « Désarchiver » lui rend son état actuel.`,
    { titre: "Archiver le dossier", ok: "Archiver" },
  );
  if (!ok) return;
  await viderEnAttente();
  await enregistrer(d.id, { etat: ARCHIVE });
  afficherArbre();
  await afficherContenu();
}

function afficherFiche(d: Dossier, convs: LigneConversation[]): void {
  const dom = donnees.domaines.find((x) => x.id === d.domaineId);
  const entete = el("div", "entete");
  // Fil d'Ariane : le domaine (lien vers sa page, aussi Alt+↑) puis « › ».
  const sur = el("nav", "surtitre ariane");
  sur.setAttribute("aria-label", "Emplacement");
  if (dom) {
    sur.style.setProperty("--couleur-domaine", dom.couleur);
    const lien = el("button", "lien-domaine", dom.nom);
    lien.type = "button";
    lien.title = `Page du domaine ${dom.nom} (Alt+↑)`;
    const ic = iconeDomaine(dom.icone, 13);
    if (ic) lien.prepend(ic);
    lien.addEventListener("click", () => choisir(DOMAINE + dom.id));
    sur.append(lien, el("span", "separateur", "›"));
  }

  // État du dossier : actif / en veille / clos.
  const etats = el("div", "etats-dossier");
  etats.setAttribute("role", "group");
  etats.setAttribute("aria-label", "État du dossier");
  for (const e of ETATS_DOSSIER) {
    const b = el("button", e.id === d.etat ? "etat actif" : "etat", e.label);
    b.dataset.etat = e.id;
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
  // Archivé : seul « Désarchiver » ; sinon « Archiver… » à côté des états.
  if (d.etat === ARCHIVE) {
    etats.replaceChildren(el("span", "etat actif", "Archivé"));
    (etats.firstChild as HTMLElement).dataset.etat = ARCHIVE;
    const rendre = el("button", "secondaire petit", "Désarchiver");
    rendre.addEventListener("click", () => void desarchiver(d).then(afficherContenu).catch(erreur));
    etats.append(rendre);
  } else {
    const archiverBouton = el("button", "secondaire petit", "Archiver…");
    archiverBouton.title = "Ranger ce dossier : hors des listes, conversations plus suivies, rien n'est effacé";
    archiverBouton.addEventListener("click", () => void archiver(d).catch(erreur));
    etats.append(archiverBouton);
  }
  const ligneTitre = el("div", "ligne-titre");
  const supprimer = el("button", "danger petit", "Supprimer le dossier…");
  supprimer.addEventListener("click", () => void supprimerDossier(d, convs.length).catch(erreur));
  // Assistant (Albert) : seulement s'il est activé et que le domaine n'est pas exclu.
  const rapport = el("button", "secondaire petit", "Rapport…");
  rapport.prepend(icone("etincelles", 14));
  rapport.title = "Rapport d'activité rédigé par Albert : vous voyez ce qui part avant l'envoi";
  rapport.hidden = true;
  // Rapport reçu : déjà enregistré par l'arrière-plan ; on met à jour l'objet de `donnees` et la section.
  const nouveauRapport = () =>
    ouvrirRapport(d.id, d.nom, (r) => {
      d.rapports = [r, ...(d.rapports ?? [])];
      dessinerRapports();
    });
  rapport.addEventListener("click", nouveauRapport);
  // Grille des tuiles (affichage « tuiles ») : créée plus bas, mise à jour quand une section change.
  let grille: { element: HTMLElement; maj: () => void } | null = null;
  // Déplacements : domaine qui les a activés, ou dossier qui en a (créés ici ou qui le visitent).
  const avecDeplacementsFiche =
    !!dom?.deplacements || !!d.deplacements?.length || donnees.dossiers.some((x) => x.deplacements?.some((dep) => dep.aussi?.includes(d.id)));
  // Avant la lecture de la section : ceux de ce dossier et ceux d'autres dossiers qui le visitent (pour la tuile).
  let lignesDep: LigneDeplacement[] = donnees.dossiers.flatMap((x) =>
    (x.deplacements ?? [])
      .filter((dep) => x.id === d.id || dep.aussi?.includes(d.id))
      .map((deplacement) => ({ deplacement, dossierId: x.id, dossier: x.nom, domaineId: x.domaineId, aussi: [], ...(x.etat === ARCHIVE ? { archive: true } : {}) })),
  );
  // Première étape proposée : l'établissement du dossier.
  const etabDuDossier = (dom?.champs ?? []).filter((c) => c.type === "etablissement" && !c.masque).map((c) => etabParUai.get(d.valeurs[c.id] ?? "")).find(Boolean);
  const etapeDuDossier = etabDuDossier ? lieuEtablissement(etabDuDossier) : undefined;
  // Section « Rapports » : visible s'il y en a, ou si l'assistant sert pour ce domaine.
  let assistantDispo = false;
  let corpsRapports: HTMLElement | null = null;
  let titreRapports: HTMLElement | null = null;
  const sectionRapports = sectionRepliable("rapports", `Rapports (${d.rapports?.length ?? 0})`, false, (corps, titre) => {
    corpsRapports = corps;
    titreRapports = titre;
    // Appelé pendant sectionRepliable si la section est ouverte : dessinerRapports n'est pas encore
    // initialisée (ni même lisible : la lire lèverait l'erreur), d'où la fonction fléchée.
    queueMicrotask(() => dessinerRapports());
  });
  const dessinerRapports = () => {
    sectionRapports.hidden = !d.rapports?.length && !assistantDispo;
    grille?.maj();
    const h2 = sectionRapports.querySelector("h2");
    if (h2) h2.textContent = `Rapports (${d.rapports?.length ?? 0})`;
    if (!corpsRapports || !titreRapports) return;
    remplirRapports(d, corpsRapports, titreRapports, {
      ...(assistantDispo ? { nouveau: nouveauRapport } : {}),
      surSuppression: (maj) => {
        if (maj.rapports) d.rapports = maj.rapports;
        else delete d.rapports;
        dessinerRapports();
      },
    });
  };
  sectionRapports.hidden = !d.rapports?.length;
  void assistantPour(d.domaineId).then((ok) => {
    rapport.hidden = !ok;
    assistantDispo = ok;
    dessinerRapports();
  });
  ligneTitre.append(titreRenommable(d), etats, rapport, supprimer, el("span", "statut", ""));
  (ligneTitre.lastChild as HTMLElement).id = "statut";
  (ligneTitre.lastChild as HTMLElement).setAttribute("aria-live", "polite");
  entete.append(sur, ligneTitre);

  // Champs propres au domaine, enregistrés au fil de la saisie.
  const champs = el("div", "champs souples");
  const tousChamps = (dom?.champs ?? []).filter((x) => !x.masque);
  for (const c of tousChamps.filter((x) => !d.champsMasques?.includes(x.id))) {
    const saisie = champSaisie(c, d.valeurs[c.id] ?? "");
    const echeance = c.type === "date" && !!c.echeance;
    // Plusieurs cases (choix multiples, oui / non) ou un bouton « Faite » : pas de <label> autour.
    const bloc = el(saisie.simple && !echeance ? "label" : "div", `champ ${TAILLE_CHAMP[c.type]}`);
    if (echeance) saisie.element.setAttribute("aria-label", c.label);
    saisie.surChangement(() => enregistrerBientot(`${d.id}:${c.id}`, d.id, { valeurs: { [c.id]: saisie.lire() } }));
    bloc.append(el("span", "libelle", c.label), saisie.element);
    const note = echeance ? noteEcheance(d, c, saisie, () => void afficherContenu().catch(erreur)) : noteDeSaisie(c, saisie);
    if (note) bloc.append(note);
    champs.append(bloc);
  }
  champs.hidden = !champs.childElementCount;

  const notes = editeurMarkdown(d.notes, {
    libelle: "Notes",
    placeholder: "Notes libres sur le dossier (Markdown et formules LaTeX acceptés)…",
  });

  const sections: HTMLElement[] = [
    sectionRepliable("notes", "Notes", false, (corps, titre) => {
      corps.append(notes.element);
      // Repliée, la section montre le début des notes (sans les marques Markdown).
      const apercu = el("span", "section-apercu");
      const majApercu = () => (apercu.textContent = texteSansMarques(notes.lire()).split("\n")[0] ?? "");
      majApercu();
      titre.after(apercu);
      notes.surChangement(() => {
        majApercu();
        enregistrerBientot(`${d.id}:notes`, d.id, { notes: notes.lire() });
        grille?.maj();
      });
    }),
    sectionRapports,
    sectionRepliable("taches", `Tâches (${(d.taches ?? []).filter((t) => !t.faiteLe).length})`, true, (corps, titre) =>
      remplirTachesFiche(d.id, domaineDuGeneral(d.id) ? (dom?.nom ?? d.nom) : d.nom, corps, titre, (liste) => {
        // d est l'objet de `donnees` : la liste reste à jour pour l'arbre et le calendrier.
        if (liste.length) d.taches = liste;
        else delete d.taches;
        grille?.maj();
      }),
    ),
    sectionRepliable("conversations", `Conversations (${convs.length})`, true, (corps, titre) => {
      conversationsFiche = { dossierId: d.id, convs, titre, corps, signature: signatureConversations(convs) };
      remplirConversationsFiche();
    }),
    ...(agendas.length || d.rendezVous?.length
      ? [
          sectionRepliable("rendez-vous", `Rendez-vous (${d.rendezVous?.length ?? 0})`, true, (corps, titre) =>
            remplirRendezVousFiche(d.id, corps, titre, {
              champsDate: tousChamps
                .filter((c) => c.type === "date" && !(d.champsMasques ?? []).includes(c.id))
                .map((c) => ({ id: c.id, label: c.label })),
              reporter: (champId, jour) =>
                void envoyer({ type: "modifierDossier", dossierId: d.id, modifs: { valeurs: { [champId]: jour } } })
                  .then(async () => {
                    toast({ message: `Date reportée dans « ${tousChamps.find((c) => c.id === champId)?.label ?? ""} ».`, icone: "calendrier" });
                    await relireDomaines();
                    await afficherContenu();
                  })
                  .catch(erreur),
              ouvrirAgenda: () => choisir(AGENDA),
              ...(avecDeplacementsFiche
                ? {
                    deplacement: (e, serie, jour) =>
                      void ouvrirDeplacement({
                        dossierId: d.id,
                        date: jour,
                        objet: e.titre,
                        ...(etapeDuDossier ? { etape: etapeDuDossier } : e.lieu ? { etape: { libelle: e.lieu } } : {}),
                        rendezVous: { uid: e.uid, ...(serie ? {} : { cle: e.cle }), titre: e.titre },
                        apres: () => void afficherContenu().catch(erreur),
                      }).catch(erreur),
                  }
                : {}),
            }),
          ),
        ]
      : []),
    ...(avecDeplacementsFiche
      ? [
          sectionRepliable("deplacements", `Déplacements (${lignesDep.length})`, false, (corps, titre) =>
            remplirDeplacementsFiche(d.id, etapeDuDossier, corps, titre, (lignes) => {
              lignesDep = lignes;
              grille?.maj();
            }),
          ),
        ]
      : []),
    sectionRepliable("interlocuteurs", "Interlocuteurs", false, (corps, titre) => remplirInterlocuteurs(d, corps, titre)),
    sectionRepliable("documents", "Documents", false, (corps, titre) => remplirDocuments(d.id, corps, titre)),
    sectionRepliable("liens", "Liens", false, (corps, titre) => remplirLiens(d.id, corps, titre)),
  ];

  // Affichage en tuiles (par défaut) : un résumé par section, la choisie s'ouvre sous la grille.
  const tuiles = ficheEnTuiles();
  const jour = aujourdhuiAAAAMMJJ();
  const aFaire = () => (d.taches ?? []).filter((t) => !t.faiteLe);
  const aTraiter = () => convs.filter((c) => c.etat === "a_traiter").length;
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  grille = tuiles
    ? grilleTuiles(sections, [
        { cle: "notes", titre: "Notes", icone: "crayon", resume: () => texteSansMarques(notes.lire()).split("\n").find((l) => l.trim()) ?? "Aucune note" },
        {
          cle: "rapports", titre: "Rapports", icone: "etincelles",
          resume: () => (d.rapports?.length ? `${d.rapports.length} · dernier le ${jourCourt(d.rapports[0].le)}` : "Aucun rapport"),
        },
        {
          cle: "taches", titre: "Tâches", icone: "coche",
          resume: () => {
            const l = aFaire();
            const prochaine = l.map((t) => t.echeance).filter((e): e is string => !!e).sort()[0];
            return l.length ? `${l.length} à faire${prochaine ? ` · échéance ${jourCourt(prochaine)}` : ""}` : "Rien à faire";
          },
          alerte: () => aFaire().some((t) => !!t.echeance && t.echeance <= jour),
        },
        {
          cle: "conversations", titre: "Conversations", icone: "boite",
          resume: () => {
            if (!convs.length) return "Aucune conversation";
            const n = aTraiter();
            const dernier = convs.map((c) => c.conversation.dernierMail).sort().at(-1);
            return `${convs.length}${n ? ` · ${n} à traiter` : ""}${dernier ? ` · dernier mail ${jourCourt(dernier)}` : ""}`;
          },
          alerte: () => aTraiter() > 0,
        },
        {
          cle: "rendez-vous", titre: "Rendez-vous", icone: "calendrier",
          resume: () => {
            const prochain = (d.rendezVous ?? []).map((r) => r.debut).filter((x) => x.slice(0, 10) >= jour).sort()[0];
            return prochain ? `Prochain : ${jourCourt(prochain)}` : d.rendezVous?.length ? pluriel(d.rendezVous.length, "rendez-vous passé") : "Aucun rendez-vous";
          },
        },
        ...(avecDeplacementsFiche
          ? [{ cle: "deplacements", titre: "Déplacements", icone: "voiture" as const, resume: () => resumeDeplacements(lignesDep).texte, alerte: () => resumeDeplacements(lignesDep).alerte }]
          : []),
        {
          cle: "interlocuteurs", titre: "Interlocuteurs", icone: "personnes",
          resume: () => {
            const retirees = new Set(d.adressesRetirees ?? []);
            const n = new Set(convs.flatMap((c) => (c.conversation.contacts ?? []).map((x) => x.email)).filter((e) => !retirees.has(e))).size;
            return n ? pluriel(n, "personne") : "Les personnes des mails";
          },
        },
        { cle: "documents", titre: "Documents", icone: "trombone", resume: () => "Pièces jointes des mails" },
        { cle: "liens", titre: "Liens", icone: "lien", resume: () => "Liens cités dans les mails" },
      ])
    : null;

  contenu.replaceChildren(
    entete,
    champs,
    ...(tousChamps.length ? [choixDesChamps(d, tousChamps)] : []),
    basculeAffichageFiche(() => void afficherContenu()),
    ...(grille ? [grille.element] : []),
    ...sections,
  );
}

/** Dossier dont la liste « Champs… » est ouverte (elle le reste pendant qu'on coche). */
let choixChampsOuvert: string | null = null;

/** « Champs… » : choisir les champs du domaine affichés dans ce dossier (les valeurs sont gardées). */
function choixDesChamps(d: Dossier, tous: ChampPropre[]): HTMLElement {
  const masques = new Set((d.champsMasques ?? []).filter((id) => tous.some((c) => c.id === id)));
  const details = el("details", "choix-champs");
  details.open = choixChampsOuvert === d.id;
  details.addEventListener("toggle", () => {
    if (details.open) choixChampsOuvert = d.id;
    else if (details.isConnected && choixChampsOuvert === d.id) choixChampsOuvert = null;
  });
  const n = masques.size;
  details.append(el("summary", "", n ? `Champs… · ${n} masqué${n > 1 ? "s" : ""}` : "Champs…"));
  const liste = el("div", "choix-champs-liste");
  for (const c of tous) {
    const l = el("label", "case");
    const b = el("input");
    b.type = "checkbox";
    b.checked = !masques.has(c.id);
    b.addEventListener("change", () => {
      if (b.checked) masques.delete(c.id);
      else masques.add(c.id);
      void (async () => {
        await viderEnAttente(); // une valeur en cours de frappe d'abord
        await enregistrer(d.id, { champsMasques: [...masques] });
        await afficherContenu();
      })().catch(erreur);
    });
    l.append(b, document.createTextNode(c.echeance ? `${c.label} (échéance)` : c.label));
    liste.append(l);
  }
  liste.append(
    el("p", "aide", "Décocher un champ le cache dans ce dossier seulement ; sa valeur est gardée. Une échéance cachée ne remonte plus dans Aujourd'hui."),
  );
  details.append(liste);
  return details;
}

// ---------------------------------------------------------------------------
// Liens : les liens internet des mails d'un dossier (texte propre de chaque mail)
// ---------------------------------------------------------------------------

const CATEGORIES_LIEN: { id: CategorieLien; label: string; icone: NomIcone }[] = [
  { id: "visio", label: "Visio", icone: "visio" },
  { id: "partage", label: "Documents partagés", icone: "nuage" },
  { id: "formulaire", label: "Formulaires", icone: "formulaire" },
  { id: "autre", label: "Autres", icone: "lien" },
];
/** Filtres des liens (gardés d'une fiche à l'autre). */
const filtresLiens = { categorie: "" as CategorieLien | "", signatures: false };

function remplirLiens(dossierId: string, corps: HTMLElement, titre: HTMLElement): void {
  corps.replaceChildren(el("p", "vide", "Recherche des liens dans les mails…"));
  void envoyer<LienDossier[]>({ type: "liensDuDossier", dossierId })
    .then((liens) => {
      titre.textContent = `Liens (${liens.filter((x) => !x.masque).length})`;
      afficherLiens(liens, corps);
    })
    .catch((e) => {
      corps.replaceChildren(messageErreur("Impossible de lire les liens.", e));
      console.error(e);
    });
}

function afficherLiens(liens: LienDossier[], corps: HTMLElement): void {
  if (!liens.length) {
    corps.replaceChildren(el("p", "vide", "Aucun lien dans le texte des mails de ce dossier."));
    return;
  }
  const signatures = liens.filter((x) => x.masque).length;
  const visibles = liens.filter((x) => filtresLiens.signatures || !x.masque);
  if (filtresLiens.categorie && !visibles.some((x) => x.categorie === filtresLiens.categorie)) filtresLiens.categorie = "";
  const affiches = visibles.filter((x) => !filtresLiens.categorie || x.categorie === filtresLiens.categorie);
  const redessiner = () => afficherLiens(liens, corps);

  const filtres = el("div", "docs-filtres");
  filtres.setAttribute("role", "group");
  filtres.setAttribute("aria-label", "Filtrer par catégorie");
  const filtre = (id: CategorieLien | "", label: string, n: number) => {
    const b = el("button", filtresLiens.categorie === id ? "filtre actif" : "filtre", `${label} (${n})`);
    b.setAttribute("aria-pressed", String(filtresLiens.categorie === id));
    b.addEventListener("click", () => {
      filtresLiens.categorie = id;
      redessiner();
    });
    filtres.append(b);
  };
  filtre("", "Tous", visibles.length);
  for (const c of CATEGORIES_LIEN) {
    const n = visibles.filter((x) => x.categorie === c.id).length;
    if (n) filtre(c.id, c.label, n);
  }
  const barre = el("div", "docs-barre");
  barre.append(filtres);

  const ul = el("ul", "docs-liste");
  for (const l of affiches) {
    const li = el("li", `doc lien-${l.categorie}`);
    const ouvrir = el("button", "doc-nom");
    ouvrir.append(icone(CATEGORIES_LIEN.find((c) => c.id === l.categorie)?.icone ?? "lien", 16), el("span", "", l.texte || l.url));
    // Le domaine est rappelé avant le clic : un lien peut annoncer une chose et mener ailleurs.
    ouvrir.title = `Ouvrir dans le navigateur : ${l.url}`;
    ouvrir.addEventListener("click", () => void envoyer({ type: "ouvrirDansNavigateur", url: l.url }).catch(erreur));
    li.append(
      ouvrir,
      el("span", "lien-domaine", l.domaine),
      el("span", "doc-origine", `${l.deMoi ? "Moi" : nomParticipant(l.auteur)} · ${dateCourte(l.date)} · « ${l.sujet || "(sans objet)"} »`),
    );
    if (l.exemplaires > 1) li.append(el("span", "marque", `×${l.exemplaires}`));
    const voir = el("button", "lien petit-lien", "Voir le mail");
    voir.title = "Ouvrir le mail d'origine dans un nouvel onglet";
    voir.addEventListener("click", async () => {
      const ok = await envoyer<boolean>({ type: "ouvrirMail", headerMessageId: l.headerMessageId });
      if (!ok) voir.textContent = "Mail introuvable";
    });
    li.append(voir);
    ul.append(li);
  }
  const elements: HTMLElement[] = [barre, affiches.length ? ul : el("p", "vide", "Aucun lien dans cette catégorie.")];
  if (signatures) {
    const lab = el("label", "docs-accessoires");
    const coche = el("input");
    coche.type = "checkbox";
    coche.checked = filtresLiens.signatures;
    coche.addEventListener("change", () => {
      filtresLiens.signatures = coche.checked;
      redessiner();
    });
    lab.append(
      coche,
      document.createTextNode(` Afficher aussi les liens des signatures (envoyés par la même personne dans au moins 3 mails) (${signatures})`),
    );
    elements.push(lab);
  }
  corps.replaceChildren(...elements);
}

// ---------------------------------------------------------------------------
// Mise à jour de l'onglet à l'arrivée d'un mail (avis de l'arrière-plan) et bouton « Actualiser »
// ---------------------------------------------------------------------------

/** Section « Conversations » de la fiche affichée : mise à jour seule, sans redessiner la fiche. */
let conversationsFiche: {
  dossierId: string;
  convs: LigneConversation[];
  titre: HTMLElement;
  corps: HTMLElement;
  signature: string;
} | null = null;

function signatureConversations(convs: LigneConversation[]): string {
  return convs.map((l) => `${l.id}:${l.etat}:${l.conversation.dernierMail}`).join("|");
}

function remplirConversationsFiche(): void {
  const f = conversationsFiche;
  if (!f) return;
  f.titre.textContent = `Conversations (${f.convs.length})`;
  f.corps.replaceChildren(
    listeFiltrable(`fiche:${f.dossierId}`, f.convs, {
      dossier: false,
      vide: "Aucune conversation rattachée. Ouvrez un mail et cliquez sur « Rattacher à un dossier ».",
    }),
  );
}

let minuteurRafraichir: number | undefined;

/** Plusieurs mails arrivent souvent d'un coup : une seule mise à jour, un peu après. */
function rafraichirBientot(delai = 1500): void {
  clearTimeout(minuteurRafraichir);
  minuteurRafraichir = window.setTimeout(() => void rafraichirVue().catch(erreur), delai);
}

/**
 * Met à jour la vue affichée sans perdre ce qui est en cours : fils dépliés et cases cochées
 * (gardés d'un affichage à l'autre), défilement. Pendant une saisie ou une fenêtre ouverte, on
 * réessaie plus tard. La fiche d'un dossier ne met à jour que ses conversations.
 */
async function rafraichirVue(): Promise<void> {
  // Onglet caché : il se rechargera de lui-même en redevenant visible.
  if (document.visibilityState !== "visible") return;
  const actif = document.activeElement;
  const saisie = !!actif && contenu.contains(actif) && actif.matches("input, textarea, select");
  // Mail ouvert pour lecture : redessiner le refermerait.
  const lecture = !!contenu.querySelector(".fil-contenu:not([hidden])");
  if (document.querySelector("dialog[open]") || saisie || lecture) return rafraichirBientot(5000);
  const y = window.scrollY;
  if (donnees.domaines.length && selection !== ACCUEIL) {
    await chargerAClasser();
    afficherArbre();
    majInfoAClasser();
  }
  if (selection === A_CLASSER) afficherAClasser();
  else if (selection === "aujourdhui") await afficherContenu();
  else if (selection.startsWith(DOMAINE)) {
    // Description en cours de modification : on n'y touche pas.
    if (contenu.querySelector(".editeur-md.en-edition")) return rafraichirBientot(5000);
    await afficherContenu();
  } else if (conversationsFiche && selection === conversationsFiche.dossierId && conversationsFiche.corps.isConnected) {
    const convs = await envoyer<LigneConversation[]>({ type: "conversationsDuDossier", dossierId: selection });
    const signature = signatureConversations(convs);
    if (signature === conversationsFiche.signature) return;
    Object.assign(conversationsFiche, { convs, signature });
    remplirConversationsFiche();
  } else return;
  window.scrollTo(0, y);
}

async function actualiser(bouton: HTMLButtonElement): Promise<void> {
  bouton.disabled = true;
  try {
    await viderEnAttente();
    await envoyer({ type: "viderCaches" });
    vueAClasser = null;
    await charger();
  } finally {
    bouton.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Sections pliables de la fiche (état retenu pour toutes les fiches)
// ---------------------------------------------------------------------------

const CLE_SECTIONS = "argos.sectionsFiche";
/** Affichage de la fiche : « tuiles » (par défaut) ou « liste » (sections repliables les unes sous les autres). */
const CLE_AFFICHAGE_FICHE = "argos.ficheAffichage";
/** En tuiles : la section ouverte (une seule), gardée d'une fiche à l'autre. */
const CLE_TUILE_FICHE = "argos.ficheTuile";

function ficheEnTuiles(): boolean {
  return localStorage.getItem(CLE_AFFICHAGE_FICHE) !== "liste";
}

/** Une tuile de la fiche : résumé d'une section, qui l'ouvre en grand sous la grille. */
interface TuileFiche {
  cle: string;
  titre: string;
  icone: NomIcone;
  resume: () => string;
  /** Quelque chose attend (à traiter, en retard) : tuile marquée. */
  alerte?: () => boolean;
  /** Rien dedans : tuile grisée (gardée à sa place). */
  vide?: () => boolean;
  /** Règle de la section, en infobulle de la tuile. */
  aide?: string;
}

/**
 * Grille des tuiles (affichage « tuiles » de la fiche). Les sections restent les mêmes éléments
 * (`sectionRepliable`) : seule la choisie est montrée, ouverte, sous la grille. `maj` recalcule
 * les résumés et suit les sections cachées (ex. Rapports sans assistant).
 */
function grilleTuiles(
  sections: HTMLElement[],
  tuiles: TuileFiche[],
  cleTuile = CLE_TUILE_FICHE,
  libelle = "Sections du dossier",
): { element: HTMLElement; maj: () => void; choisir: (cle: string | null) => void } {
  const grille = el("div", "tuiles-fiche");
  grille.setAttribute("role", "group");
  grille.setAttribute("aria-label", libelle);
  const parCle = new Map(sections.map((x) => [x.dataset.section ?? "", x as HTMLDetailsElement]));
  const boutons = new Map<string, { b: HTMLButtonElement; resume: HTMLElement; t: TuileFiche }>();
  for (const t of tuiles) {
    if (!parCle.has(t.cle)) continue;
    const b = el("button", "tuile-fiche");
    b.type = "button";
    const tete = el("span", "tuile-titre");
    tete.append(icone(t.icone, 16), el("span", "", t.titre));
    const resume = el("span", "tuile-resume");
    b.append(tete, resume);
    if (t.aide) b.title = t.aide;
    b.addEventListener("click", () => choisirTuile(localStorage.getItem(cleTuile) === t.cle ? null : t.cle));
    boutons.set(t.cle, { b, resume, t });
    grille.append(b);
  }
  const choisirTuile = (cle: string | null) => {
    // "" : aucune section choisie (absent : celle par défaut, s'il y en a une).
    localStorage.setItem(cleTuile, cle ?? "");
    for (const [c, sec] of parCle) {
      const choisie = c === cle;
      sec.classList.toggle("hors-tuile", !choisie);
      if (sec.open !== choisie) sec.open = choisie;
    }
    maj();
    if (cle) parCle.get(cle)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const maj = () => {
    const choisie = localStorage.getItem(cleTuile);
    for (const [c, { b, resume, t }] of boutons) {
      b.hidden = !!parCle.get(c)?.hidden;
      b.classList.toggle("choisie", c === choisie);
      b.setAttribute("aria-pressed", String(c === choisie));
      b.classList.toggle("alerte", !!t.alerte?.());
      b.classList.toggle("vide", !!t.vide?.());
      resume.textContent = t.resume();
    }
  };
  // Une section repliée par son titre (ou cachée) libère sa tuile.
  for (const sec of parCle.values()) {
    sec.classList.toggle("hors-tuile", localStorage.getItem(cleTuile) !== sec.dataset.section);
    sec.addEventListener("argos-tuile", () => {
      sec.classList.add("hors-tuile");
      maj();
    });
  }
  maj();
  return { element: grille, maj, choisir: choisirTuile };
}

/** Bascule Tuiles / Liste de la fiche (le choix vaut pour toutes les fiches). */
function basculeAffichageFiche(redessiner: () => void, cle = CLE_AFFICHAGE_FICHE, libelle = "Affichage de la fiche"): HTMLElement {
  const bascule = el("div", "segments affichage-fiche");
  bascule.setAttribute("role", "group");
  bascule.setAttribute("aria-label", libelle);
  const actuel = localStorage.getItem(cle) !== "liste" ? "tuiles" : "liste";
  for (const [id, libelle, ic] of [["tuiles", "Tuiles", "tuiles"], ["liste", "Liste", "liste"]] as const) {
    const b = avecIcone(el("button", id === actuel ? "segment actif" : "segment", libelle), ic, 14);
    b.type = "button";
    b.setAttribute("aria-pressed", String(id === actuel));
    b.addEventListener("click", () => {
      if (id === actuel) return;
      localStorage.setItem(cle, id);
      redessiner();
    });
    bascule.append(b);
  }
  return bascule;
}

const JOUR_COURT: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
function jourCourt(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("fr-FR", JOUR_COURT);
}
function aujourdhuiAAAAMMJJ(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

function lireSections(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(CLE_SECTIONS) ?? "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

/**
 * Section pliable : son contenu n'est préparé qu'à la première ouverture (les interlocuteurs et
 * les documents demandent de relire les mails). `remplir` reçoit le corps et le titre (h2).
 */
function sectionRepliable(
  cle: string,
  titre: string,
  ouverteParDefaut: boolean,
  remplir: (corps: HTMLElement, titre: HTMLElement) => void,
): HTMLElement {
  const details = el("details", "section-fiche");
  details.dataset.section = cle;
  const resume = el("summary");
  const h2 = el("h2", "", titre);
  resume.append(h2);
  const corps = el("div", "section-corps");
  details.append(resume, corps);
  let rempli = false;
  const remplirUneFois = () => {
    if (rempli) return;
    rempli = true;
    remplir(corps, h2);
  };
  // Les notes se remplissent tout de suite (aperçu dans le titre, même repliées).
  if (cle === "notes") remplirUneFois();
  // En tuiles : seule la section choisie est ouverte (et visible) ; l'état de la liste n'est pas touché.
  const tuiles = ficheEnTuiles();
  details.open = tuiles ? localStorage.getItem(CLE_TUILE_FICHE) === cle : (lireSections()[cle] ?? ouverteParDefaut);
  if (details.open) remplirUneFois();
  details.addEventListener("toggle", () => {
    if (details.open) remplirUneFois();
    if (tuiles) {
      // Repliée par son titre : la tuile n'est plus choisie.
      if (!details.open && localStorage.getItem(CLE_TUILE_FICHE) === cle) {
        localStorage.removeItem(CLE_TUILE_FICHE);
        details.dispatchEvent(new Event("argos-tuile", { bubbles: true }));
      }
      return;
    }
    localStorage.setItem(CLE_SECTIONS, JSON.stringify({ ...lireSections(), [cle]: details.open }));
  });
  return details;
}

// ---------------------------------------------------------------------------
// Documents : les pièces jointes des conversations d'un dossier
// ---------------------------------------------------------------------------

const GENRES: { id: GenreDocument; label: string; icone: NomIcone }[] = [
  { id: "pdf", label: "PDF", icone: "fichierTexte" },
  { id: "image", label: "Images", icone: "image" },
  { id: "texte", label: "Textes", icone: "fichierTexte" },
  { id: "tableur", label: "Tableurs", icone: "tableur" },
  { id: "presentation", label: "Présentations", icone: "presentation" },
  { id: "archive", label: "Archives", icone: "archive" },
  { id: "autre", label: "Autres", icone: "fichier" },
];
const CLE_VUE_DOCS = "argos.vueDocuments";
/** Filtres des documents (gardés d'une fiche à l'autre). */
const filtresDocs = { genre: "" as GenreDocument | "", accessoires: false };
/** Adresses des miniatures (libérées au prochain affichage). */
let miniatures: string[] = [];
/** Au-delà, pas de miniature (lecture du fichier trop lourde). */
const TAILLE_MAX_MINIATURE = 8 * 1024 * 1024;

function extension(nom: string): string {
  const e = nom.split(".").pop() ?? "";
  return e !== nom && e.length <= 5 ? e.toUpperCase() : "";
}

function remplirDocuments(dossierId: string, corps: HTMLElement, titre: HTMLElement): void {
  corps.replaceChildren(el("p", "vide", "Recherche des pièces jointes dans les mails…"));
  void envoyer<DocumentDossier[]>({ type: "documentsDuDossier", dossierId })
    .then((docs) => {
      titre.textContent = `Documents (${docs.filter((x) => !x.masque).length})`;
      afficherDocuments(docs, corps);
    })
    .catch((e) => {
      corps.replaceChildren(messageErreur("Impossible de lire les pièces jointes.", e));
      console.error(e);
    });
}

function afficherDocuments(docs: DocumentDossier[], corps: HTMLElement): void {
  for (const u of miniatures) URL.revokeObjectURL(u);
  miniatures = [];
  const vue = localStorage.getItem(CLE_VUE_DOCS) === "liste" ? "liste" : "tuiles";
  const accessoires = docs.filter((x) => x.masque).length;
  const visibles = docs.filter((x) => filtresDocs.accessoires || !x.masque);
  if (filtresDocs.genre && !visibles.some((x) => x.genre === filtresDocs.genre)) filtresDocs.genre = "";
  const affiches = visibles.filter((x) => !filtresDocs.genre || x.genre === filtresDocs.genre);
  const redessiner = () => afficherDocuments(docs, corps);

  if (!docs.length) {
    corps.replaceChildren(el("p", "vide", "Aucune pièce jointe dans les mails de ce dossier."));
    return;
  }

  // Filtres par genre (seulement ceux présents), bascule liste / tuiles.
  const barre = el("div", "docs-barre");
  const filtres = el("div", "docs-filtres");
  filtres.setAttribute("role", "group");
  filtres.setAttribute("aria-label", "Filtrer par type");
  const filtre = (id: GenreDocument | "", label: string, n: number) => {
    const b = el("button", filtresDocs.genre === id ? "filtre actif" : "filtre", `${label} (${n})`);
    b.setAttribute("aria-pressed", String(filtresDocs.genre === id));
    b.addEventListener("click", () => {
      filtresDocs.genre = id;
      redessiner();
    });
    filtres.append(b);
  };
  filtre("", "Tous", visibles.length);
  for (const g of GENRES) {
    const n = visibles.filter((x) => x.genre === g.id).length;
    if (n) filtre(g.id, g.label, n);
  }
  const bascule = el("div", "segments");
  for (const [id, libelle, ic] of [["tuiles", "Tuiles", "tuiles"], ["liste", "Liste", "liste"]] as const) {
    const b = avecIcone(el("button", id === vue ? "segment actif" : "segment", libelle), ic, 14);
    b.setAttribute("aria-pressed", String(id === vue));
    b.addEventListener("click", () => {
      localStorage.setItem(CLE_VUE_DOCS, id);
      redessiner();
    });
    bascule.append(b);
  }
  barre.append(filtres, bascule);
  const elements: HTMLElement[] = [barre];

  if (vue === "liste") {
    const ul = el("ul", "docs-liste");
    for (const doc of affiches) ul.append(ligneDocument(doc));
    elements.push(ul);
  } else {
    const grille = el("div", "docs-tuiles");
    for (const doc of affiches) grille.append(tuileDocument(doc));
    elements.push(grille);
  }

  if (accessoires) {
    const lab = el("label", "docs-accessoires");
    const coche = el("input");
    coche.type = "checkbox";
    coche.checked = filtresDocs.accessoires;
    coche.addEventListener("change", () => {
      filtresDocs.accessoires = coche.checked;
      redessiner();
    });
    lab.append(coche, document.createTextNode(` Afficher aussi les images des signatures, invitations et cartes de visite (${accessoires})`));
    elements.push(lab);
  }
  corps.replaceChildren(...elements);
}

function iconeGenre(g: GenreDocument): NomIcone {
  return GENRES.find((x) => x.id === g)?.icone ?? "fichier";
}

async function ouvrirDocument(doc: DocumentDossier, ou: HTMLElement): Promise<void> {
  const ok = await envoyer<boolean>({ type: "ouvrirDocument", headerMessageId: doc.headerMessageId, partName: doc.partName });
  if (!ok && !ou.querySelector(".conv-erreur")) ou.append(el("span", "conv-erreur", " Mail introuvable dans Thunderbird."));
}

/** « Mme Durand · 3 déc. · « Visite du 12 décembre » » */
function origineDocument(doc: DocumentDossier): string {
  return `${doc.deMoi ? "Moi" : nomParticipant(doc.auteur)} · ${dateCourte(doc.date)} · « ${doc.sujet || "(sans objet)"} »`;
}

function lienVoirMail(doc: DocumentDossier): HTMLButtonElement {
  const b = el("button", "lien petit-lien", "Voir le mail");
  b.title = "Ouvrir le mail d'origine dans un nouvel onglet";
  b.addEventListener("click", async () => {
    const ok = await envoyer<boolean>({ type: "ouvrirMail", headerMessageId: doc.headerMessageId });
    if (!ok) b.textContent = "Mail introuvable";
  });
  return b;
}

function ligneDocument(doc: DocumentDossier): HTMLElement {
  const li = el("li", `doc genre-${doc.genre}`);
  const ouvrir = el("button", "doc-nom");
  ouvrir.append(icone(iconeGenre(doc.genre), 16), el("span", "", doc.nom));
  ouvrir.title = "Ouvrir (comme dans Thunderbird)";
  ouvrir.addEventListener("click", () => void ouvrirDocument(doc, li).catch(erreur));
  li.append(
    ouvrir,
    el("span", "doc-taille", taille(doc.taille)),
    el("span", "doc-origine", origineDocument(doc)),
  );
  if (doc.exemplaires > 1) li.append(el("span", "marque", `×${doc.exemplaires}`));
  li.append(lienVoirMail(doc));
  return li;
}

function tuileDocument(doc: DocumentDossier): HTMLElement {
  const tuile = el("div", `doc-tuile genre-${doc.genre}`);
  const ouvrir = el("button", "doc-tuile-ouvrir");
  ouvrir.title = `${doc.nom}\n${origineDocument(doc)}${doc.exemplaires > 1 ? `\n${doc.exemplaires} exemplaires dans le dossier` : ""}`;
  const vignette = el("span", "doc-vignette");
  vignette.append(icone(iconeGenre(doc.genre), 32));
  const ext = extension(doc.nom);
  if (ext) vignette.append(el("span", "doc-ext", ext));
  if (doc.genre === "image" && doc.taille <= TAILLE_MAX_MINIATURE) void miniature(doc, vignette);
  ouvrir.append(vignette, el("span", "doc-tuile-nom", doc.nom), el("span", "doc-tuile-info", `${taille(doc.taille)} · ${dateCourte(doc.date)}`));
  ouvrir.addEventListener("click", () => void ouvrirDocument(doc, tuile).catch(erreur));
  const pied = el("div", "doc-tuile-pied");
  if (doc.exemplaires > 1) pied.append(el("span", "marque", `×${doc.exemplaires}`));
  pied.append(lienVoirMail(doc));
  tuile.append(ouvrir, pied);
  return tuile;
}

/** Miniature d'une image : lue dans Thunderbird (rien ne sort de l'ordinateur). */
async function miniature(doc: DocumentDossier, vignette: HTMLElement): Promise<void> {
  try {
    const fichier: File = await messenger.messages.getAttachmentFile(doc.messageId, doc.partName);
    const url = URL.createObjectURL(fichier);
    miniatures.push(url);
    const img = el("img", "doc-miniature");
    img.alt = "";
    img.src = url;
    vignette.replaceChildren(img);
  } catch (e) {
    console.debug("Argos : miniature impossible", doc.nom, e);
  }
}

// ---------------------------------------------------------------------------
// Établissements de l'académie (annuaire de l'éducation) et carte
// ---------------------------------------------------------------------------

/** Mêmes champs que carte.PointCarte (le module carte est chargé à la demande). */
interface PointCarteLocal {
  id: string;
  nom: string;
  detail?: string;
  lat: number;
  lon: number;
  couleur?: string;
}

function definirEtablissements(liste: ListeEtablissements): void {
  etablissements = liste.etablissements;
  etablissementsMajLe = liste.majLe;
  etabParUai = new Map(etablissements.map((e) => [e.uai, e]));
  uaiParLibelle = new Map(etablissements.map((e) => [libelleEtablissement(e), e.uai]));
  majListeEtablissements();
}

/** Tout ce sur quoi la recherche porte, sans accents, en minuscules. */
function texteEtablissement(e: Etablissement): string {
  return sansAccents(`${e.nom} ${e.commune} ${e.uai} ${e.type} ${e.nature} ${e.codePostal} ${e.departement}`);
}

function sansAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Monte une carte dans `zone` (bibliothèque chargée à la demande). Si WebGL manque
 * (accélération graphique coupée), un message remplace la carte : le reste de la page marche.
 */
async function monterCarte(
  zone: HTMLElement,
  points: PointCarteLocal[],
  opts: { regrouper: boolean; surClic?: (id: string) => void; zoomMax?: number },
): Promise<{ afficher(points: PointCarteLocal[], cadrer?: boolean): void } | null> {
  const monTour = tour;
  try {
    const { creerCarte } = await import("./carte");
    if (monTour !== tour || !zone.isConnected) return null;
    const carte = creerCarte(zone, opts);
    if (!carte) {
      zone.replaceChildren(el("p", "vide", "Carte indisponible : l'accélération graphique (WebGL) est désactivée dans Thunderbird."));
      zone.classList.add("sans-carte");
      return null;
    }
    carteActive = carte;
    carte.afficher(points);
    return carte;
  } catch (e) {
    zone.replaceChildren(messageErreur("Carte indisponible.", e));
    console.error(e);
    return null;
  }
}

/** Couleur d'un point selon le type d'établissement. */
function couleurEtablissement(e: Etablissement): string {
  if (e.type === "Collège") return "#1d6fd8";
  if (e.type === "Lycée") return "#c2410c";
  if (e.type === "EREA") return "#7c3aed";
  return "#4b5563"; // services, CIO
}

/** Filtres de la page Établissements (gardés d'un affichage à l'autre). */
const filtresEtabs = { texte: "", type: "", departement: "", statut: "", sections: false };

/** Affichage de la page Établissements, retenu dans ce Thunderbird (préférence locale). */
type VueEtabs = "les-deux" | "liste" | "carte";
const CLE_VUE_ETABS = "argos.vueEtablissements";
function lireVueEtabs(): VueEtabs {
  try {
    const v = localStorage.getItem(CLE_VUE_ETABS);
    return v === "liste" || v === "carte" ? v : "les-deux";
  } catch {
    return "les-deux";
  }
}
function ecrireVueEtabs(v: VueEtabs): void {
  try {
    localStorage.setItem(CLE_VUE_ETABS, v);
  } catch {
    /* préférence non retenue : sans gravité */
  }
}

async function mettreAJourEtablissements(bouton: HTMLButtonElement): Promise<void> {
  bouton.disabled = true;
  bouton.textContent = "Téléchargement…";
  try {
    definirEtablissements(await envoyer<ListeEtablissements>({ type: "mettreAJourEtablissements" }));
    await afficherContenu();
  } catch (e) {
    bouton.disabled = false;
    bouton.textContent = "Réessayer";
    await alerte(e instanceof Error ? e.message : String(e), "Mise à jour impossible");
  }
}

/** Page « Établissements » : recherche et filtres, liste et carte côte à côte. */
function afficherEtablissements(): void {
  const entete = el("div", "entete");
  const ligneTitre = el("div", "ligne-titre");
  const maj = el("button", "secondaire petit", etablissements.length ? "Mettre à jour" : "Télécharger la liste");
  maj.addEventListener("click", () => void mettreAJourEtablissements(maj));
  // Afficher la liste, la carte, ou les deux.
  const vue = lireVueEtabs();
  const choixVue = el("div", "segments");
  choixVue.setAttribute("role", "group");
  choixVue.setAttribute("aria-label", "Affichage");
  for (const [id, libelle] of [
    ["les-deux", "Liste et carte"],
    ["liste", "Liste"],
    ["carte", "Carte"],
  ] as const) {
    const b = el("button", id === vue ? "segment actif" : "segment", libelle);
    b.setAttribute("aria-pressed", String(id === vue));
    b.addEventListener("click", () => {
      if (id === vue) return;
      ecrireVueEtabs(id);
      void afficherContenu().catch(erreur);
    });
    choixVue.append(b);
  }
  ligneTitre.append(el("h1", "", "Établissements"), choixVue, maj);
  const source = el(
    "p",
    "aide",
    `Académie d'Orléans-Tours, second degré et services — Annuaire de l'éducation (data.education.gouv.fr, Licence Ouverte)` +
      (etablissementsMajLe ? `, liste du ${new Date(etablissementsMajLe).toLocaleDateString("fr-FR")}.` : "."),
  );
  entete.append(ligneTitre, source);

  if (!etablissements.length) {
    contenu.replaceChildren(
      entete,
      el("p", "vide", "La liste n'a pas encore été téléchargée (elle l'est au démarrage, si le réseau le permet)."),
    );
    return;
  }

  // Filtres
  const filtres = el("div", "filtres");
  const recherche = el("input");
  recherche.type = "search";
  recherche.placeholder = "Nom, commune, UAI…";
  recherche.setAttribute("aria-label", "Rechercher un établissement");
  recherche.value = filtresEtabs.texte;
  const choixDe = (libelle: string, valeurs: string[], courant: string) => {
    const s = el("select");
    s.setAttribute("aria-label", libelle);
    s.append(new Option(libelle, ""), ...valeurs.map((v) => new Option(v, v)));
    s.value = courant;
    return s;
  };
  const unique = (f: (e: Etablissement) => string) =>
    [...new Set(etablissements.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const type = choixDe("Tous les types", unique((e) => e.type), filtresEtabs.type);
  const departement = choixDe("Tous les départements", unique((e) => e.departement), filtresEtabs.departement);
  const statut = choixDe("Public et privé", unique((e) => e.statut), filtresEtabs.statut);
  const sections = el("input");
  sections.type = "checkbox";
  sections.checked = filtresEtabs.sections;
  const labSections = el("label", "case");
  labSections.title = "SEGPA, sections d'enseignement professionnel ou général rattachées à un collège ou un lycée";
  labSections.append(sections, document.createTextNode(" Afficher les sections (SEGPA, SEP, SGT)"));
  filtres.append(recherche, type, departement, statut, labSections);

  const compteur = el("p", "aide");
  const grille = el("div", `etabs-grille vue-${vue}`);
  const zoneListe = el("div", "etabs-liste");
  const zoneCarte = el("div", "carte grande");
  if (vue !== "carte") grille.append(zoneListe);
  if (vue !== "liste") grille.append(zoneCarte);

  const visibles = (): Etablissement[] => {
    const t = sansAccents(filtresEtabs.texte.trim());
    return etablissements
      .filter(
        (e) =>
          (filtresEtabs.sections || !e.section) &&
          (!filtresEtabs.type || e.type === filtresEtabs.type) &&
          (!filtresEtabs.departement || e.departement === filtresEtabs.departement) &&
          (!filtresEtabs.statut || e.statut === filtresEtabs.statut) &&
          (!t || texteEtablissement(e).includes(t)),
      )
      .sort((a, b) => a.commune.localeCompare(b.commune, "fr") || a.nom.localeCompare(b.nom, "fr"));
  };
  const points = (liste: Etablissement[]): PointCarteLocal[] =>
    liste
      .filter((e) => e.lat != null && e.lon != null)
      .map((e) => ({ id: e.uai, nom: e.nom, detail: `${e.commune} — ${e.type}`, lat: e.lat!, lon: e.lon!, couleur: couleurEtablissement(e) }));

  let carte: { afficher(points: PointCarteLocal[], cadrer?: boolean): void } | null = null;
  const MAX_LIGNES = 200;
  const remplir = () => {
    const liste = visibles();
    carte?.afficher(points(liste));
    compteur.textContent =
      liste.length > MAX_LIGNES && vue !== "carte"
        ? `${liste.length} établissements (les ${MAX_LIGNES} premiers listés : affinez la recherche)`
        : `${liste.length} établissement(s)`;
    if (!liste.length) {
      zoneListe.replaceChildren(el("p", "vide", "Aucun établissement ne correspond."));
      return;
    }
    const table = el("table", "resume");
    const tete = el("tr");
    for (const t of ["Établissement", "Commune", "Type"]) tete.append(el("th", "", t));
    table.append(el("thead"), el("tbody"));
    table.tHead!.append(tete);
    for (const e of liste.slice(0, MAX_LIGNES)) {
      const tr = el("tr");
      const nom = el("button", "lien", e.nom);
      nom.title = e.uai;
      nom.addEventListener("click", () => choisir(ETAB + e.uai));
      const td = el("td");
      td.append(nom);
      if (e.educationPrioritaire) td.append(el("span", "noeud-etat", e.educationPrioritaire));
      tr.append(td, el("td", "", e.commune), el("td", "", e.statut === "Privé" ? `${e.type} (privé)` : e.type));
      table.tBodies[0].append(tr);
    }
    zoneListe.replaceChildren(table);
  };

  let minuteur: number | undefined;
  recherche.addEventListener("input", () => {
    filtresEtabs.texte = recherche.value;
    clearTimeout(minuteur);
    minuteur = window.setTimeout(remplir, 200);
  });
  for (const [s, cle] of [
    [type, "type"],
    [departement, "departement"],
    [statut, "statut"],
  ] as const) {
    s.addEventListener("change", () => {
      filtresEtabs[cle] = s.value;
      remplir();
    });
  }
  sections.addEventListener("change", () => {
    filtresEtabs.sections = sections.checked;
    remplir();
  });

  contenu.replaceChildren(entete, filtres, compteur, grille);
  remplir();
  // Carte masquée : on ne la crée pas (pas de tuiles chargées).
  if (vue !== "liste") {
    void monterCarte(zoneCarte, points(visibles()), { regrouper: true, surClic: (uai) => choisir(ETAB + uai) }).then((c) => {
      carte = c;
    });
  }
}

/** Lien qui ouvre une adresse web dans le navigateur (OpenStreetMap, site, ONISEP). */
function lienNavigateur(libelle: string, url: string): HTMLButtonElement {
  const b = el("button", "secondaire petit", libelle);
  b.addEventListener("click", () => void envoyer({ type: "ouvrirDansNavigateur", url }).catch(erreur));
  return b;
}

/** Fiche d'un établissement : coordonnées, caractéristiques, carte, liens avec Argos. */
function afficherEtablissement(f: FicheEtablissement): void {
  const e = f.etablissement;
  const entete = el("div", "entete");
  const retour = boutonRetour(ETABLISSEMENTS);
  const sur = el("div", "surtitre", `${e.type}${e.statut ? ` ${e.statut.toLowerCase()}` : ""} — ${e.nature.toLowerCase()}`);
  sur.style.color = couleurEtablissement(e);
  entete.append(retour, sur, el("h1", "", e.nom), el("p", "aide", `UAI ${e.uai}`));

  const infos = el("div", "champs");
  const info = (libelle: string, valeur: string | HTMLElement) => {
    const bloc = el("div", "champ");
    const v = el("div", "valeur");
    if (typeof valeur === "string") v.textContent = valeur || "—";
    else v.append(valeur);
    bloc.append(el("div", "libelle", libelle), v);
    infos.append(bloc);
  };
  info("Adresse", [e.adresse, `${e.codePostal} ${e.commune}`].filter((x) => x.trim()).join(", "));
  info("Département", e.departement);
  if (e.mail) {
    const a = el("a", "", e.mail);
    a.href = `mailto:${e.mail}`;
    info("Mail", a);
  } else {
    info("Mail", "");
  }
  info("Téléphone", e.telephone.replace(/(\d{2})(?=\d)/g, "$1 "));
  info("Bassin", e.bassin);
  info("Éducation prioritaire", e.educationPrioritaire || "Non");
  if (e.caracteristiques.length) info("Caractéristiques", e.caracteristiques.join(", "));

  const liens = el("div", "boutons");
  if (e.lat != null && e.lon != null) {
    liens.append(lienNavigateur("Voir sur OpenStreetMap", `https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lon}#map=17/${e.lat}/${e.lon}`));
  }
  if (e.web) liens.append(lienNavigateur("Site web", /^https?:\/\//i.test(e.web) ? e.web : `https://${e.web}`));
  if (/^https?:\/\//i.test(e.onisep)) liens.append(lienNavigateur("Fiche ONISEP", e.onisep));

  const zoneCarte = el("div", "carte");
  if (e.lat != null && e.lon != null) {
    void monterCarte(zoneCarte, [{ id: e.uai, nom: e.nom, detail: e.commune, lat: e.lat, lon: e.lon, couleur: couleurEtablissement(e) }], {
      regrouper: false,
      zoomMax: 14,
    });
  } else {
    zoneCarte.replaceChildren(el("p", "vide", "Position inconnue dans l'annuaire."));
    zoneCarte.classList.add("sans-carte");
  }

  // Liens avec Argos
  const personnes = el("ul", "liste-dossiers");
  for (const c of f.contacts) {
    const li = el("li");
    li.append(lienContact(c));
    const roles = c.roles.filter((r) => r.uai === e.uai).map((r) => r.fonction).filter(Boolean).join(", ");
    li.append(el("span", "aide", roles || (uaiDeAdresse(c.email) === e.uai ? "adresse de l'établissement" : "")));
    personnes.append(li);
  }
  const dossiers = el("ul", "liste-dossiers");
  for (const d of f.dossiers) {
    const dom = donnees.domaines.find((x) => x.id === d.domaineId);
    const li = el("li");
    const p = marqueDomaine(dom);
    const b = el("button", "lien", d.nom);
    b.addEventListener("click", () => choisir(d.id));
    li.append(p, b, el("span", "aide", dom ? ` ${dom.nom}` : ""));
    dossiers.append(li);
  }

  contenu.replaceChildren(
    entete,
    infos,
    liens,
    zoneCarte,
    el("h2", "", `Dossiers Argos (${f.dossiers.length})`),
    f.dossiers.length ? dossiers : el("p", "vide", "Aucun dossier ne désigne cet établissement (champ « Établissement » des dossiers)."),
    el("h2", "", `Personnes (${f.contacts.length})`),
    f.contacts.length ? personnes : el("p", "vide", "Aucune personne de l'annuaire n'y a de rôle."),
  );
}

// ---------------------------------------------------------------------------
// Annuaire
// ---------------------------------------------------------------------------

function nomComplet(c: Contact): string {
  const personne = [c.prenom, c.nom].filter(Boolean).join(" ");
  if (personne) return personne;
  // Adresse d'un établissement de l'académie : son nom officiel.
  const uai = uaiDeAdresse(c.email);
  const e = uai ? etabParUai.get(uai) : undefined;
  return e ? `${e.nom} (${e.commune})` : c.nomAffiche || c.email;
}

function texteRoles(c: Contact): string {
  return c.roles.map((r) => [r.fonction, r.lieu].filter(Boolean).join(", ")).join(" · ");
}

/** Tout ce sur quoi la recherche porte, en minuscules. */
function texteContact(c: Contact): string {
  return `${nomComplet(c)} ${c.nomAffiche} ${c.email} ${texteRoles(c)} ${c.telephone}`.toLowerCase();
}

/** Lien vers la fiche d'une personne. */
function lienContact(c: Contact): HTMLButtonElement {
  const b = el("button", "lien", nomComplet(c));
  b.title = c.email;
  b.addEventListener("click", () => choisir(CONTACT + c.email));
  return b;
}

/** Section « Interlocuteurs » de la fiche d'un dossier, remplie dès que la collecte est faite. */
function remplirInterlocuteurs(d: Dossier, bloc: HTMLElement, titre: HTMLElement): void {
  const monTour = tour;
  bloc.replaceChildren(el("p", "vide", "Recherche des adresses dans les mails…"));
  void envoyer<ProtagonistesDuDossier>({ type: "protagonistesDuDossier", dossierId: d.id })
    .then((res) => {
      if (monTour !== tour) return;
      titre.textContent = `Interlocuteurs (${res.protagonistes.length})`;
      const elements: HTMLElement[] = [];
      // Adresses d'établissement (ce.UAI@…) : une ligne chacune au-dessus des personnes.
      for (const x of res.etablissements) {
        const p = el("p", "etab-interlocuteur");
        const e = etabParUai.get(x.uai);
        p.append(icone("batiment", 14), document.createTextNode(" Établissement : "));
        if (e) {
          const lien = el("button", "lien", `${e.nom} (${e.commune})`);
          lien.addEventListener("click", () => choisir(ETAB + x.uai));
          p.append(lien);
        } else p.append(document.createTextNode(x.uai));
        p.append(el("span", "aide", ` · ${x.contact.email} · ${x.mails} mail${x.mails > 1 ? "s" : ""} · dernier le ${dateCourte(x.dernier)}`));
        elements.push(p);
      }
      if (!res.protagonistes.length) {
        elements.push(el("p", "vide", "Aucune adresse repérée (les diffusions larges et vos propres adresses ne comptent pas)."));
      } else {
        const table = el("table", "resume");
        const tete = el("tr");
        for (const t of ["Personne", "Rôles", "E-mail", "Téléphone", "Mails", "Dernier", ""]) tete.append(el("th", t === "Mails" ? "nombre" : "", t));
        table.append(el("thead"), el("tbody"));
        table.tHead!.append(tete);
        for (const p of res.protagonistes) {
          const tr = el("tr");
          const tdNom = el("td");
          tdNom.append(lienContact(p.contact));
          const retirer = avecIcone(el("button", "retirer"), "x", 14);
          retirer.title = "Retirer cette adresse de ce dossier (elle reste dans l'annuaire)";
          retirer.setAttribute("aria-label", `Retirer ${p.contact.email} de ce dossier`);
          retirer.addEventListener("click", async () => {
            await envoyer({ type: "retirerDuDossier", dossierId: d.id, email: p.contact.email });
            await afficherContenu();
          });
          const tdRetirer = el("td");
          tdRetirer.append(retirer);
          tr.append(
            tdNom,
            el("td", "", texteRoles(p.contact) || "—"),
            el("td", "", p.contact.email),
            el("td", "", p.contact.telephone || "—"),
            el("td", "nombre", String(p.mails)),
            el("td", "", dateCourte(p.dernier)),
            tdRetirer,
          );
          table.tBodies[0].append(tr);
        }
        elements.push(table);
      }
      if (res.retirees) {
        const retablir = el("button", "lien", `Rétablir les ${res.retirees} adresse(s) retirée(s) de ce dossier`);
        retablir.addEventListener("click", async () => {
          await envoyer({ type: "retablirAdresses", dossierId: d.id });
          await afficherContenu();
        });
        const p = el("p", "aide");
        p.append(retablir);
        elements.push(p);
      }
      bloc.replaceChildren(...elements);
    })
    .catch((e) => {
      bloc.replaceChildren(messageErreur("Impossible de lire les adresses.", e));
      console.error(e);
    });
}

/** Filtres de la page Annuaire (gardés d'un affichage à l'autre). */
const filtresAnnuaire = { texte: "", domaineId: "", ignorees: false };

function afficherAnnuaire(lignes: LigneAnnuaire[]): void {
  const entete = el("div", "entete");
  const ligneTitre = el("div", "ligne-titre");
  const csv = el("button", "secondaire petit", "Exporter (CSV)…");
  const vcf = el("button", "secondaire petit", "Exporter (vCard)…");
  ligneTitre.append(el("h1", "", "Annuaire"), csv, vcf);
  entete.append(ligneTitre);

  const filtres = el("div", "filtres");
  const recherche = el("input");
  recherche.type = "search";
  recherche.placeholder = "Nom, fonction, lieu, adresse…";
  recherche.setAttribute("aria-label", "Rechercher dans l'annuaire");
  recherche.value = filtresAnnuaire.texte;
  const domaine = el("select");
  domaine.setAttribute("aria-label", "Domaine");
  domaine.append(new Option("Tous les domaines", ""), ...donnees.domaines.map((d) => new Option(d.nom, d.id)));
  domaine.value = filtresAnnuaire.domaineId;
  const ignorees = el("input");
  ignorees.type = "checkbox";
  ignorees.checked = filtresAnnuaire.ignorees;
  const labIgnorees = el("label", "case");
  labIgnorees.append(ignorees, document.createTextNode(" Afficher les adresses ignorées"));
  filtres.append(recherche, domaine, labIgnorees);

  const zone = el("div");
  const visibles = (): LigneAnnuaire[] => {
    const t = filtresAnnuaire.texte.trim().toLowerCase();
    return lignes.filter(
      (l) =>
        (filtresAnnuaire.ignorees || !l.contact.ignore) &&
        (!filtresAnnuaire.domaineId || l.domaineIds.includes(filtresAnnuaire.domaineId)) &&
        (!t || texteContact(l.contact).includes(t) || l.dossiers.some((d) => d.nom.toLowerCase().includes(t))),
    );
  };
  const remplir = () => {
    const liste = visibles();
    if (!liste.length) {
      zone.replaceChildren(el("p", "vide", lignes.length ? "Personne ne correspond." : "L'annuaire est vide : les adresses sont collectées dans les mails des dossiers."));
      return;
    }
    const table = el("table", "resume");
    const tete = el("tr");
    for (const t of ["Personne", "Rôles", "E-mail", "Téléphone", "Dossiers", "Mails"]) tete.append(el("th", t === "Mails" ? "nombre" : "", t));
    table.append(el("thead"), el("tbody"));
    table.tHead!.append(tete);
    for (const l of liste) {
      const tr = el("tr", l.contact.ignore ? "clos" : "");
      const tdNom = el("td");
      tdNom.append(lienContact(l.contact));
      if (l.contact.ignore) tdNom.append(el("span", "noeud-etat", "ignorée"));
      const tdDossiers = el("td");
      tdDossiers.append(...l.dossiers.flatMap((d, i) => {
        const b = el("button", "lien", d.nom);
        b.addEventListener("click", () => choisir(d.id));
        return i ? [document.createTextNode(", "), b] : [b];
      }));
      if (!l.dossiers.length) tdDossiers.textContent = "—";
      tr.append(
        tdNom,
        el("td", "", texteRoles(l.contact) || "—"),
        el("td", "", l.contact.email),
        el("td", "", l.contact.telephone || "—"),
        tdDossiers,
        el("td", "nombre", String(l.mails)),
      );
      table.tBodies[0].append(tr);
    }
    zone.replaceChildren(el("p", "aide", `${liste.length} personne(s)`), table);
  };
  recherche.addEventListener("input", () => {
    filtresAnnuaire.texte = recherche.value;
    remplir();
  });
  domaine.addEventListener("change", () => {
    filtresAnnuaire.domaineId = domaine.value;
    remplir();
  });
  ignorees.addEventListener("change", () => {
    filtresAnnuaire.ignorees = ignorees.checked;
    remplir();
  });
  csv.addEventListener("click", () => telecharger(`${nomHorodate("argos-annuaire")}.csv`, versCsv(visibles()), "text/csv;charset=utf-8"));
  vcf.addEventListener("click", () => telecharger(`${nomHorodate("argos-annuaire")}.vcf`, versVcard(visibles()), "text/vcard;charset=utf-8"));

  remplir();
  contenu.replaceChildren(entete, filtres, zone);
}

/** CSV pour un tableur français : séparateur « ; », BOM UTF-8 pour les accents dans Excel. */
function versCsv(lignes: LigneAnnuaire[]): string {
  const champ = (v: string) => (/[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const entetes = ["Nom", "Prénom", "E-mail", "Téléphone", "Fonctions", "Lieux", "Rôles", "Dossiers"];
  const corps = lignes.map((l) => {
    const c = l.contact;
    return [
      c.nom,
      c.prenom,
      c.email,
      c.telephone,
      c.roles.map((r) => r.fonction).filter(Boolean).join(" | "),
      c.roles.map((r) => r.lieu).filter(Boolean).join(" | "),
      texteRoles(c),
      l.dossiers.map((d) => d.nom).join(" | "),
    ]
      .map(champ)
      .join(";");
  });
  return "\ufeff" + [entetes.join(";"), ...corps].join("\r\n") + "\r\n";
}

/** vCard 3.0 (carnets d'adresses de Thunderbird, Outlook, téléphones). */
function versVcard(lignes: LigneAnnuaire[]): string {
  const ech = (v: string) => v.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\r?\n/g, "\\n");
  return lignes
    .map(({ contact: c }) => {
      const r0 = c.roles[0];
      return [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${ech(c.nom)};${ech(c.prenom)};;;`,
        `FN:${ech(nomComplet(c))}`,
        `EMAIL;TYPE=INTERNET:${c.email}`,
        c.telephone ? `TEL:${ech(c.telephone)}` : "",
        r0?.fonction ? `TITLE:${ech(r0.fonction)}` : "",
        r0?.lieu ? `ORG:${ech(r0.lieu)}` : "",
        c.roles.length > 1 ? `NOTE:${ech(texteRoles(c))}` : "",
        "END:VCARD",
      ]
        .filter(Boolean)
        .join("\r\n");
    })
    .join("\r\n") + "\r\n";
}

/** Fiche d'une personne : identité, rôles, dossiers ; enregistrée au fil de la saisie. */
function afficherContact(f: FicheContact): void {
  const c = f.contact;
  const entete = el("div", "entete");
  const retour = boutonRetour(ANNUAIRE);
  const statut = el("span", "statut");
  statut.id = "statut";
  statut.setAttribute("aria-live", "polite");
  const titre = el("h1", "", nomComplet(c));
  const ligneTitre = el("div", "ligne-titre");
  ligneTitre.append(titre, statut);
  entete.append(retour, ligneTitre, el("p", "aide", c.email + (c.nomAffiche ? ` — « ${c.nomAffiche} » dans les mails` : "")));
  // Adresse d'établissement (ce.UAI@ac-orleans-tours.fr) : lien vers sa fiche.
  const uaiAdresse = uaiDeAdresse(c.email);
  const etabAdresse = uaiAdresse ? etabParUai.get(uaiAdresse) : undefined;
  if (etabAdresse) {
    const p = el("p", "aide", "Adresse de l'établissement : ");
    const b = el("button", "lien", libelleEtablissement(etabAdresse));
    b.addEventListener("click", () => choisir(ETAB + etabAdresse.uai));
    p.append(b);
    entete.append(p);
  }

  const enregistrer = (modifs: Parameters<typeof envoyerModifs>[1]) =>
    planifier(`contact:${c.email}:${Object.keys(modifs).join(",")}`, () => envoyerModifs(c, modifs));

  // Identité
  const identite = el("div", "champs");
  const champ = (libelle: string, valeur: string, type: string, maj: (v: string) => void) => {
    const bloc = el("label", "champ");
    const i = el("input");
    i.type = type;
    i.value = valeur;
    i.autocomplete = "off";
    i.addEventListener("input", () => maj(i.value));
    bloc.append(el("span", "libelle", libelle), i);
    return bloc;
  };
  identite.append(
    champ("Prénom", c.prenom, "text", (v) => {
      c.prenom = v;
      titre.textContent = nomComplet(c);
      enregistrer({ prenom: v });
    }),
    champ("Nom", c.nom, "text", (v) => {
      c.nom = v;
      titre.textContent = nomComplet(c);
      enregistrer({ nom: v });
    }),
    champ("Téléphone", c.telephone, "tel", (v) => enregistrer({ telephone: v })),
  );

  // Rôles (fonction + lieu), avec suggestions tirées de l'annuaire
  const suggestionsFonctions = () => f.suggestions.fonctions;
  // Lieux déjà saisis, puis établissements de l'académie.
  const suggestionsLieux = () => [...f.suggestions.lieux, ...libellesEtablissements];
  const roles = c.roles.map((r) => ({ ...r }));
  const listeRoles = el("ol", "champs-edit");
  const majRoles = () => enregistrer({ roles: roles.map((r) => ({ ...r })) });
  const dessinerRoles = () => {
    if (!roles.length) {
      listeRoles.replaceChildren(el("li", "vide", "Aucun rôle renseigné."));
      return;
    }
    listeRoles.replaceChildren(
      ...roles.map((r, i) => {
        const li = el("li", "champ-edit-ligne");
        const fonction = el("input");
        fonction.value = r.fonction;
        fonction.placeholder = "Fonction (ex. Principale)";
        fonction.setAttribute("aria-label", "Fonction");
        fonction.addEventListener("input", () => {
          r.fonction = fonction.value;
          majRoles();
        });
        const lieu = el("input");
        lieu.value = r.lieu;
        lieu.placeholder = "Lieu (ex. Collège Pasteur)";
        lieu.setAttribute("aria-label", "Lieu");
        lieu.addEventListener("input", () => {
          // Lieu choisi dans la liste des établissements : on garde son UAI (lien vers la fiche).
          const uai = uaiParLibelle.get(lieu.value.trim());
          const e = uai ? etabParUai.get(uai) : undefined;
          if (e) {
            r.lieu = `${e.nom}, ${e.commune}`;
            r.uai = e.uai;
            lieu.value = r.lieu;
          } else {
            r.lieu = lieu.value;
            if (r.uai && etabParUai.get(r.uai) && r.lieu !== `${etabParUai.get(r.uai)!.nom}, ${etabParUai.get(r.uai)!.commune}`) delete r.uai;
          }
          lienLieu.hidden = !r.uai;
          majRoles();
        });
        const lienLieu = el("button", "lien petit-lien", "fiche");
        lienLieu.type = "button";
        lienLieu.title = "Voir la fiche de l'établissement";
        lienLieu.hidden = !r.uai;
        lienLieu.addEventListener("click", () => r.uai && choisir(ETAB + r.uai));
        const retirer = avecIcone(el("button", "retirer"), "x", 14);
        retirer.type = "button";
        retirer.setAttribute("aria-label", "Retirer ce rôle");
        retirer.addEventListener("click", () => {
          const [ote] = roles.splice(i, 1);
          dessinerRoles();
          majRoles();
          toast({
            message: `Rôle retiré : ${[ote.fonction, ote.lieu].filter((x) => x.trim()).join(", ") || "vide"}.`,
            icone: "coche",
            annulerLocal: () => {
              roles.splice(Math.min(i, roles.length), 0, ote);
              dessinerRoles();
              majRoles();
            },
          });
        });
        const blocFonction = avecSuggestions(fonction, suggestionsFonctions);
        // Fonction : largeur fixe (« Principale adjointe ») ; le lieu, souvent un établissement, prend le reste.
        blocFonction.classList.add("largeur-fixe");
        blocFonction.style.width = "20ch";
        li.append(blocFonction, avecSuggestions(lieu, suggestionsLieux), lienLieu, retirer);
        return li;
      }),
    );
  };
  dessinerRoles();
  const ajouterRole = el("button", "secondaire petit", "+ Ajouter un rôle");
  ajouterRole.addEventListener("click", () => {
    roles.push({ fonction: "", lieu: "" });
    dessinerRoles();
    (listeRoles.lastElementChild?.querySelector("input") as HTMLInputElement | null)?.focus();
  });

  // Dossiers et activité
  const dossiers = el("ul", "liste-dossiers");
  for (const d of f.dossiers) {
    const dom = donnees.domaines.find((x) => x.id === d.domaineId);
    const li = el("li");
    const p = marqueDomaine(dom);
    const b = el("button", "lien", d.nom);
    b.addEventListener("click", () => choisir(d.id));
    li.append(p, b, el("span", "aide", dom ? ` ${dom.nom}` : ""));
    dossiers.append(li);
  }

  const ignorer = el("button", c.ignore ? "secondaire petit" : "danger petit", c.ignore ? "Ne plus ignorer cette adresse" : "Toujours ignorer cette adresse");
  ignorer.title = "Une adresse ignorée n'apparaît plus dans les dossiers ni dans l'annuaire (listes, secrétariats…)";
  ignorer.addEventListener("click", async () => {
    await envoyerModifs(c, { ignore: !c.ignore });
    await charger();
  });

  contenu.replaceChildren(
    entete,
    identite,
    el("h2", "", "Rôles"),
    listeRoles,
    ajouterRole,
    el("h2", "", `Dossiers (${f.dossiers.length})`),
    f.dossiers.length ? dossiers : el("p", "vide", "Dans aucun dossier (seulement dans des conversations à attribuer, ou retirée)."),
    el("p", "aide", f.mails ? `${f.mails} mail(s) dans les dossiers suivis, le dernier le ${dateCourte(f.dernier)}.` : ""),
    el("h2", "", "Adresse"),
    ignorer,
  );
}

async function envoyerModifs(c: Contact, modifs: Partial<Pick<Contact, "nom" | "prenom" | "telephone" | "roles" | "ignore">>): Promise<void> {
  const maj = await envoyer<Contact>({ type: "modifierContact", email: c.email, modifs });
  Object.assign(c, maj);
  contacts = contacts.map((x) => (x.email === maj.email ? maj : x));
}

/**
 * Pages d'où l'on est venu sur la fiche d'une personne ou d'un établissement : leur bouton
 * « ← » y ramène (dossier, domaine, autre fiche…). Toute autre navigation repart de zéro.
 */
let pileRetour: string[] = [];

/** Fiche d'une personne ou d'un établissement (pas les listes). */
// Alt+↑ dans la fiche d'un dossier : remonter à la page de son domaine (comme le fil d'Ariane).
document.addEventListener("keydown", (ev) => {
  if (!ev.altKey || ev.key !== "ArrowUp" || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
  if (document.querySelector("dialog[open]")) return;
  const d = donnees.dossiers.find((x) => x.id === selection);
  if (!d || domaineDuGeneral(d.id)) return;
  ev.preventDefault();
  choisir(DOMAINE + d.domaineId);
});

function estFiche(id: string): boolean {
  return id.startsWith(CONTACT) || id.startsWith(ETAB);
}

function choisir(id: string): void {
  // Le dossier Général s'affiche comme la page de son domaine.
  const domGeneral = domaineDuGeneral(id);
  if (domGeneral) id = DOMAINE + domGeneral.id;
  if (estFiche(id) && id !== selection) pileRetour.push(selection);
  else if (!estFiche(id)) pileRetour = [];
  aller(id);
}

/** Revient à la page d'où l'on a ouvert la fiche affichée. */
function revenir(): void {
  const id = pileRetour.pop();
  if (id) aller(id);
}

/** Libellé d'une page, pour le bouton « ← ». */
function libelleSelection(id: string): string {
  if (id === "aujourdhui") return "Aujourd'hui";
  if (id === OPTIONS) return "Options";
  if (id === RECHERCHE) return "Recherche";
  if (id === A_CLASSER) return "À classer";
  if (id === ANNUAIRE) return "Annuaire";
  if (id === ETABLISSEMENTS) return "Établissements";
  if (id === NOUVEAUTES) return "Quoi de neuf";
  if (id === AGENDA) return "Agenda";
  if (id === STATISTIQUES) return "Statistiques";
  if (id === DOSSIERS_TB) return "Depuis Thunderbird";
  if (id === DOSSIERS) return "Tous les dossiers";
  if (id === DEPLACEMENTS) return "Déplacements";
  if (id.startsWith(DOMAINE)) return donnees.domaines.find((d) => DOMAINE + d.id === id)?.nom ?? "Domaine";
  if (id.startsWith(CONTACT)) {
    const c = contacts.find((x) => x.email === id.slice(CONTACT.length));
    return c ? nomComplet(c) : id.slice(CONTACT.length);
  }
  if (id.startsWith(ETAB)) return etabParUai.get(id.slice(ETAB.length))?.nom ?? "Établissement";
  return donnees.dossiers.find((d) => d.id === id)?.nom ?? "Retour";
}

/** Bouton « ← » d'une fiche : vers la page d'origine, sinon vers la liste par défaut. */
function boutonRetour(defaut: string): HTMLButtonElement {
  const origine = pileRetour.at(-1);
  const b = el("button", "lien", `← ${libelleSelection(origine ?? defaut)}`);
  b.addEventListener("click", () => (origine ? revenir() : choisir(defaut)));
  return b;
}

function aller(id: string): void {
  // Clic (ou Entrée) dans l'arbre : la nouvelle vue s'affiche en haut et prend le focus.
  const depuisArbre = arbre.contains(document.activeElement);
  void Promise.all([viderEnAttente(), enregistrerOptionsEnAttente()]).then(async () => {
    if (id === OPTIONS && selection !== OPTIONS) avantOptions = selection;
    const autreVue = id !== selection;
    selection = id;
    noterDossierOuvert(id);
    afficherArbre();
    await afficherContenu();
    if (autreVue) window.scrollTo(0, 0);
    if (depuisArbre && id !== OPTIONS) {
      const titre = contenu.querySelector<HTMLElement>("h1");
      if (titre) {
        titre.tabIndex = -1;
        titre.focus({ preventScroll: true });
      }
    }
  }).catch(erreur);
}

/** Carte d'Options à montrer à la prochaine ouverture de la vue (id de son titre). */
let carteOptions: string | undefined;

/** Ouvre Options sur une carte : son onglet, et le mode expert le temps de l'affichage si besoin. */
function ouvrirOptionsSur(carte: string): void {
  carteOptions = carte;
  if (selection === OPTIONS) return void afficherContenu().catch(erreur);
  choisir(OPTIONS);
}

/** Options, carte « Un problème, une idée ? ». */
function ouvrirRetours(): void {
  ouvrirOptionsSur("t-retours");
}

function erreur(e: unknown): void {
  contenu.replaceChildren(messageErreur("Une erreur s'est produite.", e));
  console.error(e);
}

async function charger(): Promise<void> {
  await viderEnAttente();
  let liste: ListeEtablissements;
  [donnees, contacts, liste, comptes] = await Promise.all([
    envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }),
    envoyer<Contact[]>({ type: "listerContacts" }),
    envoyer<ListeEtablissements>({ type: "listerEtablissements" }),
    envoyer<CompteArgos[]>({ type: "listerComptes" }),
  ]);
  definirEtablissements(liste);
  majListePersonnes();
  agendas = (await envoyer<AgendaAffiche[] | null>({ type: "listerAgendas" }).catch(() => null)) ?? [];
  messageries = (await envoyer<Messagerie[] | null>({ type: "messageries" }).catch(() => null)) ?? [];
  // Installation neuve (aucun domaine) : l'accueil à la place de la vue Aujourd'hui.
  if (!donnees.domaines.length && selection === "aujourdhui") selection = ACCUEIL;
  afficherArbre();
  await afficherContenu();
  // Le compteur « À classer » (arbre, Aujourd'hui) arrive après : la lecture des mails peut être longue.
  if (selection !== A_CLASSER && donnees.domaines.length) {
    void chargerAClasser()
      .then(() => {
        afficherArbre();
        majInfoAClasser();
      })
      .catch((e) => console.error("Argos : À classer", e));
  }
}

const qEffacer = document.getElementById("q-effacer") as HTMLButtonElement;
qEffacer.append(icone("x", 14));
/** Vide la recherche : l'arbre entier revient, et la page d'avant la recherche. */
function effacerRecherche(): void {
  q.value = "";
  qEffacer.hidden = true;
  afficherArbre();
  surSaisieRecherche();
}
qEffacer.addEventListener("click", () => {
  effacerRecherche();
  q.focus();
});
q.addEventListener("input", () => {
  qEffacer.hidden = !q.value;
  afficherArbre();
  surSaisieRecherche();
});
q.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && q.value) {
    ev.preventDefault();
    effacerRecherche();
  } else if (ev.key === "ArrowDown" && selection === RECHERCHE) {
    ev.preventDefault();
    contenu.querySelector<HTMLElement>(".resultat")?.focus();
  }
});

// ---------------------------------------------------------------------------
// Recherche : vue « Résultats » dès 2 caractères (l'arbre continue de filtrer les dossiers)
// ---------------------------------------------------------------------------

const RECHERCHE = "recherche";
/** Page affichée avant la recherche (Échap ou recherche vidée : on y revient). */
let avantRecherche = "aujourdhui";
/** « Chercher aussi dans tous les documents et liens » demandé pour ce texte. */
let rechercheComplete = "";
let minuteurRecherche: number | undefined;
/** Nombre de résultats montrés par groupe avant « Afficher les N autres ». */
const RESULTATS_PAR_GROUPE = 8;
const groupesDeplies = new Set<string>();

function surSaisieRecherche(): void {
  clearTimeout(minuteurRecherche);
  const t = q.value.trim();
  if (t.length < 2) {
    if (selection === RECHERCHE) choisir(avantRecherche);
    return;
  }
  minuteurRecherche = window.setTimeout(() => {
    groupesDeplies.clear();
    if (selection === RECHERCHE) void afficherContenu().catch(erreur);
    else {
      avantRecherche = selection;
      choisir(RECHERCHE);
    }
  }, 200);
}

function motsRecherche(): string[] {
  return sansAccents(q.value.trim()).split(/\s+/).filter(Boolean);
}

/** Texte avec les mots cherchés surlignés (sans HTML : des nœuds texte et <mark>). */
function surligner(texte: string, mots: string[]): Node[] {
  const n = sansAccents(texte);
  const marques: [number, number][] = [];
  for (const m of mots) {
    for (let i = n.indexOf(m); i >= 0 && m; i = n.indexOf(m, i + m.length)) marques.push([i, i + m.length]);
  }
  marques.sort((a, b) => a[0] - b[0]);
  const res: Node[] = [];
  let pos = 0;
  for (const [debut, fin] of marques) {
    if (debut < pos) continue;
    if (debut > pos) res.push(document.createTextNode(texte.slice(pos, debut)));
    res.push(el("mark", "", texte.slice(debut, fin)));
    pos = fin;
  }
  if (pos < texte.length) res.push(document.createTextNode(texte.slice(pos)));
  return res;
}

async function afficherRecherche(): Promise<void> {
  const texte = q.value.trim();
  if (texte.length < 2) return;
  const monTour = tour;
  const complet = rechercheComplete === texte;
  if (!contenu.querySelector(".page-recherche")) contenu.replaceChildren(el("h1", "", "Recherche"), el("p", "vide", "Recherche…"));
  const r = await envoyer<ResultatsRecherche>({ type: "rechercher", texte, complet });
  if (monTour !== tour || q.value.trim() !== texte) return;
  const mots = motsRecherche();
  const domaine = (id: string) => donnees.domaines.find((d) => d.id === id);
  const elements: HTMLElement[] = [el("h1", "", `Recherche : « ${texte} »`)];
  let total = 0;

  const groupe = <T>(cle: string, titre: string, liste: T[], ligne: (x: T) => { libelle: Node[]; detail?: Node[]; couleur?: string; ouvrir: () => void }) => {
    if (!liste.length) return;
    total += liste.length;
    const deplie = groupesDeplies.has(cle);
    const ul = el("ul", "resultats-recherche");
    for (const x of deplie ? liste : liste.slice(0, RESULTATS_PAR_GROUPE)) {
      const { libelle, detail, couleur, ouvrir } = ligne(x);
      const li = el("li");
      const b = el("button", "resultat");
      const tete = el("span", "resultat-titre");
      if (couleur) {
        const p = el("span", "pastille");
        p.style.background = couleur;
        tete.append(p);
      }
      // Icônes à part, texte d'un seul tenant (sinon l'espacement du titre coupe les mots surlignés).
      const texte = el("span", "resultat-texte");
      texte.append(...libelle.filter((n) => !(n instanceof SVGElement)));
      tete.append(...libelle.filter((n) => n instanceof SVGElement), texte);
      b.append(tete);
      if (detail?.length) {
        const d = el("span", "resultat-detail");
        d.append(...detail);
        b.append(d);
      }
      b.addEventListener("click", ouvrir);
      li.append(b);
      ul.append(li);
    }
    elements.push(el("h2", "", `${titre} (${liste.length})`), ul);
    if (!deplie && liste.length > RESULTATS_PAR_GROUPE) {
      const plus = el("button", "lien", `Afficher les ${liste.length - RESULTATS_PAR_GROUPE} autres`);
      plus.addEventListener("click", () => {
        groupesDeplies.add(cle);
        void afficherContenu().catch(erreur);
      });
      elements.push(plus);
    }
  };

  groupe("dossiers", "Dossiers", r.dossiers, (x) => ({
    libelle: [...surligner(x.nom, mots), ...(x.etat === "clos" || x.etat === ARCHIVE ? [el("span", "noeud-etat", x.etat === ARCHIVE ? "archivé" : "clos")] : [])],
    detail: [document.createTextNode(`${domaine(x.domaineId)?.nom ?? ""}${x.extrait ? " · " : ""}`), ...surligner(x.extrait, mots)],
    couleur: domaine(x.domaineId)?.couleur,
    ouvrir: () => choisir(x.id),
  }));
  groupe("domaines", "Domaines", r.domaines, (x) => ({
    libelle: surligner(x.nom, mots),
    detail: x.extrait !== x.nom ? surligner(x.extrait, mots) : [],
    couleur: domaine(x.id)?.couleur,
    ouvrir: () => choisir(DOMAINE + x.id),
  }));
  groupe("conversations", "Conversations", r.conversations, (x) => {
    const dossier = donnees.dossiers.find((d) => d.id === x.dossierId);
    const dom = dossier && domaine(dossier.domaineId);
    const general = !!domaineDuGeneral(x.dossierId);
    return {
      libelle: surligner(x.sujet || "(sans objet)", mots),
      detail: [document.createTextNode(`${general ? `${dom?.nom ?? ""} (à attribuer)` : (dossier?.nom ?? "")}${x.extrait ? " · " : ""}`), ...surligner(x.extrait, mots)],
      couleur: dom?.couleur,
      ouvrir: () => {
        deplies.add(x.id); // le fil s'ouvre déplié dans la fiche
        choisir(x.dossierId);
      },
    };
  });
  groupe("personnes", "Personnes", r.personnes, (x) => ({
    libelle: surligner(x.nom, mots),
    detail: x.extrait !== x.nom ? surligner(x.extrait, mots) : [],
    ouvrir: () => choisir(CONTACT + x.email),
  }));
  groupe("etablissements", "Établissements", r.etablissements, (x) => ({
    libelle: surligner(x.nom, mots),
    detail: [document.createTextNode(`${x.commune} · ${x.uai}`)],
    ouvrir: () => choisir(ETAB + x.uai),
  }));
  groupe("documents", "Documents", r.documents, (x) => ({
    libelle: [icone(iconeGenre(x.genre), 14), ...surligner(x.nom, mots)],
    detail: [document.createTextNode(`${taille(x.taille)} · ${donnees.dossiers.find((d) => d.id === x.dossierId)?.nom ?? ""} · « ${x.sujet} »`)],
    ouvrir: () => void envoyer({ type: "ouvrirDocument", headerMessageId: x.headerMessageId, partName: x.partName }).catch(erreur),
  }));
  groupe("liens", "Liens", r.liens, (x) => ({
    libelle: [icone("lien", 14), ...surligner(x.texte || x.url, mots)],
    detail: [el("span", "lien-domaine", x.domaine), document.createTextNode(` « ${x.sujet} »`)],
    ouvrir: () => void envoyer({ type: "ouvrirDansNavigateur", url: x.url }).catch(erreur),
  }));

  if (!total) elements.push(el("p", "vide", "Aucun résultat."));
  if (r.partiel) {
    const p = el("p", "aide recherche-complete");
    const b = el("button", "secondaire petit", "Chercher aussi dans tous les documents, liens et textes des mails");
    b.addEventListener("click", () => {
      rechercheComplete = texte;
      b.disabled = true;
      b.textContent = "Lecture des mails de tous les dossiers…";
      void afficherContenu().catch(erreur);
    });
    p.append(
      document.createTextNode("Documents, liens et texte des mails : seulement ceux déjà lus depuis l'ouverture de Thunderbird. "),
      b,
    );
    elements.push(p);
  }
  const page = el("div", "page-recherche");
  page.append(...elements);
  contenu.replaceChildren(page);
  // Clavier : ↑↓ d'un résultat à l'autre, Échap revient à la recherche.
  page.addEventListener("keydown", (ev) => {
    const tous = [...page.querySelectorAll<HTMLElement>(".resultat")];
    const i = tous.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    if (ev.key === "ArrowDown") tous[i + 1]?.focus();
    else if (ev.key === "ArrowUp") (tous[i - 1] ?? q).focus();
    else if (ev.key === "Escape") q.focus();
    else return;
    ev.preventDefault();
  });
}

// Les états changent aussi depuis la popup, le bandeau ou à l'arrivée d'une réponse :
// on rafraîchit quand l'onglet redevient visible.
// Une saisie en cours est envoyée avant de quitter l'onglet.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void charger().catch(erreur);
  else {
    void viderEnAttente();
    void enregistrerOptionsEnAttente();
  }
});
window.addEventListener("pagehide", () => {
  void viderEnAttente();
  void enregistrerOptionsEnAttente();
});

// ---------------------------------------------------------------------------
// « À classer » : mails récents (réception et envoyés) qui ne sont dans aucun dossier
// ---------------------------------------------------------------------------

const A_CLASSER = "a-classer";
/** Vue Options, et la page d'où on y est venu (« ← Retour aux dossiers »). */
const OPTIONS = "options";
let avantOptions = "aujourdhui";
/** Dernière lecture (null : pas encore lue). Gardée pour le compteur de l'arbre et d'Aujourd'hui. */
let vueAClasser: VueAClasser | null = null;
/** Fils cochés (clé du fil). */
const cochesAClasser = new Set<string>();
/** Fils dépliés (clé du fil). */
const depliesAClasser = new Set<string>();
/** Section et position du fil qui avait le focus clavier, pour le rendre au même endroit après un nouvel affichage. */
let focusAClasser: { section: string; index: number } | null = null;
/** Message affiché après un classement (« Classé dans … »). */
let avisAClasser = "";

async function chargerAClasser(): Promise<void> {
  vueAClasser = await envoyer<VueAClasser>({ type: "aClasser" });
}

// ---------------------------------------------------------------------------
// Comptes : pastilles et filtre (Aujourd'hui, À classer), seulement avec plusieurs comptes
// ---------------------------------------------------------------------------

const CLE_FILTRE_COMPTE = "argos.filtreCompte";

/** Compte choisi dans le filtre (id), ou "" pour tous. Partagé par Aujourd'hui et À classer. */
function filtreCompte(): string {
  const id = localStorage.getItem(CLE_FILTRE_COMPTE) ?? "";
  return comptes.some((c) => c.id === id) ? id : "";
}

function pastillesComptes(ids: string[]): HTMLElement[] {
  if (comptes.length < 2) return [];
  return ids.flatMap((id) => {
    const c = comptes.find((x) => x.id === id);
    if (!c) return [];
    const p = el("span", "pastille-compte", c.nom);
    p.style.setProperty("--compte", c.couleur);
    p.title = `Compte ${c.nomThunderbird}`;
    return [p];
  });
}

function comptesDuFil(g: GroupeAClasser): string[] {
  return [...new Set(g.mails.flatMap((m) => (m.compte ? [m.compte] : [])))];
}

function filDuCompte(g: GroupeAClasser): boolean {
  const id = filtreCompte();
  return !id || comptesDuFil(g).includes(id);
}

/** « Tous les comptes · Académie · Université » (rien avec un seul compte). */
function barreComptes(redessiner: () => void): HTMLElement[] {
  if (comptes.length < 2) return [];
  const actuel = filtreCompte();
  const groupe = el("div", "filtre-comptes");
  groupe.setAttribute("role", "group");
  groupe.setAttribute("aria-label", "Filtrer par compte");
  const bouton = (id: string, libelle: string, couleur?: string) => {
    const b = el("button", id === actuel ? "filtre actif" : "filtre", libelle);
    if (couleur) b.style.setProperty("--compte", couleur);
    b.setAttribute("aria-pressed", String(id === actuel));
    b.addEventListener("click", () => {
      localStorage.setItem(CLE_FILTRE_COMPTE, id);
      redessiner();
    });
    groupe.append(b);
  };
  bouton("", "Tous les comptes");
  for (const c of comptes) bouton(c.id, c.nom, c.couleur);
  return [groupe];
}

/** Fils à classer (ni écartés, ni diffusions). */
function aTrier(): GroupeAClasser[] {
  return (vueAClasser?.groupes ?? []).filter((g) => !g.ecarte && !g.diffusion);
}

function nombreAClasser(): number {
  return aTrier().length;
}

/** Aujourd'hui : conversations classées automatiquement par une règle (à vérifier d'un coup d'œil). */
function encartRegles(liste: VueAujourdhui["classeesParRegle"]): HTMLElement {
  const d = el("details", "encart-regles");
  const n = liste.length;
  d.append(el("summary", "", n === 1 ? "1 conversation classée par vos règles aujourd'hui" : `${n} conversations classées par vos règles aujourd'hui`));
  const ul = el("ul");
  for (const x of liste) {
    const li = el("li");
    const b = el("button", "lien", x.sujet || "(sans objet)");
    b.addEventListener("click", () => {
      deplies.add(x.conversationId);
      choisir(x.dossierId);
    });
    li.append(b, el("span", "aide", ` → ${nomDossier(x.dossierId)} · règle « ${x.regle} »`));
    ul.append(li);
  }
  const gerer = el("button", "lien", "Gérer les règles");
  gerer.addEventListener("click", () => ouvrirOptionsSur("t-regles"));
  d.append(ul, el("p", "aide", "Une erreur se corrige avec « Déplacer… » ou « × » dans la fiche. "), gerer);
  return d;
}

/** Encadré d'Aujourd'hui : une règle « Classer automatiquement » mise en pause par Argos. */
function encartPause(p: VueAujourdhui["reglesEnPause"][number]): HTMLElement {
  const zone = el("div", "encart-apprentissage alerte");
  const texte = el("div", "");
  texte.append(
    el("strong", "", `La règle « ${p.nom} » est en pause.`),
    el(
      "p",
      "aide",
      `Elle s'est trompée ${p.corrections} fois : des conversations qu'elle avait classées ont été déplacées ou retirées peu après. Elle ne classe plus rien ; revoyez ses conditions puis réactivez-la (Options → Règles).`,
    ),
  );
  const vu = () => envoyer({ type: "vuPauseRegle", regleId: p.id }).then(() => afficherContenu());
  const revoir = el("button", "primaire petit", "Revoir la règle…");
  revoir.addEventListener("click", async () => {
    const regle = (await envoyer<RegleAffichee[]>({ type: "listerRegles" })).find((r) => r.id === p.id);
    if (!regle) return void vu().catch(erreur);
    ouvrirEditeurRegle({ regle, donnees, comptes, apres: () => void vu().catch(erreur) });
  });
  const compris = el("button", "secondaire petit", "Compris");
  compris.addEventListener("click", () => void vu().catch(erreur));
  const boutons = el("div", "boutons");
  boutons.append(revoir, compris);
  zone.append(texte, boutons);
  return zone;
}

/** Encart d'« À classer » : règles proposées d'après vos classements, règles à passer en automatique. */
function encartApprentissage(vue: VueAClasser): HTMLElement[] {
  const { propositions, promotions } = vue.apprentissage;
  const retirer = (f: () => void) => {
    f();
    afficherAClasser();
  };
  const res: HTMLElement[] = [];
  for (const p of propositions.slice(0, 2)) {
    const zone = el("div", "encart-apprentissage");
    const qui = p.type === "liste" ? `Les mails de la liste « ${p.nom} »` : `Les mails de ${p.nom}${p.nom !== p.valeur ? ` (${p.valeur})` : ""}`;
    zone.append(
      el("p", "", `${qui} ont été classés ${p.conversations} fois dans ${nomDossier(p.dossierId)}, jamais ailleurs. Créer une règle qui propose ce dossier ?`),
    );
    const saisie: SaisieRegle = {
      nom: p.type === "liste" ? `Liste ${p.nom}` : p.nom,
      active: true,
      conditions: p.type === "liste" ? { liste: p.valeur } : { expediteur: p.valeur },
      dossierId: p.dossierId,
      etat: "a_traiter",
      action: "proposer",
    };
    const oublier = () => (vue.apprentissage.propositions = vue.apprentissage.propositions.filter((x) => x.cle !== p.cle));
    const creer = el("button", "primaire petit", "Créer la règle");
    creer.title = "Le dossier passera en tête des suggestions ; après 5 acceptations sans erreur, Argos proposera de classer automatiquement.";
    creer.addEventListener("click", () => {
      void envoyer({ type: "enregistrerRegle", regle: saisie })
        .then(() => {
          avisAClasser = "Règle créée (Options → Règles de classement).";
          retirer(oublier);
        })
        .catch(erreur);
    });
    const ajuster = el("button", "secondaire petit", "Ajuster…");
    ajuster.addEventListener("click", () => ouvrirEditeurRegle({ regle: saisie, donnees, comptes, apres: () => retirer(oublier) }));
    const plusTard = el("button", "lien", "Pas maintenant");
    plusTard.title = "Reproposée dans 30 jours si vous continuez à classer ainsi";
    plusTard.addEventListener("click", () => void envoyer({ type: "repondrePropositionRegle", cle: p.cle, jamais: false }).then(() => retirer(oublier), erreur));
    const jamais = el("button", "lien", "Jamais");
    jamais.addEventListener("click", () => void envoyer({ type: "repondrePropositionRegle", cle: p.cle, jamais: true }).then(() => retirer(oublier), erreur));
    const boutons = el("div", "boutons");
    boutons.append(creer, ajuster, plusTard, jamais);
    zone.append(boutons);
    res.push(zone);
  }
  for (const x of promotions.slice(0, 2)) {
    const zone = el("div", "encart-apprentissage");
    zone.append(
      el("p", "", `La règle « ${x.nom} » a été suivie ${x.acceptee} fois sans erreur (→ ${nomDossier(x.dossierId)}). La passer en « Classer automatiquement » ? Les mails concernés seront rattachés dès leur arrivée ; Aujourd'hui les signalera.`),
    );
    const oublier = () => (vue.apprentissage.promotions = vue.apprentissage.promotions.filter((y) => y.regleId !== x.regleId));
    const repondre = (reponse: "oui" | "plusTard" | "non") =>
      void envoyer({ type: "repondrePromotion", regleId: x.regleId, reponse }).then(() => retirer(oublier), erreur);
    const oui = el("button", "primaire petit", "Classer automatiquement");
    oui.addEventListener("click", () => repondre("oui"));
    const plusTard = el("button", "lien", "Pas maintenant");
    plusTard.addEventListener("click", () => repondre("plusTard"));
    const non = el("button", "lien", "Non, garder « Proposer »");
    non.addEventListener("click", () => repondre("non"));
    const boutons = el("div", "boutons");
    boutons.append(oui, plusTard, non);
    zone.append(boutons);
    res.push(zone);
  }
  return res;
}

/** Encadré d'Aujourd'hui : aucune sauvegarde exportée depuis le délai réglé dans Options. */
function rappelSauvegarde(derniere: string): HTMLElement {
  const zone = el("div", "rappel-sauvegarde");
  const quand = derniere
    ? `Dernière sauvegarde de vos données Argos il y a ${joursDepuis(derniere)} jours (le ${dateCourte(derniere)}).`
    : "Vos données Argos n'ont jamais été sauvegardées.";
  const texte = el("div", "");
  texte.append(
    el("strong", "", quand),
    el("p", "aide", "Désinstaller Argos efface ses données (les mails, eux, ne sont jamais touchés) : une sauvegarde est le seul moyen de les retrouver. Le fichier se garde où vous voulez."),
  );
  const exporterBouton = el("button", "primaire petit", "Exporter maintenant");
  exporterBouton.addEventListener("click", () => {
    void exporter()
      .then(() => afficherContenu())
      .catch(erreur);
  });
  const plusTard = el("button", "secondaire petit", "Plus tard");
  plusTard.title = "Ne plus le rappeler pendant 3 jours (délai du rappel : Options, Sauvegarde)";
  plusTard.addEventListener("click", () => {
    void envoyer({ type: "reporterRappelSauvegarde" })
      .then(() => zone.remove())
      .catch(erreur);
  });
  zone.append(texte, exporterBouton, plusTard);
  return zone;
}

/** Ligne d'Aujourd'hui : « N conversations à classer → Classer » (vide s'il n'y en a pas). */
function infoAClasser(): HTMLElement {
  const zone = el("div", "info-a-classer");
  zone.id = "info-a-classer";
  remplirInfoAClasser(zone);
  return zone;
}

function remplirInfoAClasser(zone: HTMLElement): void {
  const n = nombreAClasser();
  zone.hidden = !n;
  if (!n) return zone.replaceChildren();
  const b = el("button", "secondaire petit", "Classer");
  b.addEventListener("click", () => choisir(A_CLASSER));
  zone.replaceChildren(
    el("span", "", n === 1 ? "1 conversation récente n'est dans aucun dossier." : `${n} conversations récentes ne sont dans aucun dossier.`),
    b,
  );
}

function majInfoAClasser(): void {
  const zone = document.getElementById("info-a-classer");
  if (zone) remplirInfoAClasser(zone);
}

/** État proposé : « En attente » si j'ai écrit le dernier mail du fil, sinon « À traiter ». */
function etatParDefaut(g: GroupeAClasser): EtatRattachement {
  // Une diffusion (liste, envoi automatique ou en masse) se lit : « Pour info ».
  if (g.diffusion) return "pour_info";
  return g.mails[g.mails.length - 1].deMoi ? "en_attente" : "a_traiter";
}

function idsDuFil(g: GroupeAClasser): string[] {
  return g.mails.map((m) => m.headerMessageId);
}

/** Correspondants d'un fil : expéditeurs des mails reçus, destinataires de mes mails. */
function correspondantsDuFil(g: GroupeAClasser): string {
  const noms: string[] = [];
  for (const m of g.mails) {
    if (m.deMoi) noms.push(...m.destinataires.slice(0, 3).map((d) => `→ ${nomParticipant(d)}`));
    else noms.push(nomParticipant(m.auteur));
  }
  return participants([...new Set(noms)]);
}

/** Met à jour la liste après un classement (fils retirés) ou un écart (fils déplacés), et l'arbre. */
function retirerFils(cles: string[], quoi: "classes" | "ecartes" | "remis"): void {
  if (!vueAClasser) return;
  if (quoi === "classes") vueAClasser.groupes = vueAClasser.groupes.filter((g) => !cles.includes(g.cle));
  else for (const g of vueAClasser.groupes) if (cles.includes(g.cle)) g.ecarte = quoi === "ecartes";
  for (const c of cles) cochesAClasser.delete(c);
  afficherArbre();
  if (selection === A_CLASSER) afficherAClasser();
}

function nomDossier(dossierId: string): string {
  const dom = domaineDuGeneral(dossierId);
  if (dom) return `${dom.nom} (à attribuer plus tard)`;
  return donnees.dossiers.find((d) => d.id === dossierId)?.nom ?? "le dossier";
}

/** Après un classement : « Toujours classer ainsi… » ouvre une règle pré-remplie. */
let regleProposee: Partial<SaisieRegle> | null = null;

function proposerRegle(fils: GroupeAClasser[], dossierId: string, etat: EtatRattachement): void {
  const g = fils[0];
  if (!g) return;
  const recu = [...g.mails].reverse().find((m) => !m.deMoi);
  const adresse = (brut: string) => (brut.match(/<([^>]+)>/)?.[1] ?? brut).trim().toLowerCase();
  regleProposee = {
    conditions: recu ? { expediteur: adresse(recu.auteur) } : { destinataire: adresse(g.mails[0].destinataires[0] ?? "") },
    dossierId,
    etat,
    action: "proposer",
  };
}

function annoncerClassement(b: BilanClassement, dossierId: string): void {
  void relireDomaines().catch(console.error); // compteurs « à attribuer » de l'arbre
  const n = b.conversations;
  toast({
    message:
      (n === 1 ? `1 conversation classée dans ${nomDossier(dossierId)}.` : `${n} conversations classées dans ${nomDossier(dossierId)}.`) +
      (b.erreurs ? ` ${b.erreurs} mail(s) introuvable(s) ou en erreur : voir la console.` : ""),
    icone: "dossier",
    action: actionOuvrir(dossierId),
    annulations: [b.annulation],
    apresAnnulation: toutRedessiner,
  });
}

function annoncerDeplacement(l: LigneConversation, dossierId: string, res: ActionAnnulable | undefined): void {
  const de = l.dossier ? ` de ${nomDossier(l.dossier.id)}` : "";
  toast({
    message: `${sujetCite(l)} déplacée${de} vers ${nomDossier(dossierId)}.`,
    icone: "droite",
    action: actionOuvrir(dossierId),
    annulations: [res?.annulation],
    apresAnnulation: toutRedessiner,
  });
}

/** Classements faits par une règle ou un dossier Thunderbird associé : un toast, sans « Annuler ». */
async function annoncerClassementsAuto(parDossier: { dossierId: string; conversations: number }[]): Promise<void> {
  if (!parDossier.length) return;
  // Un dossier inconnu de l'onglet (créé ailleurs) : relu pour le nommer.
  if (parDossier.some((x) => !donnees.dossiers.some((d) => d.id === x.dossierId))) await relireDomaines();
  const total = parDossier.reduce((n, x) => n + x.conversations, 0);
  const convs = (n: number) => (n === 1 ? "1 conversation" : `${n} conversations`);
  const message =
    parDossier.length === 1
      ? `${convs(total)} ${total === 1 ? "classée" : "classées"} automatiquement dans ${nomDossier(parDossier[0].dossierId)}.`
      : `${convs(total)} classées automatiquement : ` + parDossier.map((x) => `${x.conversations} dans ${nomDossier(x.dossierId)}`).join(", ") + ".";
  toastApres({ message, icone: "dossier", ...(parDossier.length === 1 ? { action: actionOuvrir(parDossier[0].dossierId) } : {}) });
}

/** « Ouvrir » d'un toast de classement : on reste où l'on est, le dossier (ou son domaine) est à un clic. */
function actionOuvrir(dossierId: string): { libelle: string; faire: () => void } | undefined {
  const dom = domaineDuGeneral(dossierId);
  const cible = dom ? DOMAINE + dom.id : dossierId;
  return cible === selection ? undefined : { libelle: "Ouvrir", faire: () => choisir(cible) };
}

/** Suggestions affichées pour ces fils, « source>dossierId » (journal des classements). */
function proposeesDes(fils: GroupeAClasser[]): string[] {
  return [...new Set(fils.flatMap((g) => g.suggestions.map((s) => `${s.source.cle}>${s.dossierId}`)))];
}

async function classerFils(fils: GroupeAClasser[], dossierId: string, etat: EtatRattachement): Promise<void> {
  const b = await envoyer<BilanClassement>({ type: "classer", headerMessageIds: fils.flatMap(idsDuFil), dossierId, etat, proposees: proposeesDes(fils) });
  annoncerClassement(b, dossierId);
  if (b.conversations) proposerRegle(fils, dossierId, etat);
  if (b.erreurs) await chargerAClasser(); // ce qui n'a pas pu être classé reste dans la liste
  retirerFils(b.erreurs ? [] : fils.map((g) => g.cle), "classes");
}

function ouvrirClasserFils(fils: GroupeAClasser[]): void {
  if (!fils.length) return;
  const description =
    fils.length === 1
      ? `« ${fils[0].sujet || "(sans objet)"} » : le fil entier sera rattaché.`
      : `${fils.length} fils sélectionnés : chacun sera rattaché en entier.`;
  // Plusieurs fils : « En attente » (ou « Pour info ») seulement si chacun y irait ; sinon « À traiter ».
  const premier = etatParDefaut(fils[0]);
  const etat = fils.every((g) => etatParDefaut(g) === premier) ? premier : "a_traiter";
  ouvrirClasser(fils.flatMap(idsDuFil), description, etat, (b, dossierId) => {
    annoncerClassement(b, dossierId);
    if (b.conversations) proposerRegle(fils, dossierId, aClasserEtat ?? etat);
    void (b.erreurs ? chargerAClasser() : Promise.resolve())
      .then(() => retirerFils(b.erreurs ? [] : fils.map((g) => g.cle), "classes"))
      .catch(erreur);
  }, proposeesDes(fils), fils.length === 1 ? fils[0].suggestions : []);
}

async function ecarterFils(fils: GroupeAClasser[], oui: boolean): Promise<void> {
  await envoyer({ type: "ecarter", headerMessageIds: fils.flatMap(idsDuFil), ecarter: oui });
  avisAClasser = oui
    ? fils.length === 1 ? "Fil écarté (il reviendra si un nouveau mail y arrive)." : `${fils.length} fils écartés.`
    : "Fil remis à classer.";
  retirerFils(fils.map((g) => g.cle), oui ? "ecartes" : "remis");
}

/** Une ligne de « À classer » : un fil de mails, avec ses dossiers proposés. */
function ligneAClasser(g: GroupeAClasser): HTMLElement {
  const li = el("li", "conv a-classer");
  li.tabIndex = 0;
  li.dataset.cle = g.cle;
  const fil = el("div", "fil");
  fil.id = `fil-acl-${g.cle}`;

  const haut = el("div", "conv-haut");
  if (!g.ecarte) {
    const coche = el("input", "coche-fil");
    coche.type = "checkbox";
    coche.checked = cochesAClasser.has(g.cle);
    coche.setAttribute("aria-label", "Sélectionner ce fil");
    coche.addEventListener("change", () => {
      if (coche.checked) cochesAClasser.add(g.cle);
      else cochesAClasser.delete(g.cle);
      majBarreAClasser();
    });
    haut.append(coche);
  }
  const deplier = el("button", "deplier");
  deplier.setAttribute("aria-controls", fil.id);
  const basculer = (ouvert: boolean) => {
    deplier.replaceChildren(icone(ouvert ? "bas" : "droite", 14));
    deplier.setAttribute("aria-expanded", String(ouvert));
    deplier.setAttribute("aria-label", ouvert ? "Replier le fil" : "Déplier le fil");
    deplier.title = ouvert ? "Replier le fil" : "Afficher les mails du fil";
    fil.hidden = !ouvert;
    if (ouvert) afficherFilAClasser(g, fil);
  };
  deplier.addEventListener("click", () => {
    const ouvert = !depliesAClasser.has(g.cle);
    if (ouvert) depliesAClasser.add(g.cle);
    else depliesAClasser.delete(g.cle);
    basculer(ouvert);
  });
  basculer(depliesAClasser.has(g.cle));
  haut.append(deplier);

  const nonLus = g.mails.filter((m) => m.nonLu).length;
  if (nonLus) {
    li.classList.add("non-lu");
    const point = el("span", "point-non-lu");
    point.title = nonLus === 1 ? "1 mail non lu" : `${nonLus} mails non lus`;
    point.setAttribute("aria-label", point.title);
    haut.append(point);
  }
  const sujet = el("button", "conv-sujet", g.sujet || "(sans objet)");
  sujet.title = "Ouvrir le dernier mail du fil dans Thunderbird";
  sujet.addEventListener("click", async () => {
    const ok = await envoyer<boolean>({ type: "ouvrirMail", headerMessageId: g.mails[g.mails.length - 1].headerMessageId });
    if (!ok && !li.querySelector(".conv-erreur")) li.append(el("p", "conv-erreur", "Ce mail n'est plus dans Thunderbird."));
  });
  haut.append(sujet);
  haut.append(...pastillesComptes(comptesDuFil(g)));
  if (g.mails.every((m) => m.deMoi)) haut.append(el("span", "marque", "Envoyé"));
  if (g.detache) {
    const marque = el("span", "marque", "Détaché");
    marque.title = "Détaché de sa conversation : il reste ici jusqu'à ce qu'il soit classé ou écarté, même ancien";
    haut.append(marque);
  }
  if (g.raisonDiffusion) {
    const marque = el("span", "marque", g.raisonDiffusion);
    marque.title = "Raison du classement parmi les diffusions et envois automatiques";
    haut.append(marque);
  }
  if (g.suggestions[0]?.ambigue) {
    const marque = el("span", "marque", "2 dossiers possibles");
    marque.title = "Les deux premiers dossiers proposés sont aussi plausibles l'un que l'autre : à choisir à la main";
    haut.append(marque);
  }
  if (g.mails.length > 1) haut.append(el("span", "conv-nb", `${g.mails.length} mails`));
  haut.append(el("span", "conv-date", dateCourte(g.dernier)));

  const bas = el("div", "conv-bas");
  bas.append(el("span", "conv-qui", correspondantsDuFil(g)));
  const actions = el("div", "conv-actions");
  if (g.ecarte) {
    const remettre = el("button", "secondaire petit", "Remettre à classer");
    remettre.addEventListener("click", () => void ecarterFils([g], false).catch(erreur));
    actions.append(remettre);
  } else {
    for (const s of g.suggestions) {
      const d = donnees.dossiers.find((x) => x.id === s.dossierId);
      const dom = d && donnees.domaines.find((x) => x.id === d.domaineId);
      if (!d || !dom) continue;
      // Pleine : suggestion sûre ; au trait : probable.
      const b = el("button", `suggestion ${s.force}`);
      const p = marqueDomaine(dom);
      const general = d.id === dom.dossierGeneralId; // jamais nommé « Général »
      // Nom dans son propre élément : c'est lui qui se coupe (« … ») quand la pastille est trop étroite.
      b.append(p, el("span", "suggestion-nom", general ? nomDossier(d.id) : d.nom));
      b.title = `Classer dans ${general ? nomDossier(d.id) : `${dom.nom} › ${d.nom}`} (${s.raison}${s.force === "probable" ? ", suggestion probable" : ""})`;
      b.addEventListener("click", () => void classerFils([g], d.id, etatParDefaut(g)).catch(erreur));
      const corriger = avecIcone(el("button", "suggestion-ecarter"), "x", 12);
      corriger.title = "Suggestion incorrecte : l'écarter";
      corriger.setAttribute("aria-label", `Écarter la suggestion ${d.nom}`);
      corriger.addEventListener("click", (ev) => {
        ev.stopPropagation();
        menuSuggestion(corriger, g, s);
      });
      const groupeSugg = el("span", "groupe-suggestion");
      groupeSugg.append(b, corriger);
      actions.append(groupeSugg);
    }
    const classer = el("button", "secondaire petit", "Classer…");
    classer.title = "Choisir le dossier et l'état (touche C)";
    classer.addEventListener("click", () => ouvrirClasserFils([g]));
    const ecarter = el("button", "secondaire petit", "Écarter");
    ecarter.title = "Ce n'est pas pour un dossier : ne plus le proposer (touche E). Le mail n'est pas modifié.";
    ecarter.addEventListener("click", () => void ecarterFils([g], true).catch(erreur));
    actions.append(classer, ecarter);
  }
  bas.append(actions);
  li.append(haut, bas, fil);
  return li;
}

/** Menu du « × » d'une suggestion : pas pour ce fil, plus d'après cette source, retirer la personne. */
function menuSuggestion(ancre: HTMLElement, g: GroupeAClasser, s: GroupeAClasser["suggestions"][number]): void {
  document.querySelector(".menu-suggestion")?.remove();
  const menu = el("div", "menu-suggestion");
  menu.setAttribute("role", "menu");
  const [type, valeur] = [s.source.cle.slice(0, s.source.cle.indexOf(":")), s.source.cle.slice(s.source.cle.indexOf(":") + 1)];
  const fermer = () => {
    menu.remove();
    document.removeEventListener("click", dehors, true);
    document.removeEventListener("keydown", echap, true);
  };
  const dehors = (ev: Event) => {
    if (!menu.contains(ev.target as Node)) fermer();
  };
  const echap = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      fermer();
      ancre.focus();
    }
  };
  const choix = (libelle: string, aide: string, action: () => Promise<unknown>) => {
    const b = el("button", "", libelle);
    b.setAttribute("role", "menuitem");
    b.title = aide;
    b.addEventListener("click", () => {
      fermer();
      void action()
        .then(chargerAClasser)
        .then(() => {
          afficherArbre();
          afficherAClasser();
        })
        .catch(erreur);
    });
    menu.append(b);
  };
  choix("Pas pour ce fil", "Ne plus proposer ce dossier pour ce fil seulement", () =>
    envoyer({ type: "ecarterSuggestion", ecartee: { dossierId: s.dossierId, fil: g.cle }, refus: s.source.cle }),
  );
  if (type === "regle") {
    const b = el("button", "", "Gérer les règles…");
    b.setAttribute("role", "menuitem");
    b.addEventListener("click", () => {
      fermer();
      ouvrirOptionsSur("t-regles");
    });
    menu.append(b);
  } else {
    choix(`Ne plus proposer ce dossier d'après ${s.source.nom}`, "Réversible : Options (mode expert) → Classement → Règles de classement → Suggestions écartées", () =>
      envoyer({ type: "ecarterSuggestion", ecartee: { dossierId: s.dossierId, source: s.source.cle, nom: s.source.nom } }),
    );
  }
  if (type === "personne") {
    choix(`Retirer ${s.source.nom} de ce dossier`, "Il quitte les interlocuteurs du dossier (réversible depuis la fiche)", () =>
      envoyer({ type: "retirerDuDossier", dossierId: s.dossierId, email: valeur }),
    );
  }
  document.body.append(menu);
  const r = ancre.getBoundingClientRect();
  menu.style.top = `${r.bottom + window.scrollY + 4}px`;
  menu.style.left = `${Math.max(8, r.right + window.scrollX - menu.offsetWidth)}px`;
  setTimeout(() => {
    document.addEventListener("click", dehors, true);
    document.addEventListener("keydown", echap, true);
  });
  menu.querySelector("button")?.focus();
}

/** Les mails d'un fil de « À classer », lisibles sur place (comme le fil d'une conversation). */
function afficherFilAClasser(g: GroupeAClasser, fil: HTMLElement): void {
  const base = sujetDeBase(g.sujet);
  const ol = el("ol", "fil-mails");
  for (const m of g.mails) {
    const li = el("li");
    const b = el("button", m.deMoi ? "fil-mail moi" : "fil-mail");
    b.append(
      el("span", "fil-date", dateHeure(m.date)),
      el("span", "fil-auteur", m.deMoi ? "Moi" : nomParticipant(m.auteur)),
      ...pastillesComptes(m.compte ? [m.compte] : []),
    );
    if (m.deMoi && m.destinataires.length) b.append(el("span", "fil-sujet", `à ${participants(m.destinataires)}`));
    if (sujetDeBase(m.sujet) !== base) b.append(el("span", "fil-sujet", m.sujet));
    b.title = "Lire ce mail ici";
    b.setAttribute("aria-expanded", "false");
    const ouvrir = avecIcone(el("button", "fil-ouvrir"), "externe", 14);
    ouvrir.title = "Ouvrir dans Thunderbird";
    ouvrir.setAttribute("aria-label", "Ouvrir dans Thunderbird");
    ouvrir.addEventListener("click", async () => {
      const ok = await envoyer<boolean>({ type: "ouvrirMail", headerMessageId: m.headerMessageId });
      if (!ok) b.append(el("span", "conv-erreur", " introuvable"));
    });
    const zone = el("div", "fil-contenu");
    zone.hidden = true;
    let charge = false;
    b.addEventListener("click", async () => {
      const ouvert = zone.hidden;
      zone.hidden = !ouvert;
      li.classList.toggle("deplie", ouvert);
      b.setAttribute("aria-expanded", String(ouvert));
      if (ouvert && !charge) {
        charge = true;
        await remplirContenu(m.headerMessageId, zone);
      }
    });
    const ligne = el("div", "fil-ligne");
    ligne.append(b, ouvrir);
    li.append(ligne, zone);
    ol.append(li);
  }
  fil.replaceChildren(ol);
}

function listeAClasser(groupes: GroupeAClasser[], section: string): HTMLElement {
  const ul = el("ul", "convs");
  ul.dataset.section = section;
  ul.append(...groupes.map(ligneAClasser));
  // Clavier : ↑↓ d'un fil à l'autre, Entrée = premier dossier proposé, C = Classer…, E = Écarter, Espace = cocher.
  ul.addEventListener("keydown", (ev) => {
    const li = ev.target as HTMLElement;
    // Pas sur Ctrl+C et autres raccourcis.
    if (!li.matches("li.a-classer") || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const g = vueAClasser?.groupes.find((x) => x.cle === li.dataset.cle);
    if (!g) return;
    const voisin = (sens: 1 | -1) => {
      const lignes = [...ul.querySelectorAll<HTMLElement>("li.a-classer")];
      lignes[lignes.indexOf(li) + sens]?.focus();
    };
    const touche = ev.key.toLowerCase();
    // Après un classement ou un écart, la liste est redessinée : le fil suivant prend la place.
    focusAClasser = { section, index: [...ul.querySelectorAll("li.a-classer")].indexOf(li) };
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      focusAClasser = null;
      voisin(ev.key === "ArrowDown" ? 1 : -1);
    } else if (g.ecarte) {
      focusAClasser = null;
      return;
    }
    else if (ev.key === "Enter") {
      // Entrée ne classe d'office que sur une suggestion sûre ; sinon « Classer… ».
      const suggestion = li.querySelector<HTMLButtonElement>(".suggestion.sure:first-child");
      if (suggestion && suggestion === li.querySelector(".suggestion")) suggestion.click();
      else ouvrirClasserFils([g]);
    } else if (touche === "c") ouvrirClasserFils([g]);
    else if (touche === "e") void ecarterFils([g], true).catch(erreur);
    else if (ev.key === " ") {
      focusAClasser = null;
      li.querySelector<HTMLInputElement>(".coche-fil")?.click();
    } else {
      focusAClasser = null;
      return;
    }
    ev.preventDefault();
  });
  return ul;
}

/** Barres de sélection des sections affichées (refaites à chaque affichage). */
let barresAClasser: (() => void)[] = [];

function majBarreAClasser(): void {
  for (const maj of barresAClasser) maj();
}

/**
 * Barre d'une section d'« À classer » : tout cocher, classer ou écarter la sélection (fils cochés
 * de cette section seulement), et des boutons en plus (« Tout classer »).
 */
function barreSectionAClasser(fils: GroupeAClasser[], redessiner: () => void, avant: HTMLElement[] = []): HTMLElement {
  const coches = () => fils.filter((g) => cochesAClasser.has(g.cle));
  const tout = el("input", "coche-fil");
  tout.type = "checkbox";
  tout.setAttribute("aria-label", "Tout sélectionner dans cette section");
  tout.addEventListener("change", () => {
    for (const g of fils) {
      if (tout.checked) cochesAClasser.add(g.cle);
      else cochesAClasser.delete(g.cle);
    }
    redessiner();
  });
  const libelle = el("label", "tout-cocher");
  const nonLus = fils.filter((g) => g.mails.some((m) => m.nonLu)).length;
  libelle.append(tout, document.createTextNode(` ${fils.length} fil${fils.length > 1 ? "s" : ""}${nonLus ? `, dont ${nonLus} non lu${nonLus > 1 ? "s" : ""}` : ""}`));
  const classer = el("button", "secondaire petit", "Classer la sélection…");
  classer.addEventListener("click", () => ouvrirClasserFils(coches()));
  const ecarter = el("button", "secondaire petit", "Écarter la sélection");
  ecarter.addEventListener("click", () => void ecarterFils(coches(), true).catch(erreur));
  const barre = el("div", "barre-a-classer");
  barre.append(libelle, ...avant, classer, ecarter, el("span", "aide", "Clavier : ↑↓ · Entrée = dossier proposé · C = Classer… · E = Écarter"));
  const maj = () => {
    const n = coches().length;
    tout.checked = !!fils.length && n === fils.length;
    tout.indeterminate = n > 0 && n < fils.length;
    classer.disabled = ecarter.disabled = !n;
    classer.textContent = n ? `Classer la sélection (${n})…` : "Classer la sélection…";
  };
  barresAClasser.push(maj);
  maj();
  return barre;
}

/** Première suggestion d'un fil (dossier existant), si elle est sûre : c'est elle qu'Entrée et « Tout classer » suivent. */
function suggestionSure(g: GroupeAClasser): GroupeAClasser["suggestions"][number] | undefined {
  const s = g.suggestions.find((x) => donnees.dossiers.some((d) => d.id === x.dossierId));
  return s?.force === "sure" ? s : undefined;
}

/** « Tout classer » : chaque fil dans son dossier proposé (suggestion sûre), un seul « Annuler ». */
async function toutClasser(fils: GroupeAClasser[]): Promise<void> {
  const lots: LotClassement[] = [];
  for (const g of fils) {
    const s = suggestionSure(g);
    if (s) lots.push({ headerMessageIds: idsDuFil(g), dossierId: s.dossierId, etat: etatParDefaut(g), proposees: proposeesDes([g]) });
  }
  if (!lots.length) return;
  const b = await envoyer<BilanClassement>({ type: "classerLots", lots });
  const n = b.conversations;
  const k = b.dossiers ?? 0;
  toast({
    message:
      `${n === 1 ? "1 conversation classée" : `${n} conversations classées`} dans ${k === 1 ? "1 dossier" : `${k} dossiers`}.` +
      (b.erreurs ? ` ${b.erreurs} mail(s) introuvable(s) ou en erreur : voir la console.` : ""),
    icone: "dossier",
    annulations: [b.annulation],
    apresAnnulation: toutRedessiner,
  });
  if (b.erreurs) await chargerAClasser(); // ce qui n'a pas pu être classé reste dans la liste
  retirerFils(b.erreurs ? [] : fils.map((g) => g.cle), "classes");
}

/** « 01/12/2026 » à partir de « 2026-12-01 ». */
function dateLongue(jour: string): string {
  return new Date(`${jour}T12:00`).toLocaleDateString("fr-FR");
}

/** Aujourd'hui en AAAA-MM-JJ (heure locale). */
function aujourdhuiJour(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Période d'« À classer » (mêmes réglages que dans Options) : saisie ouverte ou non. */
let saisieDebutOuverte = false;

/** AAAA-MM-JJ (heure locale) il y a `jours` jours. */
function ilYA(jours: number): string {
  const d = new Date(Date.now() - jours * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Une seule période (12/12/2026) : « les N derniers jours » ou « depuis le … » (60 jours au plus).
 * Fermée : une phrase et « Changer » ; ouverte : les deux choix.
 */
function ligneDebutAClasser(vue: VueAClasser): HTMLElement {
  const ligne = el("div", "debut-a-classer");
  if (!saisieDebutOuverte) {
    const changer = el("button", "lien", "Changer");
    changer.addEventListener("click", () => {
      saisieDebutOuverte = true;
      afficherAClasser();
      contenu.querySelector<HTMLElement>(".debut-a-classer input:checked")?.focus();
    });
    const texte = vue.debut
      ? vue.debutEffectif !== vue.debut
        ? `Période : depuis le ${dateLongue(vue.debutEffectif)} (date choisie, le ${dateLongue(vue.debut)}, ramenée à ${JOURS_A_CLASSER_MAX} jours)`
        : `Période : depuis le ${dateLongue(vue.debut)}`
      : `Période : les ${vue.jours} derniers jours (depuis le ${dateLongue(ilYA(vue.jours))})`;
    ligne.append(el("span", "", texte), changer);
    return ligne;
  }
  const nom = "periode-a-classer-vue";
  const choixJours = el("input");
  choixJours.type = "radio";
  choixJours.name = nom;
  choixJours.id = "periode-jours-vue";
  choixJours.checked = !vue.debut;
  const jours = el("input");
  jours.type = "number";
  jours.min = "1";
  jours.max = String(JOURS_A_CLASSER_MAX);
  jours.value = String(vue.jours);
  jours.setAttribute("aria-label", "Nombre de jours");
  jours.addEventListener("focus", () => (choixJours.checked = true));
  const lJours = el("label", "", "Les");
  lJours.htmlFor = choixJours.id;

  const choixDate = el("input");
  choixDate.type = "radio";
  choixDate.name = nom;
  choixDate.id = "periode-date-vue";
  choixDate.checked = !!vue.debut;
  const date = el("input");
  date.type = "date";
  date.max = aujourdhuiJour();
  date.min = ilYA(JOURS_A_CLASSER_MAX);
  date.value = vue.debut || aujourdhuiJour();
  date.setAttribute("aria-label", "Date de début");
  date.addEventListener("focus", () => (choixDate.checked = true));
  const lDate = el("label", "", "Depuis le");
  lDate.htmlFor = choixDate.id;

  const appliquer = el("button", "secondaire petit", "Appliquer");
  appliquer.title = "Les mails ne sont pas modifiés ; la période se règle aussi dans Options";
  appliquer.addEventListener("click", () => {
    if (choixDate.checked) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value)) return date.focus();
      void appliquerPeriode({ debutAClasser: date.value }).catch(erreur);
    } else {
      const n = Number(jours.value);
      if (!Number.isInteger(n) || n < 1 || n > JOURS_A_CLASSER_MAX) return jours.focus();
      void appliquerPeriode({ joursAClasser: n, debutAClasser: "" }).catch(erreur);
    }
  });
  const annuler = el("button", "lien", "Annuler");
  annuler.addEventListener("click", () => {
    saisieDebutOuverte = false;
    afficherAClasser();
  });
  const groupe = (...x: HTMLElement[]) => {
    const g = el("span", "choix-periode");
    g.append(...x);
    return g;
  };
  ligne.setAttribute("role", "group");
  ligne.setAttribute("aria-label", "Période d'« À classer »");
  ligne.append(
    el("span", "", "Période :"),
    groupe(choixJours, lJours, jours, el("span", "", "derniers jours")),
    groupe(choixDate, lDate, date),
    appliquer,
    annuler,
  );
  return ligne;
}

async function appliquerPeriode(reglages: Partial<Reglages>): Promise<void> {
  await envoyer({ type: "modifierReglages", reglages });
  saisieDebutOuverte = false;
  await chargerAClasser();
  afficherArbre();
  if (selection === A_CLASSER) afficherAClasser();
}

/** « Plus tard » sur l'encart « Reprendre vos dossiers Thunderbird » d'« À classer ». */
const CLE_ENCART_DOSSIERS_TB = "argos.encartDossiersTb";

/** Rappel « Reprendre des dossiers… » d'« À décider » : masqué jusqu'à cette date (ISO). */
const CLE_RAPPEL_DOSSIERS_TB = "argos.rappelDossiersTb";
/** Fils dans « À décider » à partir desquels le rappel s'affiche. */
const SEUIL_RAPPEL_DOSSIERS_TB = 5;

/** Le grand encart des débuts : tant qu'aucun dossier Thunderbird n'est associé (et sans « Plus tard »). */
function avecEncartDossiersTb(vue: VueAClasser): boolean {
  return !vue.associationsTb && localStorage.getItem(CLE_ENCART_DOSSIERS_TB) !== "plusTard";
}

/** « À classer » : l'encart des débuts (null ensuite : le bouton de l'en-tête prend le relais). */
function encartDossiersTb(vue: VueAClasser): HTMLElement | null {
  if (!avecEncartDossiersTb(vue)) return null;
  const zone = el("div", "encart-dossiers-tb");
  zone.append(icone("boite", 22));
  const texte = el("div", "encart-dossiers-tb-texte");
  texte.append(
    el("strong", "", "Vous rangez déjà vos mails dans des dossiers Thunderbird ?"),
    el("span", "", "Argos peut les reprendre : chaque dossier Thunderbird rejoint un dossier d'Argos, puis les mails que vous y rangez suivent."),
  );
  const go = el("button", "primaire", "Reprendre vos dossiers");
  go.type = "button";
  go.addEventListener("click", () => choisir(DOSSIERS_TB));
  const plusTard = el("button", "secondaire", "Plus tard");
  plusTard.type = "button";
  plusTard.title = "L'encart ne reviendra pas ; le bouton reste en haut de cette vue, et dans Options → Dossiers Thunderbird";
  plusTard.addEventListener("click", () => {
    localStorage.setItem(CLE_ENCART_DOSSIERS_TB, "plusTard");
    afficherAClasser();
  });
  const boutons = el("div", "encart-dossiers-tb-boutons");
  boutons.append(go, plusTard);
  zone.append(texte, boutons);
  return zone;
}

/** Bouton de l'en-tête d'« À classer » (après l'encart des débuts). */
function boutonDossiersTb(): HTMLElement {
  const b = avecIcone(el("button", "secondaire petit", "Reprendre des dossiers Thunderbird…"), "boite", 14);
  b.type = "button";
  b.title = "Les mails déjà rangés dans vos dossiers Thunderbird rejoignent des dossiers d'Argos, en une fois, puis au fil de l'eau";
  b.addEventListener("click", () => choisir(DOSSIERS_TB));
  return b;
}

/** Rappel en tête d'« À décider » quand beaucoup de fils n'ont pas de dossier évident (« × » : 30 jours). */
function rappelDossiersTb(vue: VueAClasser, nbADecider: number): HTMLElement | null {
  if (nbADecider < SEUIL_RAPPEL_DOSSIERS_TB || avecEncartDossiersTb(vue)) return null;
  const jusque = localStorage.getItem(CLE_RAPPEL_DOSSIERS_TB);
  if (jusque && jusque > new Date().toISOString()) return null;
  const p = el("p", "rappel-dossiers-tb");
  p.append(icone("boite", 16), el("span", "", "Beaucoup de mails sans dossier évident. Vous les rangez déjà dans Thunderbird ? "));
  const go = el("button", "lien", "Reprendre des dossiers…");
  go.type = "button";
  go.addEventListener("click", () => choisir(DOSSIERS_TB));
  const masquer = avecIcone(el("button", "retirer"), "x", 14);
  masquer.type = "button";
  masquer.title = "Ne plus le rappeler pendant 30 jours (le bouton reste en haut de la vue)";
  masquer.setAttribute("aria-label", masquer.title);
  masquer.addEventListener("click", () => {
    localStorage.setItem(CLE_RAPPEL_DOSSIERS_TB, new Date(Date.now() + 30 * 864e5).toISOString());
    p.remove();
  });
  p.querySelector("span")!.append(go);
  p.append(masquer);
  return p;
}

/** « À classer » : sections en tuiles (défaut) ou en liste, comme Aujourd'hui. */
const CLE_AFFICHAGE_ACLASSER = "argos.aClasserAffichage";
const CLE_TUILE_ACLASSER = "argos.aClasserTuile";
const CLE_SECTIONS_ACLASSER = "argos.aClasserSections";
/** En liste : sections repliées par défaut. */
const REPLIEES_ACLASSER = new Set(["diffusions", "ecartes"]);

/** Fil retenu par les filtres d'« À classer » (période, sens du dernier mail, non lus, objet et correspondants). */
function filRetenu(g: GroupeAClasser, f: FiltresListe): boolean {
  if (!dansPeriode(f, g.dernier)) return false;
  const dernier = g.mails[g.mails.length - 1];
  if (f.sens === "moi" && !dernier?.deMoi) return false;
  if (f.sens === "recus" && dernier?.deMoi) return false;
  if (f.nonLus && !g.mails.some((m) => m.nonLu)) return false;
  return correspondTexte(f, [g.sujet, ...g.mails.flatMap((m) => [m.auteur, ...m.destinataires])].join(" "));
}

function afficherAClasser(): void {
  const vue = vueAClasser;
  if (!vue) return;
  const avant = document.activeElement;
  const redessiner = () => afficherAClasser();
  // Filtres de la vue : les sections, leurs chiffres et les actions groupées ne portent que sur ce qui reste.
  const fa = filtresDe("aClasser");
  const filtrer = (l: GroupeAClasser[]) => trier(l.filter((g) => filRetenu(g, fa)), fa, (g) => g.dernier);
  const tousFils = aTrier().filter(filDuCompte);
  const toutesDiffusions = vue.groupes.filter((g) => !g.ecarte && g.diffusion && filDuCompte(g));
  const tousEcartes = vue.groupes.filter((g) => g.ecarte && filDuCompte(g));
  const fils = filtrer(tousFils);
  // Détachés d'abord (même avec une suggestion sûre), puis sûrs, puis le reste.
  const detaches = fils.filter((g) => g.detache);
  const prets = fils.filter((g) => !g.detache && suggestionSure(g));
  const aDecider = fils.filter((g) => !g.detache && !suggestionSure(g));
  const diffusions = filtrer(toutesDiffusions);
  const ecartes = filtrer(tousEcartes);
  const total = tousFils.length + toutesDiffusions.length + tousEcartes.length;
  const affiches = fils.length + diffusions.length + ecartes.length;
  // Cases cochées de fils qui ne sont plus là : oubliées.
  for (const c of [...cochesAClasser]) if (!fils.some((g) => g.cle === c) && !diffusions.some((g) => g.cle === c)) cochesAClasser.delete(c);
  barresAClasser = [];

  const tuiles = localStorage.getItem(CLE_AFFICHAGE_ACLASSER) !== "liste";
  // Première fois en tuiles : « Prêts à classer » s'il y en a, sinon « À décider ».
  if (tuiles && localStorage.getItem(CLE_TUILE_ACLASSER) === null) localStorage.setItem(CLE_TUILE_ACLASSER, prets.length ? "prets" : "aDecider");
  const optionsSections: OptionsSectionsVue = { tuiles, cleTuile: CLE_TUILE_ACLASSER, cleSections: CLE_SECTIONS_ACLASSER, repliees: REPLIEES_ACLASSER };
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  const nonLus = (l: GroupeAClasser[]) => l.filter((g) => g.mails.some((m) => m.nonLu)).length;

  const entete = el("div", "entete-aujourdhui");
  const actionsEntete = el("div", "entete-actions");
  if (!avecEncartDossiersTb(vue)) actionsEntete.append(boutonDossiersTb());
  actionsEntete.append(basculeAffichageFiche(redessiner, CLE_AFFICHAGE_ACLASSER, "Affichage d'« À classer »"));
  entete.append(el("h1", "titre-manuscrit", "À classer"), actionsEntete);
  const elements: HTMLElement[] = [
    entete,
    el(
      "p",
      "aide",
      "Mails de la boîte de réception et des Envoyés, sur la période ci-dessous, qui ne sont dans aucun dossier. " +
        "Classer rattache le fil entier ; Écarter le retire de cette liste. Les mails ne sont jamais modifiés. " +
        "Un mail rangé par un filtre dans un autre dossier Thunderbird n'apparaît pas ici : associez ce dossier à un dossier d'Argos (« Reprendre des dossiers Thunderbird… »).",
    ),
    ligneDebutAClasser(vue),
    ...[encartDossiersTb(vue)].filter((x): x is HTMLElement => !!x),
    ...barreComptes(redessiner),
  ];
  const avis = el("p", "message", avisAClasser);
  avis.setAttribute("role", "status");
  avisAClasser = "";
  if (regleProposee && avis.textContent) {
    const regle = regleProposee;
    const b = el("button", "lien", "Toujours classer ainsi…");
    b.title = "Créer une règle d'après ce mail (expéditeur, dossier, état), à ajuster avant d'enregistrer";
    b.addEventListener("click", () =>
      ouvrirEditeurRegle({
        regle,
        donnees,
        comptes,
        apres: () => {
          avisAClasser = "Règle enregistrée (Options → Règles de classement).";
          void chargerAClasser().then(() => {
            afficherArbre();
            afficherAClasser();
          }, erreur);
        },
      }),
    );
    avis.append(" ", b);
  }
  regleProposee = null;
  elements.push(avis, ...encartApprentissage(vue));
  if (!tousFils.length) elements.push(el("p", "vide", "Rien à classer : tous les mails récents sont dans un dossier ou écartés."));

  // Filtres : un seul pour toute la vue, montré en tête de la section ouverte (en tuiles, chaque section
  // a sa copie de la barre, seule celle de la tuile choisie est visible ; en liste, la première seulement).
  const avecFiltres = total >= SEUIL_FILTRES || filtresActifs(fa);
  const filtrees = filtresActifs(fa);
  let barreFiltresPosee = false;
  const barreDeSection = (l: GroupeAClasser[]) => {
    if (!avecFiltres || (!l.length && !filtrees) || (!tuiles && barreFiltresPosee)) return [];
    barreFiltresPosee = true;
    return [barreFiltres(fa, { cle: "aClasser", total, affiches, aClasser: true, changer: redessiner })];
  };

  /** Corps d'une section : filtres, barre, liste (ou message si vide), aide éventuelle. */
  const corps = (cle: string, l: GroupeAClasser[], vide: string, opts: { avant?: HTMLElement[]; barre?: boolean; tete?: HTMLElement | null } = {}) => {
    const div = el("div");
    if (opts.tete) div.append(opts.tete);
    div.append(...barreDeSection(l));
    if (!l.length) {
      div.append(el("p", "vide", filtrees ? "Aucun fil avec ces filtres." : vide));
      return div;
    }
    if (opts.barre !== false) div.append(barreSectionAClasser(l, redessiner, opts.avant));
    div.append(listeAClasser(l, cle));
    return div;
  };

  // « Tout classer » : fils cochés de la section s'il y en a, sinon tous.
  const dossiersPrets = new Set(prets.map((g) => suggestionSure(g)!.dossierId)).size;
  const tout = el("button", "primaire petit");
  tout.type = "button";
  const majTout = () => {
    const coches = prets.filter((g) => cochesAClasser.has(g.cle));
    const cible = coches.length ? coches : prets;
    const k = new Set(cible.map((g) => suggestionSure(g)!.dossierId)).size;
    // Avec un filtre, « Tout » ne vise que les fils affichés, et le bouton le dit.
    tout.textContent = coches.length
      ? `Classer les ${pluriel(coches.length, "fil")} cochés (${pluriel(k, "dossier")})`
      : filtresActifs(fa)
        ? `${cible.length > 1 ? `Classer les ${cible.length} fils affichés` : "Classer le fil affiché"} (${pluriel(k, "dossier")})`
        : `Tout classer (${pluriel(cible.length, "fil")}, ${pluriel(k, "dossier")})`;
    tout.title = "Chaque fil dans son dossier proposé, avec l'état habituel (En attente si vous avez écrit le dernier mail). Un seul « Annuler » pour tout.";
  };
  majTout();
  barresAClasser.push(majTout);
  tout.addEventListener("click", () => {
    const coches = prets.filter((g) => cochesAClasser.has(g.cle));
    tout.disabled = true;
    void toutClasser(coches.length ? coches : prets).catch((e) => {
      tout.disabled = false;
      erreur(e);
    });
  });

  const sections: HTMLDetailsElement[] = [];
  const defs: TuileFiche[] = [];
  /** Règle de chaque section, rappelée en tête et en infobulle de la tuile. */
  const AIDES: Record<string, AideSection> = {
    prets: {
      texte:
        "Fils dont le premier dossier proposé est sûr (établissement reconnu, interlocuteur habituel d'un dossier, règle) sans autre dossier aussi plausible. " +
        "« Tout classer » met chacun dans ce dossier : En attente si vous avez écrit le dernier mail, sinon À traiter.",
    },
    aDecider: {
      texte:
        "Fils sans proposition sûre : aucun dossier proposé, seulement des propositions probables, ou deux dossiers aussi plausibles. " +
        `Une personne présente dans ${PERSONNE_TRANSVERSALE_DOSSIERS} dossiers ou plus (secrétariat, inspection…) ne suffit pas à rendre un dossier sûr. À classer ou à écarter à la main.`,
    },
    detaches: { texte: "Mails détachés de leur conversation : ils restent ici, quelle que soit leur date, jusqu'à ce qu'ils soient classés ou écartés." },
    diffusions: {
      texte:
        "Fils auxquels vous n'avez pas répondu et dont tous les mails sont des listes de diffusion, des envois en masse, " +
        `des adresses automatiques (no-reply…) ou adressés à plus de ${vue.seuilDiffusion} destinataires. Ils se classent (en Pour info) ou s'écartent comme les autres.`,
      carte: "t-annuaire",
    },
    ecartes: { texte: "Fils que vous avez écartés. Ils reviennent dans « À classer » si un nouveau mail y arrive ; sinon ils sont oubliés au bout de 90 jours." },
  };
  const ajouter = (cle: string, titre: string, l: GroupeAClasser[], contenu: HTMLElement, def: Omit<TuileFiche, "cle" | "titre" | "vide">) => {
    const sec = sectionVue(cle, `${titre} (${l.length})`, contenu, optionsSections, AIDES[cle]);
    // En liste, une section vide facultative n'est pas montrée (en tuiles, sa tuile reste, grisée).
    if (!tuiles && !l.length && !["prets", "aDecider"].includes(cle)) sec.hidden = true;
    sections.push(sec);
    const resume = def.resume;
    defs.push({ cle, titre, vide: () => !l.length, aide: AIDES[cle]?.texte, ...def, ...(filtrees ? { resume: () => `${resume()} · filtré` } : {}) });
  };

  ajouter("prets", "Prêts à classer", prets, corps("prets", prets, "Aucun fil avec une suggestion sûre.", { avant: [tout] }), {
    icone: "coche",
    resume: () => (prets.length ? `${pluriel(prets.length, "fil")} · ${pluriel(dossiersPrets, "dossier")}` : "Aucune suggestion sûre"),
  });
  const nlDecider = nonLus(aDecider);
  ajouter("aDecider", "À décider", aDecider, corps("aDecider", aDecider, "Rien à décider.", { tete: rappelDossiersTb(vue, aDecider.length) }), {
    icone: "drapeau",
    resume: () => (aDecider.length ? `${pluriel(aDecider.length, "fil")}${nlDecider ? ` · ${nlDecider} non lu${nlDecider > 1 ? "s" : ""}` : ""}` : "Rien à décider"),
    alerte: () => nlDecider > 0,
  });
  ajouter("detaches", "Détachés", detaches,
    corps("detaches", detaches, "Aucun mail détaché à reclasser."), {
      icone: "ciseaux",
      resume: () => (detaches.length ? `${pluriel(detaches.length, "fil")} à reclasser` : "Aucun"),
      alerte: () => detaches.length > 0,
    });
  ajouter("diffusions", "Diffusions", diffusions,
    corps("diffusions", diffusions, "Aucune diffusion ni envoi automatique."), {
      icone: "personnes",
      resume: () => (diffusions.length ? `${pluriel(diffusions.length, "fil")}` : "Aucune"),
    });
  ajouter("ecartes", "Écartés", ecartes, corps("ecartes", ecartes, "Aucun fil écarté.", { barre: false }), {
    icone: "archive",
    resume: () => (ecartes.length ? `${pluriel(ecartes.length, "fil")}` : "Aucun"),
  });

  const grille = tuiles ? grilleTuiles(sections, defs, CLE_TUILE_ACLASSER, "Sections d'« À classer »") : null;
  if (grille) elements.push(grille.element);
  elements.push(...sections);

  const rafraichir = el("button", "secondaire petit", "Relire les mails");
  rafraichir.addEventListener("click", () => {
    rafraichir.disabled = true;
    void chargerAClasser().then(() => {
      afficherArbre();
      afficherAClasser();
    }, erreur);
  });
  const bas = el("div", "boutons-bas");
  bas.append(rafraichir);
  elements.push(bas);
  contenu.replaceChildren(...elements);
  rendreFocusFiltre("aClasser", avant);

  if (focusAClasser) {
    const { section, index } = focusAClasser;
    focusAClasser = null;
    const lignes = contenu.querySelectorAll<HTMLElement>(`ul[data-section="${section}"] li.a-classer`);
    const cible = lignes[Math.min(index, lignes.length - 1)];
    queueMicrotask(() => cible?.focus());
  }
}

// ---------------------------------------------------------------------------
// Formulaire « Nouveau dossier »
// ---------------------------------------------------------------------------

/** Saisies des champs propres du domaine choisi dans le formulaire. */
let nvSaisies: { champ: ChampPropre; saisie: SaisieChamp }[] = [];

function afficherChampsNouveau(): void {
  const dom = donnees.domaines.find((x) => x.id === nvDomaine.value);
  nvSaisies = (dom?.champs ?? []).filter((x) => !x.masque).map((champ) => ({ champ, saisie: champSaisie(champ, "") }));
  nvMasques.clear();
  nvChamps.replaceChildren(
    ...nvSaisies.map(({ champ, saisie }) => {
      const ligne = el("div", "nv-champ");
      ligne.dataset.champ = champ.id;
      const l = el(saisie.simple ? "label" : "div", "saisie");
      l.append(el("span", "", champ.label), saisie.element);
      const note = noteDeSaisie(champ, saisie);
      if (note) l.append(note);
      const masquer = avecIcone(el("button", "retirer"), "x", 14);
      masquer.type = "button";
      masquer.title = `Ne pas afficher « ${champ.label} » dans ce dossier (le domaine ne change pas)`;
      masquer.setAttribute("aria-label", masquer.title);
      masquer.addEventListener("click", () => {
        nvMasques.add(champ.id);
        majMasquesNouveau();
      });
      ligne.append(l, masquer);
      return ligne;
    }),
  );
  majMasquesNouveau();
}

/** Champs cachés du dossier en cours de création. */
const nvMasques = new Set<string>();

function majMasquesNouveau(): void {
  for (const ligne of nvChamps.querySelectorAll<HTMLElement>(".nv-champ")) ligne.hidden = nvMasques.has(ligne.dataset.champ ?? "");
  const zone = document.getElementById("nv-masques") as HTMLElement;
  zone.hidden = !nvMasques.size;
  zone.replaceChildren(
    el("span", "aide", `Champs masqués (${nvMasques.size}) :`),
    ...nvSaisies
      .filter(({ champ }) => nvMasques.has(champ.id))
      .map(({ champ }) => {
        const b = el("button", "filtre", `+ ${champ.label}`);
        b.type = "button";
        b.title = "Remettre ce champ";
        b.addEventListener("click", () => {
          nvMasques.delete(champ.id);
          majMasquesNouveau();
        });
        return b;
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
  for (const { champ, saisie } of nvSaisies) {
    const v = saisie.lire();
    if (v) valeurs[champ.id] = v;
  }
  try {
    const d = await envoyer<Dossier>({ type: "creerDossier", domaineId: nvDomaine.value, nom, valeurs, champsMasques: [...nvMasques] });
    // Créé pendant un classement ou un déplacement : on reste où l'on est (le toast propose « Ouvrir »).
    const pendantUnClassement = !!apresCreation;
    if (apresCreation) await apresCreation(d);
    apresCreation = null;
    dlg.close();
    if (pendantUnClassement) return void (await charger());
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
/** Mails en cours de classement (« À classer ») : la même fenêtre, avec tous les domaines et l'état. */
let aClasserDlg: {
  ids: string[];
  etat: EtatRattachement;
  /** Suggestions affichées pour ces fils (journal des classements). */
  proposees: string[];
  apres: (b: BilanClassement, dossierId: string) => void;
} | null = null;
/**
 * Choix d'un dossier pour autre chose qu'un mail (rendez-vous, déplacement) : pas d'état.
 * `domaines` : seulement ces domaines ; `general` : libellé du Général (absent : pas de Général).
 */
let aChoisirDlg: { apres: (dossierId: string) => void; domaines?: Set<string>; general?: string } | null = null;

interface OptionsChoixDossier {
  titre?: string;
  /** Domaines proposés (absent : tous). */
  domaines?: string[];
  /** Domaine choisi d'office dans les filtres. */
  domaine?: string;
  /** Proposer le Général de chaque domaine, sous ce libellé (« sans dossier précis »). */
  general?: string;
}

/** Rendez-vous, déplacement : choisir un dossier (même fenêtre que « Classer… »). */
function choisirDossierPour(description: string, apres: (dossierId: string) => void, opts: OptionsChoixDossier = {}): void {
  aDeplacer = null;
  aClasserDlg = null;
  aChoisirDlg = { apres, ...(opts.domaines ? { domaines: new Set(opts.domaines) } : {}), ...(opts.general ? { general: opts.general } : {}) };
  clTitre.textContent = opts.titre ?? "Rattacher à un dossier";
  montrerDomaineRapide(false);
  clNouveauDomaine.hidden = true;
  (document.getElementById("cl-nouveau") as HTMLElement).hidden = true;
  clSujet.textContent = description;
  clEtatsBloc.hidden = true;
  clQ.value = "";
  preparerAideClasser();
  if (opts.domaine && (!opts.domaines || opts.domaines.includes(opts.domaine))) filtresClasser.domaine = opts.domaine;
  afficherChoixDeplacer();
  dlgDeplacer.showModal();
  clQ.focus();
}

function ouvrirDeplacer(l: LigneConversation): void {
  aDeplacer = l;
  aClasserDlg = null;
  aChoisirDlg = null;
  // Son domaine est en tête : déplié d'office s'il est grand.
  if (l.domaineId) depliesClasser.add(l.domaineId);
  (document.getElementById("cl-nouveau") as HTMLElement).hidden = false;
  clTitre.textContent = domaineDuGeneral(l.dossierId) ? "Attribuer à un dossier" : "Déplacer vers un autre dossier";
  montrerDomaineRapide(false);
  clNouveauDomaine.hidden = true;
  clSujet.textContent = `« ${l.conversation.sujet || "(sans objet)"} » — actuellement dans ${nomDossier(l.dossierId)}. Tous les domaines sont proposés, le sien en tête.`;
  clEtatsBloc.hidden = true;
  clQ.value = "";
  preparerAideClasser(l.conversation.id);
  afficherChoixDeplacer();
  dlgDeplacer.showModal();
  clQ.focus();
}

/** « Classer… » : choisir le dossier (tous domaines) et l'état des conversations de ces mails. */
function ouvrirClasser(
  ids: string[],
  description: string,
  etat: EtatRattachement,
  apres: (b: BilanClassement, dossierId: string) => void,
  proposees: string[] = [],
  suggestions: SuggestionClassement[] = [],
): void {
  aDeplacer = null;
  aChoisirDlg = null;
  (document.getElementById("cl-nouveau") as HTMLElement).hidden = false;
  aClasserDlg = { ids, etat, proposees, apres };
  clTitre.textContent = "Classer dans un dossier";
  montrerDomaineRapide(false);
  clNouveauDomaine.hidden = false;
  clSujet.textContent = description;
  clEtatsBloc.hidden = false;
  afficherEtatsClasser();
  clQ.value = "";
  preparerAideClasser(undefined, suggestions);
  afficherChoixDeplacer();
  dlgDeplacer.showModal();
  clQ.focus();
}

function afficherEtatsClasser(): void {
  const c = aClasserDlg;
  if (!c) return;
  clEtats.replaceChildren(
    ...ETATS_RATTACHEMENT.map((e) => {
      const b = el("button", e.id === c.etat ? "etat actif" : "etat", e.label);
      b.type = "button";
      b.dataset.etat = e.id;
      b.setAttribute("aria-pressed", String(e.id === c.etat));
      b.addEventListener("click", () => {
        c.etat = e.id;
        afficherEtatsClasser();
        clQ.focus();
      });
      return b;
    }),
  );
}

/** Domaines dépliés dans la fenêtre « Classer… » (au-delà de SEUIL_REPLI dossiers, repliés sans recherche). */
const depliesClasser = new Set<string>();

/** Filtres de la fenêtre « Classer… » / « Attribuer… » (remis à zéro à chaque ouverture). */
const filtresClasser = { domaine: "", clos: false };
/** Suggestions et récents de la fenêtre ouverte (`aideClasser`, ou les suggestions d'un fil d'« À classer »). */
let aideClasser: { suggestions: { dossierId: string; force: "sure" | "probable"; raison: string; ambigue?: true }[]; recents: string[] } = {
  suggestions: [],
  recents: [],
};
/** Ouverture en cours : une réponse arrivée après la fermeture ou une autre ouverture est ignorée. */
let ouvertureClasser = 0;

/** Prépare les filtres et lit suggestions et récents (la liste s'affiche tout de suite, puis se complète). */
function preparerAideClasser(conversationId?: string, suggestions: SuggestionClassement[] = []): void {
  filtresClasser.domaine = "";
  filtresClasser.clos = false;
  aideClasser = { suggestions, recents: [] };
  const tour = ++ouvertureClasser;
  void envoyer<AideRattachement>({ type: "aideClasser", conversationId })
    .then((r) => {
      if (tour !== ouvertureClasser || !dlgDeplacer.open) return;
      aideClasser = { suggestions: conversationId ? r.suggestions : suggestions, recents: r.recents };
      afficherChoixDeplacer();
    })
    .catch(console.error);
}

/** Texte cherché d'un dossier, champ par champ (lisible : établissement → nom et commune, personne → nom). */
function textesDossier(d: Dossier, dom: Domaine): { label: string; valeur: string }[] {
  const res: { label: string; valeur: string }[] = [];
  for (const c of dom.champs) {
    const v = d.valeurs?.[c.id];
    if (!v || c.masque || d.champsMasques?.includes(c.id)) continue;
    let lisible = "";
    if (c.type === "etablissement") {
      const e = etabParUai.get(v);
      lisible = e ? `${e.nom}, ${e.commune}` : v;
    } else if (c.type === "personne") lisible = `${nomPersonne(v)} ${v}`;
    else if (c.type === "personnes") {
      try {
        lisible = (JSON.parse(v) as { email: string }[]).map((p) => `${nomPersonne(p.email)} ${p.email}`).join(", ");
      } catch {
        lisible = "";
      }
    } else if (c.type === "texte" || c.type === "choix" || c.type === "choix_multiple" || c.type === "texte_long") lisible = v.replace(/\s+/g, " ");
    if (lisible) res.push({ label: c.label, valeur: lisible });
  }
  return res;
}

type ChoixClasser =
  | { type: "titre"; texte: string }
  | { type: "dossier"; id: string; nom: string; domaine: Domaine; aide: string; force?: "sure" | "probable" }
  | { type: "repli"; domaine: Domaine; n: number; ouvert: boolean };

/**
 * Choix de la fenêtre « Classer… » : avec une recherche, les dossiers qui correspondent (nom, domaine,
 * ou un champ : établissement, personne, texte ; la ligne dit lequel) ; sans recherche, « Suggérés »,
 * « Récents », puis tous les dossiers par domaine (le domaine du fil en tête ; un grand domaine replié
 * sur une ligne) et chaque domaine « à attribuer plus tard » en dernier. Filtres : domaine, clos.
 * `exclu` : dossier actuel ; `sansGeneral` : pas de « à attribuer plus tard » (rendez-vous).
 */
function choixClasser(t: string, domaineEnTete: string | undefined, exclu: string | undefined, sansGeneral: boolean): ChoixClasser[] {
  const mots = sansAccents(t).split(/\s+/).filter(Boolean);
  const generaux = new Set(donnees.domaines.map((x) => x.dossierGeneralId));
  // Choix restreint à certains domaines (déplacements) : les autres n'existent pas pour cette fenêtre.
  const permis = aChoisirDlg?.domaines;
  const libelleGeneral = aChoisirDlg?.general ?? "à attribuer plus tard";
  const domaines = [...donnees.domaines]
    .filter((x) => (!filtresClasser.domaine || x.id === filtresClasser.domaine) && (!permis || permis.has(x.id)))
    .sort((a, b) => Number(b.id === domaineEnTete) - Number(a.id === domaineEnTete));
  const domaineDe = new Map(donnees.domaines.map((x) => [x.id, x]));
  const admis = (d: Dossier) =>
    d.id !== exclu &&
    d.etat !== ARCHIVE &&
    (filtresClasser.clos || d.etat !== "clos") &&
    (!filtresClasser.domaine || d.domaineId === filtresClasser.domaine) &&
    (!permis || permis.has(d.domaineId));
  const etiquette = (d: Dossier, dom: Domaine) => (d.etat === "clos" ? `${dom.nom} · clos` : dom.nom);

  const res: ChoixClasser[] = [];
  const general: ChoixClasser[] = [];
  if (mots.length) {
    // Recherche : tous les mots, dans le nom (avec le domaine) ou dans un même champ.
    const trouves: ChoixClasser[] = [];
    for (const d of donnees.dossiers) {
      const dom = domaineDe.get(d.domaineId);
      if (!dom || !admis(d)) continue;
      const estGeneral = generaux.has(d.id);
      if (estGeneral && sansGeneral) continue;
      const nom = estGeneral ? `${dom.nom} (${libelleGeneral})` : d.nom;
      const tous = (texte: string) => mots.every((m) => sansAccents(texte).includes(m));
      if (tous(`${dom.nom} ${nom}`)) {
        (estGeneral ? general : trouves).push({ type: "dossier", id: d.id, nom, domaine: dom, aide: etiquette(d, dom) });
        continue;
      }
      if (estGeneral) continue;
      const champ = textesDossier(d, dom).find((c) => tous(`${dom.nom} ${d.nom} ${c.label} ${c.valeur}`));
      if (champ) trouves.push({ type: "dossier", id: d.id, nom, domaine: dom, aide: `${champ.label} : ${champ.valeur}` });
    }
    trouves.sort((a, b) => (a.type === "dossier" && b.type === "dossier" ? a.nom.localeCompare(b.nom, "fr") : 0));
    return [...trouves, ...general];
  }

  // Sans recherche : suggestions et récents d'abord (sans doublon), puis tout.
  const dejaVus = new Set<string>();
  const ligne = (id: string, force?: "sure" | "probable", raison?: string): ChoixClasser | null => {
    const d = donnees.dossiers.find((x) => x.id === id);
    const dom = d && domaineDe.get(d.domaineId);
    if (!d || !dom || !admis(d) || dejaVus.has(id)) return null;
    const estGeneral = generaux.has(d.id);
    if (estGeneral && sansGeneral) return null;
    dejaVus.add(id);
    return { type: "dossier", id, nom: estGeneral ? `${dom.nom} (${libelleGeneral})` : d.nom, domaine: dom, aide: raison ?? etiquette(d, dom), force };
  };
  const suggeres = aideClasser.suggestions.map((x) => ligne(x.dossierId, x.ambigue ? "probable" : x.force, x.raison)).filter((x): x is ChoixClasser => !!x);
  if (suggeres.length) res.push({ type: "titre", texte: "Suggérés pour ce fil" }, ...suggeres);
  const recents = aideClasser.recents.map((id) => ligne(id)).filter((x): x is ChoixClasser => !!x);
  if (recents.length) res.push({ type: "titre", texte: "Récents" }, ...recents);
  if (res.length) res.push({ type: "titre", texte: "Tous les dossiers" });

  for (const domaine of domaines) {
    const ici: ChoixClasser[] = [];
    for (const d of donnees.dossiers.filter((x) => x.domaineId === domaine.id && admis(x))) {
      if (d.id === domaine.dossierGeneralId) {
        if (!sansGeneral) general.push({ type: "dossier", id: d.id, nom: `${domaine.nom} (${libelleGeneral})`, domaine, aide: domaine.nom });
      } else ici.push({ type: "dossier", id: d.id, nom: d.nom, domaine, aide: etiquette(d, domaine) });
    }
    if (ici.length > SEUIL_REPLI && !filtresClasser.domaine) {
      // Grand domaine : une ligne qui le déplie ou le replie (un seul domaine choisi : déplié).
      const ouvert = depliesClasser.has(domaine.id);
      res.push({ type: "repli", domaine, n: ici.length, ouvert });
      if (!ouvert) continue;
    }
    ici.sort((a, b) => (a.type === "dossier" && b.type === "dossier" ? a.nom.localeCompare(b.nom, "fr") : 0));
    res.push(...ici);
  }
  return [...res, ...general];
}

/** Ligne des filtres de la fenêtre : un domaine (puces) et « Inclure les clos ». */
function afficherFiltresClasser(): void {
  const zone = document.getElementById("cl-filtres") as HTMLElement;
  const puces = el("div", "cl-puces");
  puces.setAttribute("role", "group");
  puces.setAttribute("aria-label", "Domaine");
  const puce = (id: string, libelle: string, dom?: Domaine) => {
    const b = el("button", filtresClasser.domaine === id ? "filtre actif" : "filtre");
    b.type = "button";
    b.setAttribute("aria-pressed", String(filtresClasser.domaine === id));
    if (dom) b.append(marqueDomaine(dom));
    b.append(el("span", "", libelle));
    b.addEventListener("click", () => {
      filtresClasser.domaine = id;
      afficherChoixDeplacer();
      clQ.focus();
    });
    puces.append(b);
  };
  const proposes = donnees.domaines.filter((d) => !aChoisirDlg?.domaines || aChoisirDlg.domaines.has(d.id));
  if (proposes.length > 1) {
    puce("", "Tous");
    for (const d of proposes) puce(d.id, d.nom, d);
  }
  const clos = el("label", "case cl-clos");
  const coche = el("input");
  coche.type = "checkbox";
  coche.checked = filtresClasser.clos;
  coche.addEventListener("change", () => {
    filtresClasser.clos = coche.checked;
    afficherChoixDeplacer();
  });
  clos.append(coche, " Inclure les dossiers clos");
  zone.replaceChildren(puces, clos);
}

function afficherChoixDeplacer(): void {
  const t = clQ.value.trim();
  if (!(aClasserDlg || aChoisirDlg || aDeplacer)) return;
  const c = aClasserDlg;
  const libre = aChoisirDlg;
  // « Déplacer… » / « Attribuer… » : tous les domaines (le sien en tête), sauf le dossier actuel.
  const l = aDeplacer;
  afficherFiltresClasser();
  const choix = choixClasser(t, l?.domaineId, l?.dossierId, !!libre && !libre.general);
  if (!choix.some((x) => x.type !== "titre")) {
    const filtre = filtresClasser.domaine || !filtresClasser.clos;
    clListe.replaceChildren(el("li", "vide", t ? `Aucun dossier ne correspond${filtre ? " (avec ces filtres)" : ""}.` : "Aucun dossier."));
    return;
  }
  clListe.replaceChildren(
    ...choix.map((x) => {
      const li = el("li");
      if (x.type === "titre") {
        li.className = "cl-titre-groupe";
        li.textContent = x.texte;
        li.setAttribute("role", "presentation");
        return li;
      }
      const b = el("button", "noeud choix-dossier");
      b.type = "button";
      if (x.type === "repli") {
        // Grand domaine replié : un clic le déplie (taper un nom le fait aussi).
        b.classList.add("ligne-domaine-repli");
        b.setAttribute("aria-expanded", String(x.ouvert));
        b.append(marqueDomaine(x.domaine), el("span", "", `${x.domaine.nom} · ${x.n} dossiers ${x.ouvert ? "▾" : "▸"}`), el("span", "aide", x.ouvert ? "replier" : "déplier, ou tapez un nom"));
        b.addEventListener("click", () => {
          if (x.ouvert) depliesClasser.delete(x.domaine.id);
          else depliesClasser.add(x.domaine.id);
          afficherChoixDeplacer();
          clListe.querySelector<HTMLElement>(`[data-domaine-repli="${CSS.escape(x.domaine.id)}"]`)?.focus();
        });
        b.dataset.domaineRepli = x.domaine.id;
        li.append(b);
        return li;
      }
      b.append(marqueDomaine(x.domaine), el("span", "", x.nom));
      if (x.force) b.append(el("span", `force-suggestion ${x.force}`, x.force === "sure" ? "sûre" : "probable"));
      b.append(el("span", "aide", x.aide));
      b.addEventListener("click", () => {
        if (libre) {
          dlgDeplacer.close();
          aChoisirDlg = null;
          libre.apres(x.id);
        } else if (c) void classerVers(c, x.id).catch(erreur);
        else if (l) void deplacerVers(l, x.id).catch(erreur);
      });
      li.append(b);
      return li;
    }),
  );
}

async function deplacerVers(l: LigneConversation, dossierId: string): Promise<void> {
  const res = await envoyer<ActionAnnulable>({ type: "deplacer", rattachementId: l.id, dossierId });
  annoncerDeplacement(l, dossierId, res);
  dlgDeplacer.close();
  aDeplacer = null;
  await relireDomaines(); // compteurs « à attribuer » de l'arbre
  await afficherContenu();
}

const clChoix = document.getElementById("cl-choix") as HTMLElement;
const clDomaine = document.getElementById("cl-domaine") as HTMLElement;
const clNouveauDomaine = document.getElementById("cl-nouveau-domaine") as HTMLButtonElement;

/** Dans « Classer… » : le formulaire de domaine à la place de la liste, ou l'inverse. */
function montrerDomaineRapide(oui: boolean): void {
  clChoix.hidden = oui;
  clDomaine.hidden = !oui;
  (document.getElementById("cl-actions") as HTMLElement).hidden = oui;
}

async function relireDomaines(): Promise<void> {
  donnees = await envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" });
  afficherArbre();
}

clNouveauDomaine.addEventListener("click", () => {
  const c = aClasserDlg;
  if (!c) return;
  montrerDomaineRapide(true);
  afficherDomaineRapide(clDomaine, {
    nom: clQ.value.trim(),
    domaines: donnees.domaines,
    annuler: () => {
      montrerDomaineRapide(false);
      void relireDomaines()
        .then(() => {
          afficherChoixDeplacer();
          clQ.focus();
        })
        .catch(erreur);
    },
    classer: async (dossierId) => {
      await relireDomaines(); // le nom du nouveau domaine, pour l'arbre et le message
      await classerVers(c, dossierId);
    },
  });
});

/** État choisi dans « Classer… » (pour la règle proposée ensuite). */
let aClasserEtat: EtatRattachement | null = null;

async function classerVers(c: NonNullable<typeof aClasserDlg>, dossierId: string): Promise<void> {
  aClasserEtat = c.etat;
  const bilan = await envoyer<BilanClassement>({ type: "classer", headerMessageIds: c.ids, dossierId, etat: c.etat, proposees: c.proposees });
  dlgDeplacer.close();
  c.apres(bilan, dossierId);
}

clQ.addEventListener("input", afficherChoixDeplacer);
clQ.addEventListener("keydown", (ev) => {
  // Entrée : premier dossier de la liste ; ↓ : on descend dans la liste.
  if (ev.key === "ArrowDown") {
    ev.preventDefault();
    clListe.querySelector<HTMLButtonElement>("button")?.focus();
    return;
  }
  if (ev.key !== "Enter") return;
  ev.preventDefault();
  (clListe.querySelector("button") as HTMLButtonElement | null)?.click();
});
// ↑ ↓ entre les lignes de la liste ; ↑ sur la première revient à la recherche.
clListe.addEventListener("keydown", (ev) => {
  if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
  const boutons = [...clListe.querySelectorAll<HTMLButtonElement>("button")];
  const i = boutons.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  ev.preventDefault();
  const cible = ev.key === "ArrowDown" ? boutons[i + 1] : boutons[i - 1];
  (cible ?? (ev.key === "ArrowUp" ? clQ : boutons[i])).focus();
});
document.getElementById("cl-annuler")?.addEventListener("click", () => dlgDeplacer.close());
document.getElementById("cl-nouveau")?.addEventListener("click", () => {
  const nom = clQ.value.trim();
  const l = aDeplacer;
  const c = aClasserDlg;
  dlgDeplacer.close();
  if (c) {
    ouvrirNouveau({
      nom,
      apres: async (d) => {
        donnees.dossiers.push(d); // pour le nom dans le message, avant le rechargement
        c.apres(await envoyer<BilanClassement>({ type: "classer", headerMessageIds: c.ids, dossierId: d.id, etat: c.etat, proposees: c.proposees }), d.id);
      },
    });
    return;
  }
  if (!l) return;
  ouvrirNouveau({
    domaineId: l.domaineId,
    nom,
    apres: async (d) => {
      donnees.dossiers.push(d); // pour le nom dans le toast, avant le rechargement
      annoncerDeplacement(l, d.id, await envoyer<ActionAnnulable>({ type: "deplacer", rattachementId: l.id, dossierId: d.id }));
    },
  });
});
dlgDeplacer.addEventListener("close", () => {
  aDeplacer = null;
  aClasserDlg = null;
});

// ---------------------------------------------------------------------------
// Formulaire « Domaine » (création et modification)
// ---------------------------------------------------------------------------

const TYPES_CHAMP: { id: ChampPropre["type"]; label: string }[] = [
  { id: "texte", label: "Texte" },
  { id: "texte_long", label: "Texte long" },
  { id: "date", label: "Date" },
  { id: "choix", label: "Liste" },
  { id: "choix_multiple", label: "Liste à choix multiples" },
  { id: "ouinon", label: "Oui / non" },
  { id: "lien", label: "Lien" },
  { id: "etablissement", label: "Établissement" },
  { id: "personne", label: "Personne" },
  { id: "personnes", label: "Liste de personnes" },
];

/** Un champ en cours d'édition ; `options` : une par ligne. */
interface ChampEdite {
  id?: string;
  label: string;
  type: ChampPropre["type"];
  /** Type enregistré (champ existant) : seul « texte » peut encore devenir « établissement ». */
  typeOrigine?: ChampPropre["type"];
  options: string;
  /** Champ date : rappel dans Aujourd'hui (modifiable même après la création). */
  echeance?: boolean;
  /** Échéance : suite proposée une fois faite (date suivante, clôture). */
  apresEcheance?: ChampPropre["apresEcheance"];
  /** Nouveau champ décoché : il n'est pas créé (un champ enregistré est toujours gardé). */
  ecarte?: boolean;
}

const dlgDomaine = document.getElementById("dlg-domaine") as HTMLDialogElement;
const dmTitre = document.getElementById("dm-titre") as HTMLElement;
const dmNom = document.getElementById("dm-nom") as HTMLInputElement;
const dmDescription = document.getElementById("dm-description") as HTMLTextAreaElement;
const dmCompte = document.getElementById("dm-compte") as HTMLSelectElement;
const dmDeplacements = document.getElementById("dm-deplacements") as HTMLInputElement;
const dmCompteBloc = document.getElementById("dm-compte-bloc") as HTMLElement;
const dmDepartBloc = document.getElementById("dm-depart-bloc") as HTMLElement;
const dmDepart = document.getElementById("dm-depart") as HTMLSelectElement;
/** Nom et description proposés par le dernier modèle choisi (remplacés au changement de modèle s'ils n'ont pas été retouchés). */
let dmSuggestion = { nom: "", description: "", icone: "" };
const dmCouleurs = document.getElementById("dm-couleurs") as HTMLElement;
const dmIcones = document.getElementById("dm-icones") as HTMLElement;
const dmChampsListe = document.getElementById("dm-champs") as HTMLOListElement;
const dmErreur = document.getElementById("dm-erreur") as HTMLElement;
const dmValider = document.getElementById("dm-valider") as HTMLButtonElement;

let dmDomaine: Domaine | null = null;
let dmCouleur = PALETTE[0].couleur;
/** Icône choisie (clé de ICONES_DOMAINES), "" pour aucune. */
let dmIcone = "";
let dmChamps: ChampEdite[] = [];

function ouvrirDomaine(dom?: Domaine): void {
  dmDomaine = dom ?? null;
  dmAccueil = null;
  dmTitre.textContent = dom ? `Modifier le domaine « ${dom.nom} »` : "Nouveau domaine";
  dmValider.textContent = dom ? "Enregistrer" : "Créer le domaine";
  dmValider.disabled = false;
  dmNom.value = dom?.nom ?? "";
  dmDescription.value = dom?.description ?? "";
  // Compte habituel : seulement avec plusieurs comptes.
  dmCompteBloc.hidden = comptes.length < 2;
  dmCompte.replaceChildren(new Option("Aucun", ""), ...comptes.map((c) => new Option(`${c.nom} (${c.nomThunderbird})`, c.id)));
  dmCompte.value = dom?.compteHabituel ?? "";
  // Nouveau domaine : déplacements activés par défaut.
  dmDeplacements.checked = dom ? !!dom.deplacements : true;
  // Nouvelle couleur par défaut : la première de la palette pas encore prise.
  const prises = new Set(donnees.domaines.map((d) => d.couleur.toLowerCase()));
  dmCouleur = dom?.couleur.toLowerCase() ?? (PALETTE.find((p) => !prises.has(p.couleur)) ?? PALETTE[0]).couleur;
  dmIcone = dom?.icone ?? "";
  dmChamps = (dom?.champs ?? [])
    .filter((c) => !c.masque)
    .map((c) => ({
      id: c.id,
      label: c.label,
      type: c.type,
      typeOrigine: c.type,
      options: (c.options ?? []).join("\n"),
      echeance: c.echeance,
      apresEcheance: c.apresEcheance,
    }));
  dmErreur.hidden = true;
  // « Partir de » : seulement à la création.
  dmDepartBloc.hidden = !!dom;
  dmSuggestion = { nom: "", description: "", icone: "" };
  if (!dom) remplirDeparts();
  afficherPalette();
  afficherIcones();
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
      radio.addEventListener("change", () => {
        dmCouleur = p.couleur;
        afficherIcones(); // les icônes prennent la couleur choisie
      });
      const carre = el("span", "nuance-carre");
      carre.style.background = p.couleur;
      lab.append(radio, carre);
      return lab;
    }),
  );
}

/** Choix de l'icône du domaine : « Aucune » (pastille de couleur), puis les icônes proposées. */
function afficherIcones(): void {
  const choix: [string, string][] = [["", "Aucune (pastille de couleur)"], ...Object.entries(ICONES_DOMAINES).map(([k, v]): [string, string] => [k, v.libelle])];
  dmIcones.replaceChildren(
    ...choix.map(([cle, libelle]) => {
      const lab = el("label", "nuance nuance-icone");
      lab.title = libelle;
      const radio = el("input");
      radio.type = "radio";
      radio.name = "dm-icone";
      radio.value = cle;
      radio.checked = cle === dmIcone;
      radio.setAttribute("aria-label", libelle);
      radio.addEventListener("change", () => (dmIcone = cle));
      const carre = el("span", "nuance-carre");
      carre.append(marqueDomaine({ couleur: dmCouleur, icone: cle }, 18));
      lab.append(radio, carre);
      return lab;
    }),
  );
}

const DEPART_MODELE = "modele:";
const DEPART_DOMAINE = "domaine:";

/** Liste « Partir de » : domaine vide, modèles, ou champs d'un domaine existant. */
function remplirDeparts(): void {
  const modeles = el("optgroup");
  modeles.label = "Modèles";
  modeles.append(...MODELES_DOMAINE.map((m) => new Option(m.titre, DEPART_MODELE + m.id)));
  const domaines = el("optgroup");
  domaines.label = "Copier les champs d'un domaine";
  domaines.append(...donnees.domaines.map((d) => new Option(d.nom, DEPART_DOMAINE + d.id)));
  dmDepart.replaceChildren(new Option("Domaine vide", ""), modeles, ...(donnees.domaines.length ? [domaines] : []));
  dmDepart.value = "";
}

dmDepart.addEventListener("change", () => {
  const v = dmDepart.value;
  const modele = MODELES_DOMAINE.find((m) => DEPART_MODELE + m.id === v);
  const domaine = donnees.domaines.find((d) => DEPART_DOMAINE + d.id === v);
  const champs = modele?.champs ?? domaine?.champs.filter((c) => !c.masque) ?? [];
  dmChamps = champs.map((c) => ({
    label: c.label,
    type: c.type,
    options: (c.options ?? []).join("\n"),
    echeance: c.echeance,
    apresEcheance: c.apresEcheance,
    ecarte: "decoche" in c && c.decoche ? true : undefined,
  }));
  // Nom et description : proposés par un modèle, sans écraser ce que l'utilisateur a tapé.
  const suggestion = { nom: modele?.nom ?? "", description: modele?.description ?? "", icone: modele?.icone ?? "" };
  dmDeplacements.checked = domaine ? !!domaine.deplacements : (modele?.deplacements ?? true);
  if (dmNom.value.trim() === dmSuggestion.nom) dmNom.value = suggestion.nom;
  if (dmDescription.value.trim() === dmSuggestion.description) dmDescription.value = suggestion.description;
  if (dmIcone === dmSuggestion.icone) dmIcone = suggestion.icone;
  dmSuggestion = suggestion;
  dmErreur.hidden = true;
  afficherChampsDomaine();
  afficherIcones();
});

/** « Personne » → « Personne (2) », ou le premier numéro libre parmi les champs du formulaire. */
function libelleCopie(label: string): string {
  const base = label.replace(/\s*\(\d+\)$/, "").trim() || "Champ";
  const pris = new Set(dmChamps.map((c) => c.label.trim().toLowerCase()));
  let n = 2;
  while (pris.has(`${base} (${n})`.toLowerCase())) n++;
  return `${base} (${n})`;
}

/** Ligne fixe en tête des champs : les notes existent sur chaque dossier, sans champ à créer. */
function ligneNotes(): HTMLElement {
  const li = el("li", "champ-edit champ-fixe");
  const ligne = el("div", "champ-edit-ligne");
  ligne.append(el("span", "champ-fixe-nom", "Notes"), el("span", "aide", "sur chaque dossier, toujours présentes"));
  li.append(ligne);
  return li;
}

function afficherChampsDomaine(): void {
  dmChampsListe.replaceChildren(
    ligneNotes(),
    ...dmChamps.map((c, i) => {
      const li = el("li", c.ecarte ? "champ-edit ecarte" : "champ-edit");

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
      label.placeholder = "Libellé (ex. Intitulé)";
      label.setAttribute("aria-label", "Libellé du champ");
      label.addEventListener("input", () => (c.label = label.value));

      // Règle : un champ déjà enregistré garde son type et ne se retire pas.
      const existant = !!dmDomaine && !!c.id;
      // Exceptions : un champ texte existant peut devenir « Établissement » (conversion des valeurs),
      // un champ « Personne » peut devenir « Liste de personnes » (plusieurs référents…).
      const conversions: Partial<Record<ChampPropre["type"], ChampPropre["type"]>> = { texte: "etablissement", personne: "personnes" };
      const cibleConversion = existant && c.typeOrigine ? conversions[c.typeOrigine] : undefined;
      const convertible = !!cibleConversion;
      const type = el("select");
      type.disabled = existant && !convertible;
      if (existant) {
        type.title =
          c.typeOrigine === "texte" && convertible
            ? "Un champ texte peut devenir « Établissement » : les valeurs reconnues sont converties"
            : c.typeOrigine === "personne"
              ? "Un champ « Personne » peut devenir « Liste de personnes » : chaque personne déjà saisie est gardée"
              : "Le type d'un champ existant ne change pas";
      }
      type.setAttribute("aria-label", "Type du champ");
      const typesPossibles = convertible ? TYPES_CHAMP.filter((t) => t.id === c.typeOrigine || t.id === cibleConversion) : TYPES_CHAMP;
      for (const t of typesPossibles) type.append(new Option(t.label, t.id, false, t.id === c.type));
      type.addEventListener("change", () => {
        c.type = type.value as ChampPropre["type"];
        afficherChampsDomaine();
      });

      // Nouveau champ : une case pour le garder ou non (décoché = pas créé).
      // Un champ déjà enregistré ne se retire pas : pas de case.
      let garder: HTMLElement = el("span", "garder-place");
      if (!existant) {
        const b = el("input");
        b.type = "checkbox";
        b.checked = !c.ecarte;
        b.title = "Décocher pour ne pas créer ce champ";
        b.setAttribute("aria-label", `Créer le champ « ${c.label || "sans nom"} »`);
        b.addEventListener("change", () => {
          c.ecarte = !b.checked;
          li.classList.toggle("ecarte", !!c.ecarte);
        });
        garder = el("label", "garder");
        garder.append(b);
      }

      const dupliquer = avecIcone(el("button", "retirer"), "copie", 14);
      dupliquer.type = "button";
      dupliquer.title = "Dupliquer ce champ";
      dupliquer.setAttribute("aria-label", `Dupliquer « ${c.label || "champ"} »`);
      dupliquer.addEventListener("click", () => {
        dmChamps.splice(i + 1, 0, {
          label: libelleCopie(c.label),
          type: c.type,
          options: c.options,
          echeance: c.echeance,
          apresEcheance: c.apresEcheance,
        });
        afficherChampsDomaine();
        (dmChampsListe.children[i + 2]?.querySelector("input:not([type=checkbox])") as HTMLInputElement | null)?.select();
      });

      const ligne = el("div", "champ-edit-ligne");
      ligne.append(garder, monter, descendre, label, type, dupliquer);
      li.append(ligne);

      if (c.type === "date") {
        const l = el("label", "case option-champ");
        const b = el("input");
        b.type = "checkbox";
        b.checked = !!c.echeance;
        l.append(b, document.createTextNode("Échéance : rappeler dans Aujourd'hui à l'approche de la date"));
        li.append(l);
        // Une fois l'échéance marquée faite : demander la date suivante, proposer de clore, ou rien.
        const apres = el("label", "option-champ apres-echeance");
        const choix = el("select");
        for (const [v, t] of [["", "ne rien proposer"], ["suivante", "demander la date suivante (visite, séance…)"], ["clore", "proposer de clore le dossier (rendez-vous unique)"]]) {
          choix.append(new Option(t, v));
        }
        choix.value = c.apresEcheance ?? "";
        choix.addEventListener("change", () => (c.apresEcheance = (choix.value || undefined) as ChampEdite["apresEcheance"]));
        apres.append(document.createTextNode("Une fois faite : "), choix);
        apres.hidden = !c.echeance;
        b.addEventListener("change", () => {
          c.echeance = b.checked;
          apres.hidden = !b.checked;
        });
        li.append(apres);
      }
      if (c.type === "choix" || c.type === "choix_multiple" || c.type === "personnes") {
        const options = el("textarea", "notes");
        options.rows = 3;
        options.value = c.options;
        options.placeholder = c.type === "personnes" ? "Rôles suggérés, un par ligne (facultatif : le rôle reste libre)" : "Une option par ligne";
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
  const boutons = dmChampsListe.children[j + 1]?.querySelectorAll("button"); // +1 : ligne « Notes »
  (boutons?.[sens < 0 ? 0 : 1] as HTMLButtonElement | undefined)?.focus();
}

document.getElementById("dm-ajouter")?.addEventListener("click", () => {
  dmChamps.push({ label: "", type: "texte", options: "" });
  afficherChampsDomaine();
  (dmChampsListe.lastElementChild?.querySelector("input") as HTMLInputElement | null)?.focus();
});
document.getElementById("dm-annuler")?.addEventListener("click", () => dlgDomaine.close());

/** Champs du formulaire tels qu'envoyés à l'arrière-plan. */
function champsSaisis(champs: ChampEdite[]): DomaineSaisi["champs"] {
  return (
    champs
      // Une ligne laissée vide (ajoutée par erreur) ou décochée est ignorée.
      .filter((c) => (c.label.trim() && !c.ecarte) || c.id)
      .map((c) => ({
        ...(c.id ? { id: c.id } : {}),
        label: c.label,
        type: c.type,
        ...(c.type === "choix" || c.type === "choix_multiple" || c.type === "personnes" ? { options: c.options.split("\n") } : {}),
        ...(c.type === "date" && c.echeance ? { echeance: true } : {}),
        ...(c.type === "date" && c.echeance && c.apresEcheance ? { apresEcheance: c.apresEcheance } : {}),
      }))
  );
}

(document.getElementById("form-domaine") as HTMLFormElement).addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const saisi: DomaineSaisi = {
    nom: dmNom.value,
    couleur: dmCouleur,
    description: dmDescription.value,
    icone: dmIcone,
    ...(dmCompteBloc.hidden ? {} : { compteHabituel: dmCompte.value }),
    deplacements: dmDeplacements.checked,
    champs: champsSaisis(dmChamps),
  };
  if (dmAccueil) {
    await ajouterBrouillon(saisi);
    return;
  }
  const versListe = dmChamps.filter((c) => c.typeOrigine === "personne" && c.type === "personnes");
  if (
    versListe.length &&
    !(await confirmer(
      `Transformer ${versListe.map((c) => `« ${c.label} »`).join(", ")} en Liste de personnes ?\n\n` +
        "Chaque dossier garde la personne déjà saisie ; on pourra en ajouter d'autres, avec un rôle.\n\nCette conversion est définitive.",
      { titre: "Conversion en Liste de personnes", ok: "Convertir" },
    ))
  ) {
    return;
  }
  const conversions = dmChamps.filter((c) => c.typeOrigine === "texte" && c.type === "etablissement");
  if (
    conversions.length &&
    !(await confirmer(
      `Convertir ${conversions.map((c) => `« ${c.label} »`).join(", ")} en champ Établissement ?\n\n` +
        "Les valeurs qui désignent sans ambiguïté un établissement (nom, nom et commune, ou UAI) seront remplacées par cet établissement. " +
        "Les autres resteront en texte, signalées « à revoir » dans les fiches.\n\nCette conversion est définitive.",
      { titre: "Conversion en champ Établissement", ok: "Convertir" },
    ))
  ) {
    return;
  }
  try {
    let domaineId: string;
    if (dmDomaine) {
      const res = await envoyer<DomaineModifie>({ type: "modifierDomaine", domaineId: dmDomaine.id, domaine: saisi });
      domaineId = res.domaine.id;
      if (res.conversion) {
        await alerte(
          `${res.conversion.reconnus} valeur(s) reconnue(s), ${res.conversion.aRevoir} à revoir dans les fiches.`,
          `Conversion de « ${res.conversion.champ} »`,
        );
      }
    } else {
      domaineId = (await envoyer<Domaine>({ type: "creerDomaine", domaine: saisi })).id;
    }
    dlgDomaine.close();
    if (selection === ACCUEIL) {
      // « Modifier » au récapitulatif : on reste sur l'accueil.
      await charger();
    } else {
      await charger();
      choisir(DOMAINE + domaineId);
    }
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
  if (!(await confirmer(message, { titre: "Supprimer le dossier", ok: "Supprimer", danger: true }))) return;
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

// ---------------------------------------------------------------------------
// Accueil : présentation, apparence, premier domaine
// ---------------------------------------------------------------------------

const ACCUEIL = "accueil";
/** dossiers.html?accueil=1 : l'accueil en mode essai (rien n'est enregistré, aucun domaine créé). */
const ACCUEIL_ESSAI = new URLSearchParams(location.search).get("accueil") === "1";
if (ACCUEIL_ESSAI) selection = ACCUEIL;
/** Étapes de l'accueil. */
const E_BIENVENUE = 1, E_APPARENCE = 2, E_PROFIL = 3, E_DOMAINES = 4, E_RECAP = 5;
let etapeAccueil = E_BIENVENUE;
/** Étape « Mon profil » : brouillon, enregistré au dernier bouton. */
let profilAccueil: BrouillonProfil = { prenom: "", nom: "", fonction: "" };
/** Apparence choisie à l'étape 2 (essayée en direct, enregistrée au dernier bouton de l'accueil). */
let apparenceEssayee: Apparence | null = null;

async function afficherAccueil(): Promise<void> {
  const page = el("div", "accueil");
  if (ACCUEIL_ESSAI) page.append(el("p", "accueil-essai", "Mode essai : rien n'est enregistré, aucun domaine n'est créé."));

  const etapes = el("ol", "accueil-etapes");
  ["Bienvenue", "Apparence", "Mon profil", "Domaines", "Récapitulatif"].forEach((t, i) => {
    const li = el("li", i + 1 === etapeAccueil ? "actif" : i + 1 < etapeAccueil ? "fait" : "", t);
    if (i + 1 === etapeAccueil) li.setAttribute("aria-current", "step");
    etapes.append(li);
  });
  page.append(etapes);

  const corps = el("div", "accueil-corps");
  if (etapeAccueil === E_BIENVENUE) corps.append(...accueilBienvenue());
  else if (etapeAccueil === E_APPARENCE) corps.append(...(await accueilApparence()));
  else if (etapeAccueil === E_PROFIL) corps.append(...(await etapeProfilAccueil(profilAccueil)));
  else if (etapeAccueil === E_DOMAINES) corps.append(...accueilDomaine());
  else corps.append(...(await accueilRecapitulatif()));
  page.append(corps);

  const nav = el("div", "accueil-nav");
  if (etapeAccueil > 1) {
    const prec = el("button", "secondaire", "← Précédent");
    prec.addEventListener("click", () => allerEtape(etapeAccueil - 1));
    nav.append(prec);
  }
  nav.append(el("span", "espace"));
  if (etapeAccueil < E_RECAP) {
    // Rien n'est enregistré avant le dernier bouton ; à l'étape Domaines, il faut au moins un domaine (prévu ou existant).
    const suiv = el("button", "primaire", "Suivant →");
    if (etapeAccueil === E_DOMAINES && !donnees.domaines.length && !domainesAcreer().length) {
      suiv.disabled = true;
      suiv.title = "Cochez au moins un domaine à créer";
    }
    suiv.addEventListener("click", () => allerEtape(etapeAccueil + 1));
    nav.append(suiv);
  } else {
    // Seul enregistrement de l'accueil : apparence, puis domaines prévus ; ensuite, page du premier domaine.
    const n = domainesAcreer().length;
    const fin = el("button", "primaire", n ? `Créer ${n === 1 ? "1 domaine" : `${n} domaines`} et terminer` : "Terminer");
    fin.disabled = ACCUEIL_ESSAI || (!n && !donnees.domaines.length);
    if (ACCUEIL_ESSAI) fin.title = "Désactivé en mode essai : rien n'est enregistré";
    fin.addEventListener("click", async () => {
      fin.disabled = true;
      if (apparenceEssayee) {
        await envoyer({ type: "modifierReglages", reglages: { apparence: apparenceEssayee } });
        appliquerApparence(apparenceEssayee); // retenue aussi pour l'affichage des autres pages
        apparenceEssayee = null; // enregistrée : plus rien à rétablir en quittant l'accueil
      }
      try {
        await enregistrerProfilAccueil(profilAccueil);
      } catch (e) {
        console.error(e); // le profil se complète dans Options : on n'arrête pas l'accueil pour lui
      }
      if (n && !(await creerDomainesCoches())) return; // récapitulatif redessiné, erreur sous le domaine en cause
      // Vers le premier domaine créé (encadré « Pour commencer »), sinon le premier domaine.
      const premier = domainesCreesAccueil.find((id) => donnees.domaines.some((d) => d.id === id)) ?? donnees.domaines[0]?.id;
      if (premier) choisir(DOMAINE + premier);
    });
    nav.append(fin);
  }
  page.append(nav);
  // Même étape redessinée (case cochée…) : on garde la position ; nouvelle étape : en haut.
  const defilement = etapeAccueil === etapeAffichee ? contenu.scrollTop : 0;
  contenu.replaceChildren(page);
  contenu.scrollTop = defilement;
  etapeAffichee = etapeAccueil;
}

/** Étape actuellement à l'écran (0 : accueil pas encore affiché). */
let etapeAffichee = 0;

function allerEtape(n: number): void {
  etapeAccueil = n;
  void afficherAccueil().catch(erreur);
}

function accueilBienvenue(): HTMLElement[] {
  const atouts: [NomIcone, string, string][] = [
    ["dossier", "Domaines et dossiers", "Rangez vos conversations par domaine (Labomaths, inspections…) et par dossier (un collège, un labo, un rendez-vous)."],
    ["horloge", "Rien ne se perd", "Chaque conversation a un état : À traiter, En attente, Pour info, Fait. Une réponse reçue la fait remonter toute seule."],
    ["droite", "Aujourd'hui", "Ce qui reste à traiter, les relances sans réponse et les échéances qui approchent."],
    ["plus", "En un clic", "Le bandeau en haut du mail affiché, le bouton Argos ou Ctrl+Maj+D pour rattacher ; clic droit pour rattacher plusieurs mails."],
    ["personnes", "Annuaire", "Les personnes et les établissements de l'académie, reliés à vos dossiers."],
  ];
  const liste = el("ul", "accueil-atouts");
  for (const [ic, titre, texte] of atouts) {
    const li = el("li");
    const tete = el("strong");
    tete.append(icone(ic, 18), document.createTextNode(titre));
    li.append(tete, el("span", "", texte));
    liste.append(li);
  }
  const securite = el("section", "accueil-securite");
  securite.setAttribute("aria-labelledby", "accueil-donnees");
  const titreSecurite = el("h2", "", "Vos données");
  titreSecurite.id = "accueil-donnees";
  const points = el("ul");
  for (const [fort, suite] of [
    ["Tout reste sur cet ordinateur,", " dans Thunderbird. Rien n'est envoyé ailleurs (sauf, si vous les activez un jour, ce que vous demandez à l'assistant Albert ou aux itinéraires de l'IGN, et la sauvegarde chiffrée que vous vous envoyez par mail)."],
    ["Vos mails ne sont jamais modifiés :", " Argos les lit, il ne peut ni les déplacer, ni les supprimer, ni en envoyer."],
    ["Seules données téléchargées :", " l'annuaire public des établissements, le fond de carte, les mises à jour d'Argos et, si vous en ajoutez, vos agendas Google (lecture seule)."],
    ["Pensez à exporter une sauvegarde", " de temps en temps (Options)."],
  ]) {
    const li = el("li");
    li.append(el("strong", "", fort), document.createTextNode(suite));
    points.append(li);
  }
  securite.append(titreSecurite, points);

  // Réinstallation, autre ordinateur : reprendre une sauvegarde plutôt que refaire les premiers pas.
  const reprise = el("p", "accueil-reprise");
  const importer = el("button", "lien", "Importer une sauvegarde…");
  importer.type = "button";
  importer.disabled = ACCUEIL_ESSAI;
  if (ACCUEIL_ESSAI) importer.title = "Désactivé en mode essai : rien n'est enregistré";
  const fichier = el("input");
  fichier.type = "file";
  fichier.accept = ".json,.argos,application/json";
  fichier.hidden = true;
  importer.addEventListener("click", () => {
    fichier.value = "";
    fichier.click();
  });
  fichier.addEventListener("change", async () => {
    const f = fichier.files?.[0];
    // Importée : la page repart de zéro (apparence, domaines, Aujourd'hui), sans les premiers pas.
    if (f && (await importerFichier(f).catch((e) => (erreur(e), false)))) location.reload();
  });
  // Sauvegarde envoyée par mail depuis l'autre ordinateur : la plus récente, cherchée au clic.
  const parMail = el("button", "lien", "restaurer une sauvegarde reçue par mail…");
  parMail.type = "button";
  parMail.disabled = ACCUEIL_ESSAI;
  parMail.addEventListener("click", async () => {
    try {
      const etat = await envoyer<EtatSauvegardesMail>({ type: "sauvegardesMail", chercher: true });
      const derniere = etat.recues[0];
      if (!derniere) {
        await alerte("Aucun mail « [Argos] Sauvegarde » d'un autre ordinateur dans les 90 derniers jours. Sur l'autre ordinateur : Options → Sauvegarde → « M'envoyer la sauvegarde par mail… », puis relevez vos mails ici.", "Aucune sauvegarde reçue");
        return;
      }
      if (await restaurerSauvegardeMail(derniere)) location.reload();
    } catch (e) {
      erreur(e);
    }
  });
  reprise.append(el("strong", "", "Vous avez déjà utilisé Argos ? "), importer, document.createTextNode(" (fichier exporté depuis Options → Sauvegarde) ou "), parMail, document.createTextNode(" : vos dossiers reviennent et les premiers pas sont passés."), fichier);
  return [el("h1", "", "Argos suit vos dossiers à partir de vos mails"), reprise, liste, securite];
}

async function accueilApparence(): Promise<HTMLElement[]> {
  if (!apparenceEssayee) apparenceEssayee = (await envoyer<Reglages>({ type: "lireReglages" })).apparence;
  const choix = el("div", "accueil-themes");
  choix.setAttribute("role", "radiogroup");
  choix.setAttribute("aria-label", "Apparence");
  for (const a of APPARENCES) {
    const b = el("button", a.id === apparenceEssayee ? "accueil-theme actif" : "accueil-theme");
    b.type = "button";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(a.id === apparenceEssayee));
    b.append(el("strong", "", a.label), el("span", "aide", a.aide));
    b.addEventListener("click", () => {
      apparenceEssayee = a.id;
      // Essai en direct : toute la page prend l'apparence (enregistrée seulement à la fin de l'accueil).
      document.documentElement.dataset.theme = a.id;
      allerEtape(E_APPARENCE);
    });
    choix.append(b);
  }
  return [
    el("h1", "", "Choisissez l'apparence"),
    el("p", "aide", "Cliquez pour essayer : toute la page change. Modifiable ensuite dans Options."),
    choix,
    el("h2", "", "Aperçu"),
    apercuFiche(),
  ];
}

/** Fausse fiche de dossier, pour juger d'une apparence sur un vrai contenu (rien n'est enregistré). */
function apercuFiche(): HTMLElement {
  const fiche = el("div", "accueil-apercu");
  const titre = el("div", "ligne-titre");
  const pastille = el("span", "pastille");
  pastille.style.background = PALETTE[0].couleur;
  titre.append(pastille, el("h1", "", "Collège Jean Moulin"));
  const champs = el("div", "champs souples");
  const champ = (label: string, taille: string, saisie: HTMLElement) => {
    const l = el("label", `champ ${taille}`);
    l.append(el("span", "libelle", label), saisie);
    champs.append(l);
  };
  const etab = el("input");
  etab.value = "Collège Jean Moulin — Orléans";
  const date = el("input");
  date.type = "date";
  date.value = new Date(Date.now() + 5 * JOUR_MS).toISOString().slice(0, 10);
  const etape = el("select");
  etape.append(new Option("En cours"));
  champ("Établissement", "taille-longue", etab);
  champ("Prochaine visite", "taille-courte", date);
  champ("Étape", "taille-courte", etape);
  const etats = el("div", "etats-dossier");
  for (const e of ETATS_RATTACHEMENT) {
    const b = el("button", e.id === "a_traiter" ? "etat actif" : "etat", e.label);
    b.type = "button";
    b.dataset.etat = e.id;
    etats.append(b);
  }
  const conv = el("div", "accueil-apercu-conv");
  conv.append(el("strong", "", "Visite du 12 mars : ordre du jour"), etats);
  const boutons = el("div", "actions");
  boutons.append(el("button", "secondaire", "Annuler"), el("button", "primaire", "Enregistrer"));
  fiche.append(titre, champs, conv, boutons);
  // Aperçu seulement : rien ne réagit.
  fiche.inert = true;
  return fiche;
}

/** Étape Domaines : modèles cochés, créés tels quels. */
const modelesCoches = new Set<string>();
/** Domaines créés pendant cet accueil (récapitulatif de l'étape 4, « Terminer » mène au premier). */
let domainesCreesAccueil: string[] = [];

/**
 * Domaine préparé avec le formulaire à l'étape 3 (« Ajouter à la liste des domaines ») : rien
 * n'est créé avant « Créer N domaines et continuer ». L'état du formulaire est gardé tel quel
 * (champs décochés compris) pour « Modifier… ». Perdu si l'onglet est fermé avant.
 */
interface BrouillonDomaine {
  /** Modèle personnalisé : le brouillon prend la place de sa carte. */
  modeleId?: string;
  coche: boolean;
  nom: string;
  description: string;
  couleur: string;
  icone: string;
  deplacements?: boolean;
  champs: ChampEdite[];
}
let brouillons: BrouillonDomaine[] = [];
/** Formulaire ouvert depuis l'accueil (null : formulaire habituel) ; `brouillon` : celui qu'on modifie. */
let dmAccueil: { brouillon?: BrouillonDomaine } | null = null;

function nomPris(nom: string): boolean {
  return donnees.domaines.some((d) => d.nom.toLowerCase() === nom.toLowerCase());
}

/** Champs d'un modèle tels qu'ils seront créés (les champs proposés décochés sont laissés de côté). */
function champsDuModele(m: ModeleDomaine): DomaineSaisi["champs"] {
  return m.champs.filter((c) => !c.decoche).map(({ decoche: _, ...c }) => c);
}

/** Brouillon qui remplace la carte de ce modèle (seulement si le modèle n'est pas déjà créé). */
function brouillonDuModele(m: ModeleDomaine): BrouillonDomaine | undefined {
  return nomPris(m.nom) ? undefined : brouillons.find((b) => b.modeleId === m.id);
}

/** Brouillons affichés dans leur propre carte (domaine vide, ou modèle déjà créé personnalisé à nouveau). */
function brouillonsLibres(): BrouillonDomaine[] {
  return brouillons.filter((b) => {
    const m = MODELES_DOMAINE.find((x) => x.id === b.modeleId);
    return !m || brouillonDuModele(m) !== b;
  });
}

function saisieDuBrouillon(b: BrouillonDomaine): DomaineSaisi {
  return { nom: b.nom, couleur: b.couleur, icone: b.icone, description: b.description, deplacements: b.deplacements ?? true, champs: champsSaisis(b.champs) };
}

interface DomaineAcreer {
  saisi: DomaineSaisi;
  /** Une fois créé : retire la carte de la liste (décoche le modèle, oublie le brouillon). */
  retirer: () => void;
  /** Récapitulatif, « Retirer » : décoche la carte (un brouillon reste à l'étape 3). */
  decocher: () => void;
  /** Récapitulatif, « Modifier… » : formulaire du brouillon, ou du modèle (qui devient personnalisé). */
  modifier: () => void;
}

/**
 * Tout ce qui sera créé au dernier bouton de l'accueil, dans l'ordre des cartes : brouillons cochés, modèles cochés.
 * Un modèle coché reçoit la première couleur libre (ni prise, ni choisie pour un brouillon).
 */
function domainesAcreer(): DomaineAcreer[] {
  const prises = new Set([...donnees.domaines.map((d) => d.couleur.toLowerCase()), ...brouillons.filter((b) => b.coche).map((b) => b.couleur)]);
  const res: DomaineAcreer[] = [];
  const duBrouillon = (b: BrouillonDomaine) => {
    if (b.coche) {
      res.push({
        saisi: saisieDuBrouillon(b),
        retirer: () => (brouillons = brouillons.filter((x) => x !== b)),
        decocher: () => (b.coche = false),
        modifier: () => ouvrirDomaineAccueil("", b),
      });
    }
  };
  brouillonsLibres().forEach(duBrouillon);
  for (const m of MODELES_DOMAINE) {
    const b = brouillonDuModele(m);
    if (b) {
      duBrouillon(b);
    } else if (modelesCoches.has(m.id) && !nomPris(m.nom)) {
      const couleur = (PALETTE.find((p) => !prises.has(p.couleur)) ?? PALETTE[prises.size % PALETTE.length]).couleur;
      prises.add(couleur);
      res.push({
        saisi: { nom: m.nom, couleur, icone: m.icone, description: m.description, deplacements: m.deplacements ?? true, champs: champsDuModele(m) },
        retirer: () => modelesCoches.delete(m.id),
        decocher: () => modelesCoches.delete(m.id),
        modifier: () => ouvrirDomaineAccueil(m.id, undefined, couleur),
      });
    }
  }
  return res;
}

/** Couleur proposée pour un nouveau brouillon : ni prise, ni prévue pour une autre carte. */
function couleurLibreAccueil(): string {
  const prises = new Set([
    ...donnees.domaines.map((d) => d.couleur.toLowerCase()),
    ...brouillons.map((b) => b.couleur),
    ...domainesAcreer().map((d) => d.saisi.couleur),
  ]);
  return (PALETTE.find((p) => !prises.has(p.couleur)) ?? PALETTE[0]).couleur;
}

function accueilDomaine(): HTMLElement[] {
  const res: HTMLElement[] = [el("h1", "", "Créez vos domaines")];
  if (donnees.domaines.length) {
    res.push(el("p", "accueil-fait", `Déjà créé(s) : ${donnees.domaines.map((d) => d.nom).join(", ")}.`));
  }
  return [...res, ...accueilChoixModeles()];
}

function accueilChoixModeles(): HTMLElement[] {
  const grille = el("div", "accueil-modeles");

  const vide = el("button", "accueil-modele");
  vide.type = "button";
  vide.append(el("strong", "", "Domaine vide"), el("span", "", "Vous choisissez vous-même les champs."));
  vide.addEventListener("click", () => ouvrirDomaineAccueil(""));
  grille.append(vide);

  grille.append(...brouillonsLibres().map((b) => carteBrouillon(b)));

  for (const m of MODELES_DOMAINE) {
    const b = brouillonDuModele(m);
    if (b) {
      grille.append(carteBrouillon(b, m));
      continue;
    }
    const pris = nomPris(m.nom);
    const carte = el("div", pris ? "accueil-modele pris" : modelesCoches.has(m.id) ? "accueil-modele coche" : "accueil-modele");
    const tete = el("label", "accueil-modele-tete");
    const caseModele = el("input");
    caseModele.type = "checkbox";
    caseModele.checked = !pris && modelesCoches.has(m.id);
    caseModele.disabled = pris;
    caseModele.addEventListener("change", () => {
      if (caseModele.checked) modelesCoches.add(m.id);
      else modelesCoches.delete(m.id);
      allerEtape(E_DOMAINES);
    });
    tete.append(caseModele, marqueDomaine({ couleur: "currentColor", icone: m.icone }), el("strong", "", m.titre));
    const champs = champsDuModele(m).map((c) => c.label);
    carte.append(tete, el("span", "", m.description), el("span", "aide", champs.join(" · ")));
    const pied = el("div", "accueil-modele-pied");
    if (pris) pied.append(el("span", "accueil-cree", "Déjà créé ✓"));
    const perso = el("button", "lien", "Personnaliser…");
    perso.type = "button";
    perso.title = pris ? "Préparer un autre domaine à partir de ce modèle, sous un autre nom" : "Ouvrir le formulaire complet (champs, noms…)";
    perso.addEventListener("click", () => ouvrirDomaineAccueil(m.id));
    pied.append(perso);
    carte.append(pied);
    grille.append(carte);
  }

  return [
    el(
      "p",
      "aide",
      "Cochez les modèles à créer tels quels, ou « Personnaliser… » pour adapter les champs : rien n'est créé avant la fin : le récapitulatif permet encore de modifier ou de retirer.",
    ),
    grille,
  ];
}

/** Carte d'un domaine préparé avec le formulaire (à la place de son modèle `m`, s'il y en a un). */
function carteBrouillon(b: BrouillonDomaine, m?: ModeleDomaine): HTMLElement {
  const carte = el("div", b.coche ? "accueil-modele coche" : "accueil-modele");
  const haut = el("div", "accueil-brouillon-haut");
  const tete = el("label", "accueil-modele-tete");
  const caseB = el("input");
  caseB.type = "checkbox";
  caseB.checked = b.coche;
  caseB.addEventListener("change", () => {
    b.coche = caseB.checked;
    allerEtape(E_DOMAINES);
  });
  tete.append(caseB, marqueDomaine(b), el("strong", "", b.nom));
  const retirer = avecIcone(el("button", "retirer"), "x", 14);
  retirer.type = "button";
  retirer.title = m ? "Retirer la personnalisation (revenir au modèle)" : "Retirer ce domaine de la liste";
  retirer.setAttribute("aria-label", `${retirer.title} : « ${b.nom} »`);
  retirer.addEventListener("click", async () => {
    const ok = await confirmer(
      m
        ? `Retirer la personnalisation de « ${b.nom} » ?\n\nLa carte redevient le modèle « ${m.titre} » d'origine.`
        : `Retirer « ${b.nom} » de la liste des domaines à créer ?`,
      { titre: "Retirer de la liste", ok: "Retirer" },
    );
    if (!ok) return;
    brouillons = brouillons.filter((x) => x !== b);
    if (m && b.coche) modelesCoches.add(m.id);
    allerEtape(E_DOMAINES);
  });
  haut.append(tete, retirer);
  carte.append(haut, el("span", "accueil-badge", m ? `Personnalisé · modèle ${m.titre}` : "Personnalisé"));
  if (b.description) carte.append(el("span", "", b.description));
  const champs = champsSaisis(b.champs).map((c) => c.label);
  carte.append(el("span", "aide", champs.length ? champs.join(" · ") : "Aucun champ propre"));
  const pied = el("div", "accueil-modele-pied");
  const modifier = el("button", "lien", "Modifier…");
  modifier.type = "button";
  modifier.addEventListener("click", () => ouvrirDomaineAccueil("", b));
  pied.append(modifier);
  carte.append(pied);
  return carte;
}

/** Échec de création au dernier bouton : nom du domaine en cause et message (affiché au récapitulatif). */
let erreurCreationAccueil: { nom: string; message: string } | null = null;

/**
 * Crée tous les domaines prévus (dernier bouton de l'accueil). En cas d'échec, ceux déjà
 * créés le restent ; celui en cause reste prévu, avec l'erreur, pour être corrigé.
 */
async function creerDomainesCoches(): Promise<boolean> {
  erreurCreationAccueil = null;
  for (const { saisi, retirer } of domainesAcreer()) {
    try {
      const d = await envoyer<Domaine>({ type: "creerDomaine", domaine: saisi });
      domainesCreesAccueil.push(d.id);
      retirer();
    } catch (e) {
      console.error(e);
      erreurCreationAccueil = { nom: saisi.nom, message: e instanceof Error ? e.message : "Création impossible : voir la console." };
      await charger(); // redessine le récapitulatif
      return false;
    }
  }
  await charger();
  return true;
}

/**
 * « Ajouter à la liste des domaines » (ou « Enregistrer » pour un brouillon modifié) :
 * vérifié tout de suite (noms, champs), mais rien n'est créé.
 */
async function ajouterBrouillon(saisi: DomaineSaisi): Promise<void> {
  const edite = dmAccueil?.brouillon;
  // Nouveau brouillon parti d'un modèle : il prend la place de sa carte (si elle est libre).
  const depart = dmDepart.value.startsWith(DEPART_MODELE) ? MODELES_DOMAINE.find((m) => DEPART_MODELE + m.id === dmDepart.value) : undefined;
  const modeleId = edite ? edite.modeleId : depart && !brouillonDuModele(depart) ? depart.id : undefined;
  const nom = saisi.nom.trim();
  const dejaListe = [
    ...brouillons.filter((b) => b !== edite).map((b) => b.nom),
    // Modèles cochés tels quels (sauf celui que ce brouillon remplace).
    ...MODELES_DOMAINE.filter((m) => m.id !== modeleId && modelesCoches.has(m.id) && !brouillonDuModele(m)).map((m) => m.nom),
  ];
  try {
    if (dejaListe.some((n) => n.toLowerCase() === nom.toLowerCase())) {
      throw new Error(`« ${nom} » est déjà dans la liste des domaines à créer.`);
    }
    await envoyer({ type: "verifierDomaine", domaine: saisi });
  } catch (e) {
    dmErreur.textContent = e instanceof Error ? e.message : "Vérification impossible : voir la console.";
    dmErreur.hidden = false;
    return;
  }
  const etat = { nom, description: (saisi.description ?? "").trim(), couleur: saisi.couleur, icone: saisi.icone ?? "", deplacements: !!saisi.deplacements, champs: dmChamps.map((c) => ({ ...c })) };
  if (edite) {
    Object.assign(edite, etat);
  } else {
    brouillons.push({ ...etat, modeleId, coche: true });
    if (modeleId) modelesCoches.delete(modeleId);
  }
  dlgDomaine.close();
  allerEtape(etapeAccueil); // étape Domaines ou récapitulatif
}

/** Résumé des champs d'un domaine (récapitulatif). */
function resumeChamps(champs: DomaineSaisi["champs"]): string {
  const texte = champs
    .map((c) => `${c.label} (${TYPES_CHAMP.find((t) => t.id === c.type)?.label.toLowerCase() ?? c.type}${c.echeance ? ", échéance" : ""})`)
    .join(" · ");
  return texte ? `Champs : ${texte}` : "Aucun champ propre (notes et conversations seulement).";
}

/** Une ligne du récapitulatif : pastille, nom, actions, description, champs. */
function ligneRecap(nom: string, marque: { couleur: string; icone?: string }, description: string | undefined, champs: string, actions: HTMLElement[]): HTMLLIElement {
  const li = el("li");
  const tete = el("div", "accueil-recap-tete");
  tete.append(marqueDomaine(marque), el("strong", "", nom), ...actions);
  li.append(tete);
  if (description) li.append(el("span", "", description));
  li.append(el("span", "aide", champs));
  return li;
}

/** Récapitulatif : apparence choisie, profil et domaines prévus (rien n'est encore enregistré). */
async function accueilRecapitulatif(): Promise<HTMLElement[]> {
  const apparence = apparenceEssayee ?? (await envoyer<Reglages>({ type: "lireReglages" })).apparence;
  const blocApparence = el("div", "accueil-recap-ligne");
  const changer = el("button", "lien", "Changer");
  changer.type = "button";
  changer.addEventListener("click", () => allerEtape(E_APPARENCE));
  blocApparence.append(el("span", "", APPARENCES.find((a) => a.id === apparence)?.label ?? apparence), changer);

  const prevus = el("ul", "accueil-recap");
  for (const d of domainesAcreer()) {
    const modifier = el("button", "lien", "Modifier…");
    modifier.type = "button";
    modifier.addEventListener("click", d.modifier);
    const retirer = el("button", "lien danger-lien", "Retirer");
    retirer.type = "button";
    retirer.title = "Ne pas créer ce domaine (il reste proposé, décoché, à l'étape précédente)";
    retirer.addEventListener("click", () => {
      d.decocher();
      allerEtape(E_RECAP);
    });
    const li = ligneRecap(d.saisi.nom, d.saisi, d.saisi.description, resumeChamps(d.saisi.champs), [modifier, retirer]);
    if (erreurCreationAccueil?.nom === d.saisi.nom) li.append(el("p", "conv-erreur", erreurCreationAccueil.message));
    prevus.append(li);
  }

  const existants = el("ul", "accueil-recap");
  for (const dom of donnees.domaines) {
    const champs = dom.champs.filter((c) => !c.masque);
    existants.append(ligneRecap(dom.nom, dom, dom.description, resumeChamps(champs), []));
  }

  const res: HTMLElement[] = [
    el("h1", "", "Récapitulatif"),
    el("p", "aide", "Rien n'est encore enregistré : vérifiez, puis créez. Tout reste modifiable ensuite (Options, « Modifier le domaine »)."),
    el("h2", "", "Apparence"),
    blocApparence,
    el("h2", "", "Mon profil"),
    ligneProfilRecap(),
    el("h2", "", `Domaines à créer (${prevus.children.length})`),
    prevus.children.length ? prevus : el("p", "vide", "Aucun domaine à créer : revenez à l'étape précédente pour en cocher."),
  ];
  if (donnees.domaines.length) res.push(el("h2", "", `Déjà créés (${donnees.domaines.length})`), existants);
  return res;
}

/** Récapitulatif : ce qui sera enregistré du profil (ou rien). */
function ligneProfilRecap(): HTMLElement {
  const b = profilAccueil;
  const parts = [[b.prenom, b.nom].filter((x) => x.trim()).join(" "), b.fonction.trim(), b.lieu?.libelle ?? "", b.domicile ? `résidence personnelle : ${b.domicile.libelle}` : ""].filter(Boolean);
  const ligne = el("div", "accueil-recap-ligne");
  const changer = el("button", "lien", "Changer");
  changer.type = "button";
  changer.addEventListener("click", () => allerEtape(E_PROFIL));
  ligne.append(el("span", parts.length ? "" : "aide", parts.length ? parts.join(" · ") : "Non renseigné (facultatif)"), changer);
  return ligne;
}

/** Formulaire de domaine habituel, déjà rempli par le modèle choisi (« » : domaine vide). */
function ouvrirDomaineAccueil(modeleId: string, brouillon?: BrouillonDomaine, couleur?: string): void {
  ouvrirDomaine();
  dmAccueil = { brouillon };
  // Rien n'est créé ici (y compris en mode essai) : le domaine rejoint la liste des domaines prévus.
  dmValider.textContent = brouillon ? "Enregistrer" : "Ajouter à la liste des domaines";
  if (brouillon) {
    dmTitre.textContent = `Modifier « ${brouillon.nom} »`;
    dmNom.value = brouillon.nom;
    dmDescription.value = brouillon.description;
    dmCouleur = brouillon.couleur;
    dmIcone = brouillon.icone;
    dmDeplacements.checked = !!brouillon.deplacements;
    dmChamps = brouillon.champs.map((c) => ({ ...c }));
    dmDepartBloc.hidden = true;
    afficherChampsDomaine();
  } else {
    dmCouleur = couleur ?? couleurLibreAccueil();
    if (modeleId) {
      dmDepart.value = DEPART_MODELE + modeleId;
      dmDepart.dispatchEvent(new Event("change"));
    }
  }
  afficherPalette();
  afficherIcones();
}

/** Page d'un domaine encore vide : comment y faire entrer des mails. */
function pourCommencer(): HTMLElement {
  const encadre = el("section", "pour-commencer");
  const etapes = el("ol");
  for (const t of [
    "Ouvrez un mail qui concerne ce domaine.",
    "Cliquez sur le bouton Argos de la barre du mail (ou Ctrl+Maj+D), ou sur le bandeau en haut du mail.",
    "Choisissez le dossier, ou créez-le : la conversation entière y est rattachée.",
  ]) {
    etapes.append(el("li", "", t));
  }
  encadre.append(el("h2", "", "Pour commencer"), etapes, el("p", "aide", "Plusieurs mails à la fois : sélectionnez-les dans la liste, puis clic droit → « Rattacher à un dossier… »."));
  return encadre;
}

/** « Revoir les premiers pas » (page Options) : l'accueil, repris du début. */
function revoirPremiersPas(): void {
  etapeAccueil = E_BIENVENUE;
  profilAccueil = { prenom: "", nom: "", fonction: "" };
  modelesCoches.clear();
  brouillons = [];
  domainesCreesAccueil = [];
  erreurCreationAccueil = null;
  apparenceEssayee = null;
  choisir(ACCUEIL);
}

// Options (délai de relance, sauvegarde) : page à part.
// Actualiser : tout relire tout de suite (Thunderbird relève les mails lui-même ; aucune API ne le déclenche).
const boutonActualiser = document.getElementById("actualiser") as HTMLButtonElement | null;
if (boutonActualiser) {
  boutonActualiser.prepend(icone("actualiser", 14));
  boutonActualiser.addEventListener("click", () => void actualiser(boutonActualiser).catch(erreur));
}

// Statistiques : un second clic ramène à la vue d'avant.
const boutonStatistiques = document.getElementById("statistiques") as HTMLButtonElement | null;
let avantStatistiques = "aujourdhui";
if (boutonStatistiques) {
  boutonStatistiques.prepend(icone("statistiques", 14));
  boutonStatistiques.addEventListener("click", () => {
    if (selection === STATISTIQUES) return choisir(avantStatistiques === OPTIONS ? "aujourdhui" : avantStatistiques);
    avantStatistiques = selection;
    choisir(STATISTIQUES);
  });
}

// Options : une vue de cet onglet, pleine largeur ; un second clic ramène à la vue d'avant.
document.getElementById("options")?.addEventListener("click", () => choisir(selection === OPTIONS ? avantOptions : OPTIONS));

// Fiche demandée depuis le bandeau d'un mail.
async function afficherFicheDemandee(): Promise<void> {
  const id = await envoyer<string | null>({ type: "prendreFicheDemandee" });
  if (!id) return;
  if (id === NOUVEAUTES) nouveautesAuto = true; // ouverte par Argos après une mise à jour
  if (id === OPTIONS || id === NOUVEAUTES) return choisir(id);
  if (!id.startsWith(CONTACT) && !id.startsWith(ETAB) && !donnees.dossiers.some((d) => d.id === id)) await charger();
  choisir(id);
}

// « Toujours classer ainsi… » dans la popup : la règle pré-remplie s'ouvre ici.
async function ouvrirRegleDemandee(): Promise<void> {
  const regle = await envoyer<Partial<SaisieRegle> | null>({ type: "prendreRegleDemandee" });
  if (!regle) return;
  ouvrirEditeurRegle({ regle, donnees, comptes, apres: () => {} });
}

// Ne répond qu'à ses propres avis : les requêtes de la popup passent aussi par ici,
// et c'est l'arrière-plan qui doit y répondre (renvoyer undefined = ne pas répondre).
messenger.runtime.onMessage.addListener((m: Avis) => {
  // Après le premier chargement : un avis arrivé pendant (onglet qu'on vient d'ouvrir) attend.
  if (m?.type === "avis:ficheDemandee") void premierChargement.then(afficherFicheDemandee).catch(erreur);
  if (m?.type === "avis:mailsArrives") rafraichirBientot();
  // Règles modifiées (ici, dans Options ou par Argos) : « À classer » et ses suggestions sont recalculés.
  if (m?.type === "avis:reglesModifiees") rafraichirBientot(300);
  if (m?.type === "avis:regleDemandee") void ouvrirRegleDemandee().catch(erreur);
  if (m?.type === "avis:tachesModifiees") void relireDomaines().then(afficherContenu).catch(erreur);
  if (m?.type === "avis:classementsAuto") void premierChargement.then(() => annoncerClassementsAuto(m.parDossier)).catch(erreur);
  return undefined;
});

installerInfobulles();
installerDialoguesDeplacables();
installerApparence();
definirActionsTaches({
  ouvrirDossier: (id) => choisir(id),
  ouvrirMail: (headerMessageId) =>
    void envoyer<boolean>({ type: "ouvrirMail", headerMessageId })
      .then((ok) => {
        if (!ok) toast({ message: "Mail introuvable (supprimé, ou compte retiré ?)." });
      })
      .catch(erreur),
  annoncer: (message) => toast({ message, icone: "coche" }),
  erreur,
});
definirContexteDeplacements({
  etablissements: () => etablissements,
  dossiersDeLUai: (uai) =>
    donnees.dossiers
      .filter((d) => d.etat !== ARCHIVE && !domaineDuGeneral(d.id))
      .filter((d) => (donnees.domaines.find((x) => x.id === d.domaineId)?.champs ?? []).some((c) => c.type === "etablissement" && !c.masque && d.valeurs[c.id] === uai))
      .map((d) => ({ id: d.id, nom: d.nom, domaineId: d.domaineId })),
  domaine: (id) => donnees.domaines.find((x) => x.id === id),
  domaineDuDossier: (id) => donnees.dossiers.find((x) => x.id === id)?.domaineId,
  ouvrirProfil: () => ouvrirOptionsSur("t-profil"),
  carteMontee: (c) => cartesAnnexes.push(c),
  ouvrirDossier: (id) => choisir(id),
  annoncer: (message, dossierId) => toast({ message, icone: "coche", ...(dossierId ? { action: { libelle: "Ouvrir", faire: () => choisir(dossierId) } } : {}) }),
  erreur,
  changes: () => void relireDomaines().catch(erreur),
  domainesAvecDeplacements: () => donnees.domaines.filter((d) => d.deplacements).map((d) => d.id),
  nomDossier: (id) => {
    const general = domaineDuGeneral(id);
    if (general) return `${general.nom} (sans dossier précis)`;
    return donnees.dossiers.find((x) => x.id === id)?.nom ?? "";
  },
  choisirDossier: (domaine, apres) =>
    choisirDossierPour("Le dossier qui garde le déplacement : ses km y sont comptés. Un déplacement sans dossier précis (réunion, formation) va dans « sans dossier précis » de son domaine.", apres, {
      titre: "Dossier du déplacement",
      domaines: donnees.domaines.filter((d) => d.deplacements).map((d) => d.id),
      domaine,
      general: "sans dossier précis",
    }),
});
definirActionsRendezVous({
  choisirDossier: choisirDossierPour,
  ouvrirDossier: (id) => choisir(id),
  annoncer: (message) => toast({ message, icone: "calendrier" }),
});
installerCroquis(arbre, contenu);
definirOuvertureLiens((url) => void envoyer({ type: "ouvrirDansNavigateur", url }).catch(erreur));
// Mode développement (choix de la base), retour à la version installée, base illisible : avant les données.
const premierChargement = verifierModeBase().then(charger);
premierChargement
  .then(afficherFicheDemandee)
  .then(ouvrirRegleDemandee)
  .catch(erreur);

