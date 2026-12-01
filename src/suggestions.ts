// Liste de suggestions sous une saisie, aux couleurs du thème.
// Remplace <datalist> : Thunderbird l'affiche dans une petite fenêtre native, sans chevron,
// qu'aucune feuille de style ne peut habiller.
//
// Ouverture : clic dans la saisie (ou sur le chevron), flèche ↓, ou frappe (liste filtrée).
// Clavier : ↑ ↓ pour parcourir, Entrée pour choisir, Échap pour fermer (sans fermer le dialogue).
// Un choix remplit la saisie puis déclenche « input » et « change », comme une frappe.

/** Nombre maximal de suggestions affichées (la frappe affine). */
const MAX_SUGGESTIONS = 60;

let numero = 0;
/** Une seule liste ouverte à la fois. */
let fermerOuverte: (() => void) | null = null;

function normaliser(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Entoure la saisie d'un conteneur (chevron, liste) et renvoie ce conteneur, à insérer
 * à la place de la saisie. `source` est relue à chaque ouverture (listes mises à jour).
 */
export function avecSuggestions(input: HTMLInputElement, source: () => string[]): HTMLElement {
  const conteneur = document.createElement("span");
  conteneur.className = "avec-chevron";
  const liste = document.createElement("ul");
  liste.className = "suggestions";
  liste.id = `suggestions-${++numero}`;
  liste.setAttribute("role", "listbox");
  liste.hidden = true;
  input.autocomplete = "off";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", liste.id);
  input.setAttribute("aria-expanded", "false");

  let elements: string[] = [];
  let actif = -1;

  /** Sous la saisie, ou au-dessus si la place manque en bas (position fixe : rien ne la coupe). */
  const placer = () => {
    const r = input.getBoundingClientRect();
    const dessous = window.innerHeight - r.bottom;
    const auDessus = dessous < 180 && r.top > dessous;
    liste.style.left = `${r.left}px`;
    // Au moins la largeur de la saisie ; plus large (jusqu'à 480 px, sans sortir de la fenêtre)
    // pour afficher les libellés longs en entier.
    liste.style.minWidth = `${r.width}px`;
    liste.style.maxWidth = `${Math.max(r.width, Math.min(480, window.innerWidth - r.left - 8))}px`;
    liste.style.top = auDessus ? "" : `${r.bottom + 2}px`;
    liste.style.bottom = auDessus ? `${window.innerHeight - r.top + 2}px` : "";
    liste.style.maxHeight = `${Math.max(120, Math.min(300, (auDessus ? r.top : dessous) - 12))}px`;
  };

  const surDefilement = (e: Event) => {
    if (e.target instanceof Node && liste.contains(e.target)) return;
    fermer();
  };

  function fermer(): void {
    if (liste.hidden) return;
    liste.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    window.removeEventListener("scroll", surDefilement, true);
    window.removeEventListener("resize", fermer);
    if (fermerOuverte === fermer) fermerOuverte = null;
  }

  /** `tout` : toute la liste (ouverture) ; sinon filtrée par le texte saisi (chaque mot, sans accents). */
  const afficher = (tout: boolean) => {
    const mots = normaliser(input.value.trim()).split(/\s+/).filter(Boolean);
    const toutes = source();
    elements = (tout || !mots.length ? toutes : toutes.filter((s) => mots.every((m) => normaliser(s).includes(m)))).slice(
      0,
      MAX_SUGGESTIONS,
    );
    if (!elements.length) return fermer();
    liste.replaceChildren(
      ...elements.map((s, i) => {
        const li = document.createElement("li");
        li.id = `${liste.id}-${i}`;
        li.setAttribute("role", "option");
        li.textContent = s;
        li.title = s;
        if (s === input.value) li.classList.add("courant");
        // mousedown (et non click) : la saisie ne perd pas le focus avant le choix.
        li.addEventListener("mousedown", (e) => {
          e.preventDefault();
          choisir(i);
        });
        return li;
      }),
    );
    actif = -1;
    if (liste.hidden) {
      fermerOuverte?.();
      fermerOuverte = fermer;
      liste.hidden = false;
      input.setAttribute("aria-expanded", "true");
      window.addEventListener("scroll", surDefilement, true);
      window.addEventListener("resize", fermer);
    }
    placer();
    liste.querySelector(".courant")?.scrollIntoView({ block: "nearest" });
  };

  const marquer = (i: number) => {
    actif = i;
    [...liste.children].forEach((li, j) => li.classList.toggle("actif", j === i));
    const li = liste.children[i];
    if (li) {
      li.scrollIntoView({ block: "nearest" });
      input.setAttribute("aria-activedescendant", li.id);
    }
  };

  const choisir = (i: number) => {
    const v = elements[i];
    if (v === undefined) return;
    input.value = v;
    fermer();
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };

  // Clic dans la liste (barre de défilement comprise) : la saisie garde le focus.
  liste.addEventListener("mousedown", (e) => e.preventDefault());
  input.addEventListener("click", () => (liste.hidden ? afficher(true) : fermer()));
  // Frappe de l'utilisateur seulement (pas l'« input » envoyé par choisir).
  input.addEventListener("input", (e) => {
    if (e.isTrusted) afficher(false);
  });
  input.addEventListener("blur", fermer);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (liste.hidden) afficher(true);
      else marquer(Math.min(actif + 1, elements.length - 1));
    } else if (e.key === "ArrowUp" && !liste.hidden) {
      e.preventDefault();
      marquer(Math.max(actif - 1, 0));
    } else if (e.key === "Enter" && !liste.hidden && actif >= 0) {
      e.preventDefault(); // pas d'envoi du formulaire
      choisir(actif);
    } else if (e.key === "Escape" && !liste.hidden) {
      e.preventDefault(); // ferme la liste, pas le dialogue
      e.stopPropagation();
      fermer();
    }
  });

  conteneur.append(input, liste);
  return conteneur;
}
