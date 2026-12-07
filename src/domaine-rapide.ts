// Création rapide d'un domaine pendant un classement (fenêtre « Classer… », popup du mail, clic
// droit) : nom, champs repris d'un modèle ou d'un domaine, premier dossier facultatif. Le reste
// (description, compte habituel, autres champs) se complète dans « Modifier le domaine ».

import { envoyer, type DomaineSaisi } from "./messages";
import { MODELES_DOMAINE, PALETTE } from "./modeles";
import type { Domaine, Dossier } from "./types";

interface OptionsDomaineRapide {
  /** Nom proposé (texte de la recherche). */
  nom: string;
  domaines: Domaine[];
  annuler(): void;
  /** Domaine créé : classer dans ce dossier (le premier dossier, sinon « à attribuer plus tard »). */
  classer(dossierId: string): Promise<void>;
  /** Texte du bouton de création (« Créer et classer » par défaut). */
  libelle?: string;
}

const MODELE = "modele:";
const DOMAINE = "domaine:";

function champsDe(depart: string, domaines: Domaine[]): Pick<DomaineSaisi, "champs" | "description" | "icone"> {
  const modele = MODELES_DOMAINE.find((m) => MODELE + m.id === depart);
  if (modele) {
    return { champs: modele.champs.filter((c) => !c.decoche).map(({ decoche: _, ...c }) => c), description: modele.description, icone: modele.icone };
  }
  const domaine = domaines.find((d) => DOMAINE + d.id === depart);
  return {
    champs: (domaine?.champs ?? [])
      .filter((c) => !c.masque)
      .map(({ label, type, options, echeance }) => ({ label, type, ...(options ? { options } : {}), ...(echeance ? { echeance } : {}) })),
  };
}

/** Affiche le formulaire dans `zone` (sans <form> : la zone peut déjà être dans un formulaire). */
export function afficherDomaineRapide(zone: HTMLElement, opts: OptionsDomaineRapide): void {
  const saisie = (libelle: string, controle: HTMLElement): HTMLLabelElement => {
    const l = document.createElement("label");
    l.className = "saisie";
    const s = document.createElement("span");
    s.textContent = libelle;
    l.append(s, controle);
    return l;
  };
  const champ = (valeur: string): HTMLInputElement => Object.assign(document.createElement("input"), { value: valeur, autocomplete: "off" });
  const nom = champ(opts.nom);
  const dossier = champ("");
  dossier.placeholder = "Vide : à attribuer plus tard";
  const depart = document.createElement("select");
  const groupe = (libelle: string, options: HTMLOptionElement[]) => {
    const g = document.createElement("optgroup");
    g.label = libelle;
    g.append(...options);
    return g;
  };
  depart.append(
    new Option("Aucun champ (à ajouter plus tard)", ""),
    groupe("Modèles", MODELES_DOMAINE.map((m) => new Option(m.titre, MODELE + m.id))),
  );
  if (opts.domaines.length) depart.append(groupe("Champs d'un domaine", opts.domaines.map((d) => new Option(d.nom, DOMAINE + d.id))));

  const erreur = document.createElement("p");
  erreur.className = "conv-erreur";
  erreur.setAttribute("role", "alert");
  erreur.hidden = true;
  const bouton = (classe: string, texte: string) =>
    Object.assign(document.createElement("button"), { type: "button", className: classe, textContent: texte });
  const annuler = bouton("secondaire", "Retour");
  const creer = bouton("primaire", opts.libelle ?? "Créer et classer");
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(annuler, creer);

  // Gardés si une étape échoue : réessayer ne recrée pas le domaine ni le dossier.
  let domaine: Domaine | undefined;
  let cible: string | undefined;
  const valider = async () => {
    if (creer.disabled) return;
    if (!nom.value.trim()) return nom.focus();
    creer.disabled = true;
    erreur.hidden = true;
    try {
      if (!domaine) {
        const prises = new Set(opts.domaines.map((d) => d.couleur.toLowerCase()));
        const couleur = (PALETTE.find((p) => !prises.has(p.couleur)) ?? PALETTE[0]).couleur;
        domaine = await envoyer<Domaine>({ type: "creerDomaine", domaine: { nom: nom.value.trim(), couleur, ...champsDe(depart.value, opts.domaines) } });
        // Le domaine existe : seul le premier dossier peut encore changer.
        nom.disabled = depart.disabled = true;
      }
      if (!cible) {
        cible = dossier.value.trim()
          ? (await envoyer<Dossier>({ type: "creerDossier", domaineId: domaine.id, nom: dossier.value.trim() })).id
          : domaine.dossierGeneralId;
      }
      if (!cible) throw new Error("Le domaine n'a pas de dossier où classer.");
      await opts.classer(cible);
    } catch (e) {
      erreur.textContent = e instanceof Error ? e.message : String(e);
      erreur.hidden = false;
      console.error("Argos : domaine créé pendant un classement", e);
    } finally {
      creer.disabled = false;
    }
  };
  annuler.addEventListener("click", () => opts.annuler());
  creer.addEventListener("click", () => void valider());
  zone.onkeydown = (ev) => {
    if (ev.key === "Enter" && ev.target instanceof HTMLInputElement) {
      ev.preventDefault();
      void valider();
    }
  };
  zone.replaceChildren(saisie("Nom du domaine", nom), saisie("Partir de", depart), saisie("Premier dossier (facultatif)", dossier), erreur, actions);
  nom.focus();
}
