// Apparence « Croquis » : annotations dessinées à la main (rough-notation, MIT), posées seulement
// quand data-theme vaut « croquis ». La bibliothèque n'est chargée qu'à ce moment-là.
//
// dossiers.ts marque les éléments : data-croquis (type de trait) et data-croquis-cle (identité
// stable d'un affichage à l'autre). Le trait est ajouté dans le parent de l'élément, qui doit
// être positionné (themes.css) : il suit donc l'élément quand la page bouge.
// Couleurs : currentColor, réglé dans themes.css.

import type { annotate } from "rough-notation";

type Annotation = ReturnType<typeof annotate>;
type TypeTrait = "souligne" | "entoure" | "surligne";

const TRAITS = {
  souligne: { type: "underline", strokeWidth: 2, padding: 1, iterations: 1 },
  entoure: { type: "circle", strokeWidth: 1.5, padding: [3, 7], iterations: 1 },
  surligne: { type: "highlight", padding: [1, 3], iterations: 3 },
} as const satisfies Record<TypeTrait, object>;

const DUREE_TRAIT = 500;
const DUREE_COCHE = 450;

/** Zones annotées : chacune est reposée seule (l'arbre ne coupe pas l'animation du contenu). */
interface Zone {
  annotations: Annotation[];
  /** Annotations déjà affichées : elles ne s'animent plus aux mises à jour. */
  vues: Set<string>;
  /** Numéro de la dernière pose demandée (une pose dépassée s'arrête). */
  tour: number;
}
const zones = new Map<HTMLElement, Zone>();

export function croquisActif(): boolean {
  return document.documentElement.dataset.theme === "croquis";
}

function sansAnimation(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Même clé, même graine : le trait ne change pas d'un affichage à l'autre. */
function graine(cle: string): number {
  let h = 0;
  for (const c of cle) h = (Math.imul(h, 31) + c.codePointAt(0)!) | 0;
  return Math.abs(h) || 1;
}

/** Retire les traits et leurs écouteurs (fenêtre, taille). */
function retirer(z: Zone): void {
  for (const a of z.annotations) a.remove();
  z.annotations = [];
}

/** À appeler après chaque reconstruction de la zone. Sans effet dans les autres apparences. */
export function poserCroquis(element: HTMLElement): void {
  const z = zones.get(element);
  if (!z) return;
  retirer(z);
  const tour = ++z.tour;
  if (!croquisActif()) {
    z.vues.clear();
    return;
  }
  const cibles = [...element.querySelectorAll<HTMLElement>("[data-croquis]")];
  if (!cibles.length) {
    z.vues.clear();
    return;
  }
  void import("rough-notation")
    .then(({ annotate }) => {
      if (tour !== z.tour || !croquisActif()) return;
      const presentes = new Set<string>();
      for (const cible of cibles) {
        const trait = TRAITS[cible.dataset.croquis as TypeTrait];
        if (!trait || !cible.isConnected) continue;
        const cle = cible.dataset.croquisCle ?? "";
        presentes.add(cle);
        const a = annotate(cible, {
          ...trait,
          padding: "padding" in trait ? (trait.padding as number | [number, number]) : 0,
          color: "currentColor",
          animate: !sansAnimation() && !z.vues.has(cle),
          animationDuration: DUREE_TRAIT,
        });
        // Graine : champ privé de rough-notation 0.5.1 (version figée dans package.json).
        (a as unknown as { _seed: number })._seed = graine(cle);
        a.show();
        z.annotations.push(a);
      }
      z.vues = presentes;
    })
    .catch((e) => console.error("Argos : croquis", e));
}

/** À appeler une fois : zones à annoter, et suivi des changements d'apparence. */
export function installerCroquis(...elements: HTMLElement[]): void {
  for (const e of elements) zones.set(e, { annotations: [], vues: new Set(), tour: 0 });
  let theme = document.documentElement.dataset.theme;
  new MutationObserver(() => {
    const nouveau = document.documentElement.dataset.theme;
    if (nouveau === theme) return;
    theme = nouveau;
    for (const e of zones.keys()) poserCroquis(e);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}

/** Marque un élément à annoter. */
export function marquerCroquis<T extends HTMLElement>(e: T, trait: TypeTrait, cle: string): T {
  e.dataset.croquis = trait;
  e.dataset.croquisCle = `${trait}:${cle}`;
  return e;
}

/** Coche tracée dans un bouton (rough-notation n'en a pas) ; rend la main à la fin du tracé. */
export function tracerCoche(bouton: HTMLElement): Promise<void> {
  if (!croquisActif() || !bouton.isConnected) return Promise.resolve();
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "croquis-coche");
  svg.setAttribute("aria-hidden", "true");
  const trait = document.createElementNS(ns, "path");
  trait.setAttribute("d", "M3.5 13.2c2 1.4 3.6 3.3 5 5.8C11.6 12.6 15.4 7.6 21 3.6");
  trait.setAttribute("pathLength", "1");
  svg.append(trait);
  bouton.append(svg);
  return new Promise((fin) => setTimeout(fin, DUREE_COCHE));
}
