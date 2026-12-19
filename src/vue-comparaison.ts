// Aperçu d'un import (fichier ou mail) : ce que le remplacement ferait apparaître, disparaître ou changer.
// Affiché dans la fenêtre de confirmation de `importerContenu` (sauvegarde.ts). Calcul : comparaison.ts.

import type { Comparaison, LigneComparaison } from "./comparaison";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe = "", texte = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}

function quand(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

/** Avertissements, tableau des différences et détail replié. */
export function apercuComparaison(c: Comparaison): HTMLElement {
  const bloc = el("div", "apercu-import");

  const avertir = (texte: string) => bloc.append(el("p", "apercu-avertissement", texte));
  if (!c.origineCommune) {
    avertir(
      "Ces données et la sauvegarde n'ont aucun dossier ni aucune conversation en commun : elles ont été créées séparément (deux ordinateurs partis chacun de zéro ?). Tout ce qui est ici serait remplacé.",
    );
  } else if (c.apresSauvegarde > 0) {
    avertir(
      `${pluriel(c.apresSauvegarde, "changement a été fait", "changements ont été faits")} ici après la date de la sauvegarde : ${c.apresSauvegarde > 1 ? "ils seraient perdus" : "il serait perdu"}.`,
    );
  }
  if (c.identique) {
    bloc.append(el("p", "apercu-identique", "La sauvegarde contient les mêmes données qu'ici : l'importer ne changerait rien."));
  }
  const dates: string[] = [];
  if (c.derniereIci) dates.push(`dernière modification ici : ${quand(c.derniereIci)}`);
  if (c.derniereSauvegarde) dates.push(`dans la sauvegarde : ${quand(c.derniereSauvegarde)}`);
  if (dates.length) {
    const p = el("p", "apercu-dates", dates.join(" ; ") + ".");
    p.textContent = p.textContent!.charAt(0).toUpperCase() + p.textContent!.slice(1);
    bloc.append(p);
  }

  if (c.identique) return bloc;

  const lignes = c.lignes.filter((l) => l.apparaitraient + l.disparaitraient + l.changeraient + l.identiques > 0);
  const table = el("table", "apercu-tableau");
  const tete = el("tr");
  for (const t of ["", "Apparaîtraient", "Disparaîtraient", "Changeraient", "Identiques"]) tete.append(el("th", "", t));
  table.append(el("thead"));
  table.tHead!.append(tete);
  const corps = el("tbody");
  for (const l of lignes) {
    const tr = el("tr");
    const th = el("th", "", l.libelle);
    th.scope = "row";
    tr.append(th);
    for (const [n, classe] of [
      [l.apparaitraient, "plus"],
      [l.disparaitraient, "moins"],
      [l.changeraient, "change"],
      [l.identiques, "pareil"],
    ] as const) {
      tr.append(el("td", n ? classe : "zero", n ? String(n) : "·"));
    }
    corps.append(tr);
  }
  table.append(corps);
  bloc.append(table);

  const avecDetail = lignes.filter((l) => l.apparaitraient + l.disparaitraient + l.changeraient > 0);
  if (avecDetail.length) {
    const details = el("details", "apercu-detail");
    details.append(el("summary", "", "Voir le détail"));
    for (const l of avecDetail) details.append(detailLigne(l));
    bloc.append(details);
  }
  return bloc;
}

function detailLigne(l: LigneComparaison): HTMLElement {
  const s = el("section");
  s.append(el("h3", "", l.libelle));
  const liste = (titre: string, total: number, noms: string[], classe: string) => {
    if (!total) return;
    s.append(el("p", `apercu-sous-titre ${classe}`, `${titre} (${total})`));
    const ul = el("ul");
    for (const n of noms) ul.append(el("li", "", n));
    if (total > noms.length) ul.append(el("li", "apercu-reste", `… et ${total - noms.length} autre${total - noms.length > 1 ? "s" : ""}`));
    s.append(ul);
  };
  liste("Apparaîtraient", l.apparaitraient, l.detail.apparaitraient, "plus");
  liste("Disparaîtraient", l.disparaitraient, l.detail.disparaitraient, "moins");
  liste("Changeraient", l.changeraient, l.detail.changeraient, "change");
  return s;
}
