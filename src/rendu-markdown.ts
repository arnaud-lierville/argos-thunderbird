// Rendu Markdown + LaTeX des textes libres (notes d'un dossier, description d'un domaine,
// champs « Texte long »). Chargé à la demande (import dynamique), comme la carte.
//
// - markdown-it (MIT) sans HTML brut : une balise tapée s'affiche telle quelle.
// - Formules : $…$ dans le texte, $$…$$ en bloc, rendues par KaTeX (MIT). Le « $ » doit être collé
//   à la formule ($x$, pas $ x $) : « 5 $ et 10 $ » reste du texte.
// - Pas d'image distante : ![texte](https://…) devient un simple lien (charger l'image révélerait
//   au site l'ouverture de la note).
// - Cases à cocher « - [ ] » / « - [x] » : cliquables dans l'aperçu (data-ligne = ligne du texte).

import MarkdownIt, { type StateBlock, type StateCore, type StateInline } from "markdown-it";
import katex from "katex";
import "katex/dist/katex.min.css";

function formule(tex: string, bloc: boolean): string {
  // throwOnError: false → une formule fausse s'affiche en rouge, sans casser le reste.
  return katex.renderToString(tex, { displayMode: bloc, throwOnError: false, output: "htmlAndMathml" });
}

/** $…$ dans une ligne (et $$…$$ au milieu d'un paragraphe). */
function mathEnLigne(state: StateInline, silencieux: boolean): boolean {
  const src = state.src;
  const debut = state.pos;
  if (src[debut] !== "$") return false;
  const double = src[debut + 1] === "$";
  const ouverture = double ? 2 : 1;
  const premier = src[debut + ouverture];
  // « $ » suivi d'un espace (ou en fin de texte) : un montant, pas une formule.
  if (!premier || /\s/.test(premier)) return false;
  // « 5$ », « 10 $, » : un montant (chiffre avant, ou ponctuation après).
  if (!double && (/\d[ \u00a0\u202f]?$/.test(src.slice(0, debut)) || /[,.;:!?)]/.test(premier))) return false;
  let fin = debut + ouverture;
  for (;;) {
    fin = src.indexOf(double ? "$$" : "$", fin);
    if (fin < 0) return false;
    // « \$ » : un dollar échappé dans la formule.
    if (src[fin - 1] === "\\") {
      fin++;
      continue;
    }
    // Fermeture précédée d'un espace, ou suivie d'un chiffre (« 5$ ») : pas une fin de formule.
    if (/\s/.test(src[fin - 1]) || (!double && /\d/.test(src[fin + 1] ?? ""))) {
      fin++;
      continue;
    }
    break;
  }
  const contenu = src.slice(debut + ouverture, fin);
  if (!contenu.trim()) return false;
  if (!silencieux) {
    const t = state.push(double ? "math_bloc_en_ligne" : "math_en_ligne", "math", 0);
    t.content = contenu;
  }
  state.pos = fin + ouverture;
  return true;
}

/** Bloc $$ … $$ sur ses propres lignes. */
function mathEnBloc(state: StateBlock, ligneDebut: number, ligneFin: number, silencieux: boolean): boolean {
  let pos = state.bMarks[ligneDebut] + state.tShift[ligneDebut];
  let max = state.eMarks[ligneDebut];
  if (state.src.slice(pos, pos + 2) !== "$$") return false;
  pos += 2;
  let premiere = state.src.slice(pos, max);
  // $$ … $$ sur une seule ligne.
  if (premiere.trim().endsWith("$$")) {
    if (silencieux) return true;
    premiere = premiere.trim().slice(0, -2);
    const t = state.push("math_bloc", "math", 0);
    t.content = premiere;
    t.map = [ligneDebut, ligneDebut + 1];
    state.line = ligneDebut + 1;
    return true;
  }
  let ligne = ligneDebut;
  let dernier = "";
  let trouve = false;
  while (++ligne < ligneFin) {
    pos = state.bMarks[ligne] + state.tShift[ligne];
    max = state.eMarks[ligne];
    const texte = state.src.slice(pos, max);
    if (texte.trim().endsWith("$$")) {
      dernier = texte.trim().slice(0, -2);
      trouve = true;
      break;
    }
  }
  if (!trouve) return false;
  if (silencieux) return true;
  const milieu = state.getLines(ligneDebut + 1, ligne, state.tShift[ligneDebut], false);
  const t = state.push("math_bloc", "math", 0);
  t.content = [premiere, milieu, dernier].filter((x) => x.trim()).join("\n");
  t.map = [ligneDebut, ligne + 1];
  state.line = ligne + 1;
  return true;
}

/** « [ ] » / « [x] » au début d'un élément de liste → case à cocher (repère : sa ligne dans le texte). */
function casesACocher(state: StateCore): void {
  const toks = state.tokens;
  for (let i = 2; i < toks.length; i++) {
    const t = toks[i];
    if (t.type !== "inline" || toks[i - 1].type !== "paragraph_open" || toks[i - 2].type !== "list_item_open") continue;
    const m = t.content.match(/^\[([ xX])\]\s/);
    const premier = t.children?.[0];
    if (!m || !premier || premier.type !== "text") continue;
    premier.content = premier.content.replace(/^\[[ xX]\]\s/, "");
    const caseTok = new state.Token("case_a_cocher", "input", 0);
    caseTok.meta = { coche: m[1] !== " ", ligne: toks[i - 1].map?.[0] ?? -1 };
    t.children!.unshift(caseTok);
    toks[i - 2].attrJoin("class", "tache");
  }
}

const md = new MarkdownIt({ html: false, linkify: true, breaks: true, typographer: false });
md.inline.ruler.after("escape", "math_en_ligne", mathEnLigne);
md.block.ruler.after("blockquote", "math_bloc", mathEnBloc, { alt: ["paragraph", "reference", "blockquote", "list"] });
md.core.ruler.after("inline", "cases_a_cocher", casesACocher);

md.renderer.rules.math_en_ligne = (toks, i) => formule(toks[i].content, false);
md.renderer.rules.math_bloc_en_ligne = (toks, i) => formule(toks[i].content, true);
md.renderer.rules.math_bloc = (toks, i) => `<div class="md-formule">${formule(toks[i].content, true)}</div>\n`;
md.renderer.rules.case_a_cocher = (toks, i) => {
  const { coche, ligne } = toks[i].meta as { coche: boolean; ligne: number };
  return `<input type="checkbox" class="md-case" data-ligne="${ligne}"${coche ? " checked" : ""}> `;
};
// Image : un lien vers elle, jamais chargée.
md.renderer.rules.image = (toks, i) => {
  const t = toks[i];
  const src = md.utils.escapeHtml(String(t.attrGet("src") ?? ""));
  const alt = md.utils.escapeHtml(t.content || "image");
  return `<a href="${src}" title="Image (non chargée) : ${src}">${alt}</a>`;
};

/** Texte Markdown + LaTeX → HTML sûr (pas de HTML brut, pas d'image chargée). */
export function rendreMarkdown(texte: string): string {
  return md.render(texte);
}
