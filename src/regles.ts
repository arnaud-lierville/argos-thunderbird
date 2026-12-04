// Règles de classement côté pages : la fenêtre d'édition (Options, « Toujours classer ainsi… »
// dans À classer) et le résumé d'une règle. Le moteur est dans background.ts (appliquerRegles).

import { envoyer, type CompteArgos, type DomainesEtDossiers, type RegleAffichee } from "./messages";
import { ETATS_RATTACHEMENT, type ConditionsRegle, type EtatRattachement, type Regle } from "./types";

export type SaisieRegle = Omit<Regle, "id" | "creeLe"> & { id?: string };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

/** Nom affiché d'un dossier visé (le dossier Général = « domaine (à attribuer plus tard) »). */
export function nomCible(dossierId: string, d: DomainesEtDossiers): string {
  const dossier = d.dossiers.find((x) => x.id === dossierId);
  const dom = d.domaines.find((x) => x.id === dossier?.domaineId);
  if (!dossier || !dom) return "dossier supprimé";
  return dom.dossierGeneralId === dossier.id ? `${dom.nom} (à attribuer plus tard)` : `${dom.nom} › ${dossier.nom}`;
}

/** « De @univ-orleans.fr, objet contient « RMC » → Labomaths › Vierzon (À traiter, automatique) » */
export function resumeRegle(r: Regle, d: DomainesEtDossiers, comptes: CompteArgos[]): string {
  const c = r.conditions;
  const parties = [
    c.expediteur && `de ${c.expediteur}`,
    c.destinataire && `à ${c.destinataire}`,
    c.objet && `objet contient « ${c.objet} »`,
    c.compte && `reçu sur ${comptes.find((x) => x.id === c.compte)?.nom ?? c.compte}`,
    c.liste && `liste « ${c.liste} »`,
  ].filter(Boolean);
  const etat = ETATS_RATTACHEMENT.find((e) => e.id === r.etat)?.label ?? r.etat;
  return `${parties.join(", ")} → ${nomCible(r.dossierId, d)} (${etat}, ${r.action === "classer" ? "automatique" : "proposé"})`;
}

/** Fenêtre de création ou de modification d'une règle. `apres` reçoit la liste à jour. */
export function ouvrirEditeurRegle(opts: {
  regle: Partial<SaisieRegle>;
  donnees: DomainesEtDossiers;
  comptes: CompteArgos[];
  apres(liste: RegleAffichee[]): void;
}): void {
  const r = opts.regle;
  const dlg = el("dialog", "dialogue large editeur-regle");
  const form = el("form");
  const champ = (libelle: string, controle: HTMLElement, aide?: string) => {
    const l = el("label", "saisie");
    l.append(el("span", "", libelle), controle);
    if (aide) l.append(el("small", "aide", aide));
    return l;
  };
  const texte = (v = "", placeholder = "") => Object.assign(el("input"), { value: v, placeholder, autocomplete: "off" });
  const nom = texte(r.nom ?? "", "Ex. : Labomaths Vierzon");
  const c: ConditionsRegle = r.conditions ?? {};
  const expediteur = texte(c.expediteur, "m.dupont@ac-orleans-tours.fr ou @univ-orleans.fr");
  const destinataire = texte(c.destinataire, "liste@ac-orleans-tours.fr ou @domaine.fr");
  const objet = texte(c.objet, "Ex. : [Labomaths]");
  const liste = texte(c.liste, "Ex. : cpd-maths");
  const compte = el("select");
  compte.append(new Option("Tous", ""), ...opts.comptes.map((x) => new Option(`${x.nom} (${x.nomThunderbird})`, x.id)));
  compte.value = c.compte ?? "";

  const dossier = el("select");
  for (const dom of opts.donnees.domaines) {
    const g = el("optgroup");
    g.label = dom.nom;
    for (const d of opts.donnees.dossiers.filter((x) => x.domaineId === dom.id && x.etat !== "archive")) {
      if (d.id === dom.dossierGeneralId) continue;
      g.append(new Option(d.nom, d.id));
    }
    if (dom.dossierGeneralId) g.append(new Option(`${dom.nom} (à attribuer plus tard)`, dom.dossierGeneralId));
    dossier.append(g);
  }
  if (r.dossierId) dossier.value = r.dossierId;
  const etat = el("select");
  etat.append(...ETATS_RATTACHEMENT.map((e) => new Option(e.label, e.id)));
  etat.value = r.etat ?? "a_traiter";
  const actions = el("fieldset", "saisie");
  actions.append(el("legend", "", "Quand un mail correspond"));
  const radio = (valeur: "proposer" | "classer", libelle: string, aide: string) => {
    const l = el("label", "case regle-action");
    const b = el("input");
    b.type = "radio";
    b.name = "action";
    b.value = valeur;
    b.checked = (r.action ?? "proposer") === valeur;
    const t = el("span");
    t.append(el("strong", "", libelle), document.createTextNode(` — ${aide}`));
    l.append(b, t);
    return l;
  };
  actions.append(
    radio("proposer", "Proposer", "le dossier passe en tête des suggestions d'« À classer » ; vous cliquez"),
    radio("classer", "Classer automatiquement", "la conversation est rattachée dès l'arrivée du mail ; Aujourd'hui le signale"),
  );
  const active = el("input");
  active.type = "checkbox";
  active.checked = r.active !== false;
  const lActive = el("label", "case");
  lActive.append(active, document.createTextNode(" Règle active"));

  const erreur = el("p", "conv-erreur");
  erreur.hidden = true;
  const annuler = Object.assign(el("button", "secondaire", "Annuler"), { type: "button" });
  const valider = Object.assign(el("button", "primaire", r.id ? "Enregistrer" : "Créer la règle"), { type: "submit" });
  const boutons = el("div", "actions");
  boutons.append(annuler, valider);
  const conditions = el("fieldset", "saisie conditions-regle");
  conditions.append(
    el("legend", "", "Conditions (toutes celles renseignées)"),
    champ("Expéditeur", expediteur, "Une adresse, ou « @domaine.fr » pour tout un domaine."),
    champ("Destinataire (À ou Cc)", destinataire),
    champ("L'objet contient", objet),
    champ("Compte de réception", compte),
    champ("Liste de diffusion (List-Id contient)", liste),
  );
  const cible = el("div", "regle-cible");
  cible.append(champ("Classer dans", dossier), champ("État", etat));
  form.append(el("h2", "", r.id ? "Modifier la règle" : "Nouvelle règle"), champ("Nom (facultatif)", nom), conditions, cible, actions, lActive, erreur, boutons);
  dlg.append(form);
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  annuler.addEventListener("click", () => dlg.close());
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const saisie: SaisieRegle = {
      ...(r.id ? { id: r.id } : {}),
      nom: nom.value,
      active: active.checked,
      conditions: { expediteur: expediteur.value, destinataire: destinataire.value, objet: objet.value, compte: compte.value, liste: liste.value },
      dossierId: dossier.value,
      etat: etat.value as EtatRattachement,
      action: (form.querySelector<HTMLInputElement>('input[name="action"]:checked')?.value ?? "proposer") as Regle["action"],
    };
    try {
      const res = await envoyer<RegleAffichee[]>({ type: "enregistrerRegle", regle: saisie });
      dlg.close();
      opts.apres(res);
    } catch (e) {
      erreur.textContent = e instanceof Error ? e.message : String(e);
      erreur.hidden = false;
    }
  });
  dlg.showModal();
  (c.expediteur ? nom : expediteur).focus();
}
