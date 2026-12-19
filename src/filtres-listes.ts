// Barre de filtres des listes de classement : conversations « à attribuer » (page du domaine),
// conversations d'un dossier (fiche), fils d'« À classer ». Elle filtre ce qui est déjà affiché : rien
// n'est stocké, rien n'est relu dans les mails. Les filtres d'une liste sont gardés tant que l'onglet
// est ouvert (mémoire de session), et repartent vides à la réouverture : un filtre oublié ne doit pas
// faire croire que des mails ont disparu.

import type { EtatRattachement } from "./types";

export type Periode = "" | "7" | "30" | "90";
export type Sens = "" | "recus" | "moi";

export interface FiltresListe {
  /** Mots cherchés (objet, noms et adresses des correspondants), sans accents, tous présents. */
  texte: string;
  /** Dernier mail dans les N derniers jours ("" : tout). */
  periode: Periode;
  /** États retenus (vide : tous). Listes de conversations seulement. */
  etats: EtatRattachement[];
  /** Compte (clé), "" : tous. Listes de conversations (À classer a son filtre partagé). */
  compte: string;
  /** Dernier mail reçu, ou écrit par moi. À classer seulement. */
  sens: Sens;
  /** Seulement les fils avec un mail non lu. À classer seulement. */
  nonLus: boolean;
  tri: "recents" | "anciens";
  /** « Plus de filtres » déplié. */
  plus: boolean;
}

const memoire = new Map<string, FiltresListe>();

export function filtresVides(): FiltresListe {
  return { texte: "", periode: "", etats: [], compte: "", sens: "", nonLus: false, tri: "recents", plus: false };
}

/** Filtres d'une liste (clé : « aClasser », « attribuer:<domaine> », « fiche:<dossier> »). */
export function filtresDe(cle: string): FiltresListe {
  let f = memoire.get(cle);
  if (!f) memoire.set(cle, (f = filtresVides()));
  return f;
}

/** Un filtre réduit-il la liste ? (Le tri n'en est pas un.) */
export function filtresActifs(f: FiltresListe): boolean {
  return !!(f.texte.trim() || f.periode || f.etats.length || f.compte || f.sens || f.nonLus);
}

export function sansAccents(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Tous les mots du filtre sont-ils dans ce texte ? */
export function correspondTexte(f: FiltresListe, texte: string): boolean {
  const mots = sansAccents(f.texte).split(/\s+/).filter(Boolean);
  if (!mots.length) return true;
  const t = sansAccents(texte);
  return mots.every((m) => t.includes(m));
}

/** Date (ISO) dans la période du filtre ? */
export function dansPeriode(f: FiltresListe, iso: string): boolean {
  if (!f.periode) return true;
  return Date.parse(iso) >= Date.now() - Number(f.periode) * 864e5;
}

/** Trie selon le filtre (date ISO de chaque élément). */
export function trier<T>(liste: T[], f: FiltresListe, date: (x: T) => string): T[] {
  const sens = f.tri === "anciens" ? 1 : -1;
  return [...liste].sort((a, b) => sens * date(a).localeCompare(date(b)));
}

export interface OptionsBarre {
  /** Clé de la liste : le champ de saisie la porte (focus rendu après un redessin complet). */
  cle: string;
  total: number;
  affiches: number;
  /** Puces d'état (listes de conversations). */
  etats?: { id: EtatRattachement; label: string }[];
  /** Puces de compte (listes de conversations, avec plusieurs comptes). */
  comptes?: { id: string; nom: string; couleur: string }[];
  /** Sens et non lus (À classer), sous « Plus de filtres ». */
  aClasser?: boolean;
  /** Après chaque changement : redessiner la liste. */
  changer: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe = "", texte = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}

/** Groupe de puces à choix unique (ou multiple, `multiple`). */
function puces(libelle: string, choix: { id: string; label: string; couleur?: string }[], actifs: (id: string) => boolean, choisir: (id: string) => void): HTMLElement {
  const g = el("div", "filtres-puces");
  g.setAttribute("role", "group");
  g.setAttribute("aria-label", libelle);
  for (const c of choix) {
    const b = el("button", actifs(c.id) ? "filtre actif" : "filtre", c.label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(actifs(c.id)));
    if (c.couleur) b.style.setProperty("--compte", c.couleur);
    b.addEventListener("click", () => choisir(c.id));
    g.append(b);
  }
  return g;
}

let minuterieTexte: number | undefined;

/**
 * Barre de filtres : saisie (effet à la frappe), tri, compte « 12 sur 40 » et « Effacer les filtres » ;
 * puis période, états, comptes ; « Plus de filtres » (sens, non lus) pour À classer.
 */
export function barreFiltres(f: FiltresListe, o: OptionsBarre): HTMLElement {
  const barre = el("div", "barre-filtres");
  const haut = el("div", "filtres-haut");
  const saisie = el("input", "filtres-texte");
  saisie.type = "search";
  saisie.placeholder = "Filtrer : objet, personne, adresse…";
  saisie.setAttribute("aria-label", "Filtrer la liste");
  saisie.value = f.texte;
  saisie.dataset.filtreCle = o.cle;
  saisie.addEventListener("input", () => {
    f.texte = saisie.value;
    window.clearTimeout(minuterieTexte);
    minuterieTexte = window.setTimeout(o.changer, 150);
  });
  const tri = el("select", "filtres-tri");
  tri.setAttribute("aria-label", "Ordre");
  for (const [v, l] of [["recents", "Récents d'abord"], ["anciens", "Anciens d'abord"]]) {
    const opt = el("option", "", l);
    opt.value = v;
    opt.selected = f.tri === v;
    tri.append(opt);
  }
  tri.addEventListener("change", () => {
    f.tri = tri.value as FiltresListe["tri"];
    o.changer();
  });
  // Chevron Lucide dessiné par le conteneur (comme les autres listes d'Argos), pas celui du système.
  const enveloppe = el("span", "avec-chevron filtres-tri-enveloppe");
  enveloppe.append(tri);
  haut.append(saisie, enveloppe);
  if (filtresActifs(f)) {
    const compte = el("span", "filtres-compte", `${o.affiches} sur ${o.total}`);
    compte.setAttribute("role", "status");
    const effacer = el("button", "lien", "Effacer les filtres");
    effacer.type = "button";
    effacer.addEventListener("click", () => {
      Object.assign(f, { ...filtresVides(), tri: f.tri, plus: f.plus });
      o.changer();
    });
    haut.append(compte, effacer);
  }
  barre.append(haut);

  const bas = el("div", "filtres-bas");
  bas.append(
    puces("Période du dernier mail", [
      { id: "", label: "Tout" },
      { id: "7", label: "7 jours" },
      { id: "30", label: "30 jours" },
      { id: "90", label: "3 mois" },
    ], (id) => f.periode === id, (id) => {
      f.periode = id as Periode;
      o.changer();
    }),
  );
  if (o.etats) {
    bas.append(
      puces("États", o.etats, (id) => f.etats.includes(id as EtatRattachement), (id) => {
        const e = id as EtatRattachement;
        f.etats = f.etats.includes(e) ? f.etats.filter((x) => x !== e) : [...f.etats, e];
        o.changer();
      }),
    );
  }
  if (o.comptes && o.comptes.length > 1) {
    bas.append(
      puces("Compte", [{ id: "", label: "Tous les comptes" }, ...o.comptes.map((c) => ({ id: c.id, label: c.nom, couleur: c.couleur }))], (id) => f.compte === id, (id) => {
        f.compte = id;
        o.changer();
      }),
    );
  }
  if (o.aClasser) {
    const plus = el("button", "lien filtres-plus", f.plus ? "Moins de filtres" : "Plus de filtres");
    plus.type = "button";
    plus.setAttribute("aria-expanded", String(f.plus));
    plus.addEventListener("click", () => {
      f.plus = !f.plus;
      o.changer();
    });
    bas.append(plus);
    if (f.plus || f.sens || f.nonLus) {
      bas.append(
        puces("Dernier mail", [
          { id: "", label: "Tous" },
          { id: "recus", label: "Reçus" },
          { id: "moi", label: "Écrits par moi en dernier" },
        ], (id) => f.sens === id, (id) => {
          f.sens = id as Sens;
          o.changer();
        }),
        puces("Lecture", [{ id: "nonLus", label: "Non lus seulement" }], () => f.nonLus, () => {
          f.nonLus = !f.nonLus;
          o.changer();
        }),
      );
    }
  }
  barre.append(bas);
  return barre;
}

/** Après un redessin complet de la vue : le focus revient dans la saisie du filtre, curseur à la fin. */
export function rendreFocusFiltre(cle: string, avant: Element | null): void {
  if (!(avant instanceof HTMLInputElement) || avant.dataset.filtreCle !== cle) return;
  // Plusieurs copies de la barre (une par section en tuiles) : celle qui est visible.
  const saisie = [...document.querySelectorAll<HTMLInputElement>(`input[data-filtre-cle="${CSS.escape(cle)}"]`)].find((x) => x.offsetParent !== null);
  if (!saisie) return;
  saisie.focus({ preventScroll: true });
  saisie.setSelectionRange(saisie.value.length, saisie.value.length);
}
