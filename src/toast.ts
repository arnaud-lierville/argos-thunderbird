// Toast de l'onglet Argos : ce qui vient d'être fait, avec « Annuler » quand c'est possible.
// Un seul à la fois (le suivant le remplace). Placé en bas de la colonne de l'arbre, pour ne jamais
// couvrir le contenu (en bas à gauche du contenu quand l'arbre est masqué : Options). 5 secondes pour
// un simple constat, 8 avec un bouton ; prolongé tant que la souris est dessus ; Échap le ferme ;
// jamais de focus pris ; une fenêtre modale ouverte le fait attendre sa fermeture.

import { envoyer, type ResultatAnnulation } from "./messages";
import { icone, type NomIcone } from "./icones";

/** Simple constat ; avec un bouton (« Annuler », « Ouvrir »), le temps de cliquer. */
const DUREE_MS = 5000;
const DUREE_AVEC_BOUTON_MS = 8000;

export interface OptionsToast {
  message: string;
  icone?: NomIcone;
  /** Jetons à annuler, dans l'ordre (ex. un classement puis le détachement qui l'a précédé). */
  annulations?: (string | undefined)[];
  /** Après une annulation réussie : la page se redessine. */
  apresAnnulation?: () => unknown;
  /** « Annuler » fait côté page (rien à défaire dans l'arrière-plan, ex. un réglage). */
  annulerLocal?: () => unknown;
  /** Bouton de plus, avant « Annuler » (ex. « Ouvrir » le dossier où l'on vient de classer). */
  action?: { libelle: string; faire: () => unknown };
}

let zone: HTMLElement | null = null;
let minuterie: number | undefined;

function zoneToasts(): HTMLElement {
  if (zone?.isConnected) return zone;
  zone = document.createElement("div");
  zone.className = "toasts";
  zone.setAttribute("role", "status");
  zone.setAttribute("aria-live", "polite");
  document.body.append(zone);
  return zone;
}

/** Fenêtre modale ouverte (le toast, dessous, passerait inaperçu). */
function fenetreOuverte(): HTMLDialogElement | null {
  return [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].find((d) => d.matches(":modal")) ?? null;
}

/** Échap ferme le toast, sauf dans une saisie ou une fenêtre (où Échap a déjà un sens). */
function installerEchap(): void {
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || ev.defaultPrevented || !zone?.childElementCount || fenetreOuverte()) return;
    const cible = ev.target as HTMLElement | null;
    if (cible?.closest("input, textarea, select, [contenteditable]") && !cible.closest(".toast")) return;
    zone.replaceChildren();
    window.clearTimeout(minuterie);
    ev.preventDefault();
  });
}
let echapInstalle = false;

export function toast(o: OptionsToast): void {
  // Une fenêtre est ouverte : le toast attend qu'elle se ferme (il resterait caché dessous).
  const fenetre = fenetreOuverte();
  if (fenetre) {
    fenetre.addEventListener("close", () => window.setTimeout(() => toast(o), 50), { once: true });
    return;
  }
  if (!echapInstalle) {
    installerEchap();
    echapInstalle = true;
  }
  const z = zoneToasts();
  window.clearTimeout(minuterie);
  const t = document.createElement("div");
  t.className = "toast";
  if (o.icone) t.append(icone(o.icone, 18));
  const texte = document.createElement("span");
  texte.className = "toast-texte";
  texte.textContent = o.message;
  t.append(texte);
  const actions = document.createElement("div");
  actions.className = "toast-actions";

  if (o.action) {
    const { libelle, faire } = o.action;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "toast-annuler";
    b.textContent = libelle;
    b.addEventListener("click", () => {
      t.remove();
      void faire();
    });
    actions.append(b);
  }

  const jetons = (o.annulations ?? []).filter((j): j is string => !!j);
  if (jetons.length) {
    const annuler = document.createElement("button");
    annuler.type = "button";
    annuler.className = "toast-annuler";
    annuler.textContent = "Annuler";
    annuler.addEventListener("click", async () => {
      annuler.disabled = true;
      let res: ResultatAnnulation = { ok: true, message: "C'est annulé." };
      try {
        for (const jeton of jetons) {
          res = await envoyer<ResultatAnnulation>({ type: "annuler", jeton });
          if (!res.ok) break;
        }
      } catch (e) {
        console.error("Argos : annulation", e);
        res = { ok: false, message: "L'annulation a échoué : voir la console." };
      }
      toast({ message: res.message, icone: res.ok ? "actualiser" : "x" });
      if (res.ok) await o.apresAnnulation?.();
    });
    actions.append(annuler);
  } else if (o.annulerLocal) {
    const annuler = document.createElement("button");
    annuler.type = "button";
    annuler.className = "toast-annuler";
    annuler.textContent = "Annuler";
    const faire = o.annulerLocal;
    annuler.addEventListener("click", async () => {
      annuler.disabled = true;
      try {
        await faire();
        toast({ message: "C'est annulé.", icone: "actualiser" });
      } catch (e) {
        console.error("Argos : annulation", e);
        toast({ message: "L'annulation a échoué : voir la console.", icone: "x" });
      }
    });
    actions.append(annuler);
  }

  const fermer = document.createElement("button");
  fermer.type = "button";
  fermer.className = "toast-fermer";
  fermer.setAttribute("aria-label", "Fermer");
  fermer.title = "Fermer";
  fermer.append(icone("x", 14));
  fermer.addEventListener("click", () => t.remove());
  t.append(fermer);
  if (actions.childElementCount) t.append(actions);

  const duree = actions.childElementCount ? DUREE_AVEC_BOUTON_MS : DUREE_MS;
  const partir = () => {
    window.clearTimeout(minuterie);
    minuterie = window.setTimeout(() => t.remove(), duree);
  };
  t.addEventListener("mouseenter", () => window.clearTimeout(minuterie));
  t.addEventListener("mouseleave", partir);
  z.replaceChildren(t);
  partir();
}

/**
 * Annonce qui ne suit pas un geste de l'utilisateur (classement automatique) : elle attend que le
 * toast affiché soit parti, pour ne pas lui retirer son « Annuler » (30 s au plus).
 */
export function toastApres(o: OptionsToast, attente = 0): void {
  if (zone?.isConnected && zone.childElementCount && attente < 30000) {
    window.setTimeout(() => toastApres(o, attente + 1000), 1000);
    return;
  }
  toast(o);
}
