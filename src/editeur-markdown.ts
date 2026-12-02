// Éditeur des textes libres en Markdown + LaTeX : aperçu mis en forme, ou saisie avec une barre
// d'outils. Utilisé pour les notes d'un dossier, la description d'un domaine et les champs
// « Texte long ». Le texte reste enregistré tel quel (Markdown = texte lisible) : rien ne change
// dans les données. Le rendu (markdown-it + KaTeX) est chargé à la première utilisation.

import { icone, type NomIcone } from "./icones";

export interface EditeurMarkdown {
  element: HTMLElement;
  lire(): string;
  /** Appelle `f` à chaque modification (frappe, outil, case cochée dans l'aperçu). */
  surChangement(f: () => void): void;
}

type Rendu = typeof import("./rendu-markdown");
let rendu: Promise<Rendu> | null = null;
function chargerRendu(): Promise<Rendu> {
  rendu ??= import("./rendu-markdown");
  return rendu;
}

/** Ouvre un lien (navigateur par défaut) : fourni par la page, qui passe par l'arrière-plan. */
let ouvrirLien: (url: string) => void = () => {};
export function definirOuvertureLiens(f: (url: string) => void): void {
  ouvrirLien = f;
}

/** Texte sans les marques Markdown, pour un aperçu d'une ligne (« **Visite** le 12 » → « Visite le 12 »). */
export function texteSansMarques(md: string): string {
  return md
    .replace(/\$\$?([^$]*)\$\$?/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(#{1,6}\s|>\s?|[-*+]\s(\[[ xX]\]\s)?|\d+\.\s)/gm, "")
    .replace(/[*_`~]/g, "")
    .trim();
}

interface Outil {
  icone: NomIcone;
  titre: string;
  appliquer(t: HTMLTextAreaElement): void;
}

/** Entoure la sélection (ou insère un modèle, sélection sur `exemple`). */
function entourer(t: HTMLTextAreaElement, avant: string, apres: string, exemple: string): void {
  const { selectionStart: d, selectionEnd: f, value: v } = t;
  const choisi = v.slice(d, f) || exemple;
  t.setRangeText(avant + choisi + apres, d, f, "end");
  if (d === f) t.setSelectionRange(d + avant.length, d + avant.length + exemple.length);
  t.focus();
}

/** Préfixe chaque ligne de la sélection (listes, titre). Un second clic retire le préfixe. */
function prefixer(t: HTMLTextAreaElement, prefixe: (i: number) => string, motif: RegExp): void {
  const v = t.value;
  const debut = v.lastIndexOf("\n", t.selectionStart - 1) + 1;
  const finLigne = v.indexOf("\n", t.selectionEnd);
  const fin = finLigne < 0 ? v.length : finLigne;
  const lignes = v.slice(debut, fin).split("\n");
  const retirer = lignes.every((l) => motif.test(l));
  const nouvelles = lignes.map((l, i) => (retirer ? l.replace(motif, "") : prefixe(i) + l));
  t.setRangeText(nouvelles.join("\n"), debut, fin, "select");
  t.focus();
}

const OUTILS: Outil[] = [
  { icone: "gras", titre: "Gras (Ctrl+B)", appliquer: (t) => entourer(t, "**", "**", "texte") },
  { icone: "italique", titre: "Italique (Ctrl+I)", appliquer: (t) => entourer(t, "*", "*", "texte") },
  { icone: "titre", titre: "Titre", appliquer: (t) => prefixer(t, () => "## ", /^#{1,6}\s/) },
  { icone: "liste", titre: "Liste à puces", appliquer: (t) => prefixer(t, () => "- ", /^[-*+]\s(?!\[)/) },
  { icone: "listeNumerotee", titre: "Liste numérotée", appliquer: (t) => prefixer(t, (i) => `${i + 1}. `, /^\d+\.\s/) },
  { icone: "caseCochee", titre: "Liste de choses à faire", appliquer: (t) => prefixer(t, () => "- [ ] ", /^[-*+]\s\[[ xX]\]\s/) },
  { icone: "lien", titre: "Lien", appliquer: (t) => entourer(t, "[", "](https://)", "texte du lien") },
  { icone: "sigma", titre: "Formule dans le texte : $x^2$", appliquer: (t) => entourer(t, "$", "$", "x^2") },
  {
    icone: "sigmaBloc",
    titre: "Formule centrée : $$ … $$",
    appliquer: (t) => {
      const avant = t.selectionStart > 0 && t.value[t.selectionStart - 1] !== "\n" ? "\n" : "";
      entourer(t, `${avant}$$\n`, "\n$$\n", "\\int_0^1 f(x)\\,dx");
    },
  },
  { icone: "code", titre: "Code", appliquer: (t) => entourer(t, "`", "`", "code") },
];

const MEMO = [
  ["**gras**", "*italique*", "## Titre"],
  ["- liste", "1. liste numérotée", "- [ ] à faire"],
  ["[texte](https://…)", "$x^2$ (formule)", "$$ … $$ (formule centrée)"],
  ["| a | b | (tableau)", "> citation", "`code`"],
];

export function editeurMarkdown(
  valeur: string,
  opts: { libelle: string; placeholder?: string; lignes?: number },
): EditeurMarkdown {
  const bloc = document.createElement("div");
  bloc.className = "editeur-md";
  const barre = document.createElement("div");
  barre.className = "md-barre";
  const zone = document.createElement("textarea");
  zone.className = "notes md-saisie";
  zone.rows = opts.lignes ?? 6;
  zone.value = valeur;
  zone.placeholder = opts.placeholder ?? "";
  zone.setAttribute("aria-label", opts.libelle);
  const apercu = document.createElement("div");
  apercu.className = "md-rendu";
  apercu.title = "Double-clic pour modifier";
  const aide = document.createElement("details");
  aide.className = "md-aide";
  const resume = document.createElement("summary");
  resume.textContent = "Aide Markdown";
  const table = document.createElement("table");
  for (const rang of MEMO) {
    const tr = table.insertRow();
    for (const c of rang) {
      const code = document.createElement("code");
      code.textContent = c;
      tr.insertCell().append(code);
    }
  }
  aide.append(resume, table);

  const ecouteurs: (() => void)[] = [];
  const signaler = () => ecouteurs.forEach((f) => f());
  zone.addEventListener("input", signaler);

  const outils = document.createElement("div");
  outils.className = "md-outils";
  outils.setAttribute("role", "toolbar");
  outils.setAttribute("aria-label", `Mise en forme : ${opts.libelle}`);
  for (const o of OUTILS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "md-outil";
    b.title = o.titre;
    b.setAttribute("aria-label", o.titre);
    b.append(icone(o.icone, 15));
    // mousedown : la sélection de la saisie n'est pas perdue avant le clic.
    b.addEventListener("mousedown", (ev) => ev.preventDefault());
    b.addEventListener("click", () => {
      o.appliquer(zone);
      signaler();
    });
    outils.append(b);
  }
  const bascule = document.createElement("button");
  bascule.type = "button";
  bascule.className = "secondaire petit md-bascule";
  barre.append(outils, bascule);

  let edition = !valeur.trim();
  const afficher = async () => {
    bloc.classList.toggle("en-edition", edition);
    outils.hidden = !edition;
    zone.hidden = !edition;
    aide.hidden = !edition;
    apercu.hidden = edition;
    bascule.textContent = edition ? "Terminé" : "Modifier";
    bascule.title = edition ? "Afficher la mise en forme (Échap)" : "Modifier le texte (ou double-clic)";
    if (edition) return;
    if (!zone.value.trim()) {
      apercu.replaceChildren();
      apercu.classList.add("vide");
      apercu.textContent = opts.placeholder ?? "";
      return;
    }
    apercu.classList.remove("vide");
    try {
      const { rendreMarkdown } = await chargerRendu();
      // HTML sûr : markdown-it sans HTML brut, formules rendues par KaTeX, aucune image chargée.
      apercu.innerHTML = rendreMarkdown(zone.value);
    } catch (e) {
      apercu.textContent = zone.value;
      console.error("Argos : rendu Markdown impossible", e);
    }
  };
  const basculer = (versEdition: boolean) => {
    edition = versEdition;
    void afficher();
    if (edition) zone.focus();
  };
  bascule.addEventListener("click", () => basculer(!edition));
  apercu.addEventListener("dblclick", (ev) => {
    if ((ev.target as HTMLElement).closest("a, input")) return;
    basculer(true);
  });
  zone.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      basculer(false);
      return;
    }
    if (!(ev.ctrlKey || ev.metaKey)) return;
    const k = ev.key.toLowerCase();
    if (k === "b" || k === "i") {
      ev.preventDefault();
      OUTILS[k === "b" ? 0 : 1].appliquer(zone);
      signaler();
    }
  });
  // Liens : ouverts dans le navigateur ; cases à cocher : le texte est modifié.
  apercu.addEventListener("click", (ev) => {
    const cible = ev.target as HTMLElement;
    const a = cible.closest("a");
    if (a) {
      ev.preventDefault();
      const url = a.getAttribute("href") ?? "";
      if (/^https?:\/\//i.test(url)) ouvrirLien(url);
      return;
    }
    if (cible instanceof HTMLInputElement && cible.classList.contains("md-case")) {
      const n = Number(cible.dataset.ligne);
      const lignes = zone.value.split("\n");
      if (!(n >= 0 && n < lignes.length)) return;
      lignes[n] = lignes[n].replace(/\[([ xX])\]/, (_, c: string) => (c === " " ? "[x]" : "[ ]"));
      zone.value = lignes.join("\n");
      signaler();
    }
  });

  bloc.append(barre, zone, apercu, aide);
  void afficher();
  return { element: bloc, lire: () => zone.value, surChangement: (f) => ecouteurs.push(f) };
}
