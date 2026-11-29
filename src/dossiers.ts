// Onglet « Mes dossiers » (ouvert depuis le bouton « Dossiers » de la barre d'espaces).
// Squelette : arbre domaines → dossiers et fiche minimale.
// TODO V1 : vue Aujourd'hui, fil des conversations d'un dossier, édition des champs propres et des notes.

import { envoyer, type DomainesEtDossiers } from "./messages";
import type { Dossier } from "./types";

const arbre = document.getElementById("arbre") as HTMLElement;
const contenu = document.getElementById("contenu") as HTMLElement;
const q = document.getElementById("q") as HTMLInputElement;
const nouveau = document.getElementById("nouveau") as HTMLButtonElement;

let donnees: DomainesEtDossiers = { domaines: [], dossiers: [] };
let selection: string | "aujourdhui" = "aujourdhui";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

function afficherArbre(): void {
  const t = q.value.trim().toLowerCase();
  const items: HTMLElement[] = [];

  const auj = el("button", selection === "aujourdhui" ? "noeud actif" : "noeud", "Aujourd'hui");
  auj.addEventListener("click", () => choisir("aujourdhui"));
  items.push(auj);

  for (const dom of donnees.domaines) {
    const titre = el("div", "domaine");
    const p = el("span", "pastille");
    p.style.background = dom.couleur;
    titre.append(p, document.createTextNode(dom.nom));
    items.push(titre);

    for (const d of donnees.dossiers.filter((x) => x.domaineId === dom.id && x.etat !== "clos")) {
      if (t && !d.nom.toLowerCase().includes(t)) continue;
      const b = el("button", selection === d.id ? "noeud dossier actif" : "noeud dossier", d.nom);
      b.addEventListener("click", () => choisir(d.id));
      items.push(b);
    }
  }
  arbre.replaceChildren(...items);
}

function afficherContenu(): void {
  if (selection === "aujourdhui") {
    contenu.replaceChildren(
      el("h1", "", "Aujourd'hui"),
      el("p", "vide", "À venir : les conversations à traiter et celles en attente depuis trop longtemps."),
    );
    return;
  }
  const d = donnees.dossiers.find((x) => x.id === selection);
  if (!d) return;
  afficherFiche(d);
}

function afficherFiche(d: Dossier): void {
  const dom = donnees.domaines.find((x) => x.id === d.domaineId);
  const entete = el("div", "entete");
  const sur = el("div", "surtitre", dom?.nom ?? "");
  if (dom) sur.style.color = dom.couleur;
  entete.append(sur, el("h1", "", d.nom));

  const champs = el("div", "champs");
  for (const c of dom?.champs ?? []) {
    const bloc = el("div", "champ");
    bloc.append(el("div", "libelle", c.label), el("div", "valeur", d.valeurs[c.id] || "—"));
    champs.append(bloc);
  }

  contenu.replaceChildren(
    entete,
    champs,
    el("h2", "", "Conversations"),
    el("p", "vide", "À venir : le fil des conversations rattachées."),
  );
}

function choisir(id: string): void {
  selection = id;
  afficherArbre();
  afficherContenu();
}

async function charger(): Promise<void> {
  donnees = await envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" });
  afficherArbre();
  afficherContenu();
}

q.addEventListener("input", afficherArbre);

nouveau.addEventListener("click", async () => {
  // Provisoire : à remplacer par un vrai formulaire (choix du domaine, champs propres).
  const nom = prompt("Nom du dossier ?");
  if (!nom) return;
  const noms = donnees.domaines.map((d) => d.nom).join(", ");
  const domNom = prompt(`Domaine ? (${noms})`);
  const dom = donnees.domaines.find((d) => d.nom.toLowerCase() === domNom?.trim().toLowerCase());
  if (!dom) return;
  const d = await envoyer<Dossier>({ type: "creerDossier", domaineId: dom.id, nom });
  await charger();
  choisir(d.id);
});

charger().catch((e) => {
  contenu.textContent = "Erreur : voir la console de débogage.";
  console.error(e);
});
