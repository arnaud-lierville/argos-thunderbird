// Applications Grist, côté pages : carte « Applications Grist » d'Options et fenêtre d'aperçu de
// l'import (cases à cocher), puis import des lignes cochées. Voir src/grist.ts et src/grist-commun.ts.

import { envoyer, type DomainesEtDossiers } from "./messages";
import { ORIGINE_GRIST, type ApercuGrist, type BilanImportGrist, type EtatGrist, type LigneImport } from "./grist-commun";
import { messageErreur } from "./retours";
import { alerte } from "./ui";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

function bouton(cls: string, txt: string): HTMLButtonElement {
  const b = el("button", cls, txt);
  b.type = "button";
  return b;
}

/** Garde l'arrière-plan éveillé pendant une attente (Thunderbird le suspend après ~30 s sans événement). */
function garderEveille(): () => void {
  const garde = setInterval(() => void envoyer({ type: "garderEveille" }).catch(() => {}), 10_000);
  return () => clearInterval(garde);
}

/** Carte « Applications Grist » d'Options (groupe Données). */
export function installerOptionsGrist(): void {
  const zone = document.getElementById("zone-grist");
  if (!zone) return;
  const statut = el("p", "statut assistant-statut");
  statut.setAttribute("aria-live", "polite");
  const dire = (t: string, erreur = false) => {
    statut.textContent = t;
    statut.classList.toggle("erreur", erreur);
  };

  const actif = el("input");
  actif.type = "checkbox";
  const ligneActif = el("label", "case");
  ligneActif.append(actif, el("strong", "", "Activer l'import depuis Grist"));

  const cle = el("input");
  cle.type = "password";
  cle.autocomplete = "off";
  cle.spellcheck = false;
  cle.setAttribute("aria-label", "Clé d'API Grist");
  const enregistrerCle = bouton("secondaire petit", "Enregistrer la clé");
  const ligneCle = el("div", "ligne-reglage assistant-cle");
  ligneCle.append(cle, enregistrerCle);

  const adresse = el("input");
  adresse.type = "url";
  adresse.spellcheck = false;
  adresse.placeholder = "https://grist.numerique.gouv.fr/o/…/…";
  adresse.setAttribute("aria-label", "Adresse du document LaboMath");
  const ligneAdresse = el("label", "ligne-reglage assistant-cle");
  ligneAdresse.append(el("span", "", "Document LaboMath"), adresse);

  const domaine = el("select");
  domaine.setAttribute("aria-label", "Domaine qui reçoit les laboratoires");
  const ligneDomaine = el("label", "ligne-reglage");
  ligneDomaine.append(el("span", "", "Domaine des laboratoires"), domaine);

  const ouvrir = el("select");
  ouvrir.setAttribute("aria-label", "Où ouvrir Grist");
  for (const [v, t] of [["thunderbird", "dans un onglet de Thunderbird"], ["navigateur", "dans le navigateur"]]) {
    const o = el("option", "", t);
    o.value = v;
    ouvrir.append(o);
  }
  const ligneOuvrir = el("label", "ligne-reglage");
  ligneOuvrir.title = "Champ « Grist » d'un dossier, bouton « Ouvrir l'application Grist… » de la fiche. Dans Thunderbird, connectez-vous une première fois à Grist dans l'onglet ouvert.";
  ligneOuvrir.append(el("span", "", "Ouvrir Grist"), ouvrir);

  const lire = bouton("secondaire", "Lire Grist…");
  lire.title = "Lit le document dans Grist et montre ce que l'import ferait : rien n'est enregistré avant votre accord";
  const dernier = el("span", "aide");
  const ligneLire = el("div", "ligne-reglage");
  ligneLire.append(lire, dernier);

  const reglages = el("div", "assistant-reglages");
  reglages.append(ligneCle, ligneAdresse, ligneDomaine, ligneOuvrir, ligneLire);

  let etat: EtatGrist;
  let domaines: DomainesEtDossiers["domaines"] = [];

  const dessiner = () => {
    actif.checked = etat.actif && etat.permission;
    reglages.hidden = !actif.checked;
    cle.value = "";
    cle.placeholder = etat.cle ? `Clé enregistrée (${etat.cle}) : en coller une autre pour la remplacer` : "Clé d'API Grist";
    if (document.activeElement !== adresse) adresse.value = etat.adresse;
    domaine.replaceChildren(
      el("option", "", "Choisir un domaine…"),
      ...domaines.map((d) => {
        const o = el("option", "", d.nom);
        o.value = d.id;
        return o;
      }),
    );
    (domaine.firstChild as HTMLOptionElement).value = "";
    domaine.value = etat.domaineId;
    ouvrir.value = etat.ouvrirDans;
    lire.disabled = !etat.cle || !etat.adresse || !etat.domaineId;
    dernier.textContent = etat.importeLe
      ? `Dernier import : ${new Date(etat.importeLe).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}`
      : "";
  };

  const charger = async () => {
    [etat, domaines] = await Promise.all([
      envoyer<EtatGrist>({ type: "etatGrist" }),
      envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }).then((r) => r.domaines),
    ]);
    dessiner();
  };

  const regler = async (r: { actif?: boolean; cle?: string; adresse?: string; domaineId?: string; ouvrirDans?: EtatGrist["ouvrirDans"] }, message: string) => {
    try {
      etat = await envoyer<EtatGrist>({ type: "reglerGrist", ...r });
      dessiner();
      dire(message);
    } catch (e) {
      dire(e instanceof Error ? e.message : String(e), true);
    }
  };

  actif.addEventListener("change", async () => {
    dire("");
    if (actif.checked) {
      // Demandée au clic : Thunderbird n'accorde une permission qu'à la suite d'un geste.
      let accordee = false;
      try {
        accordee = await messenger.permissions.request({ origins: [ORIGINE_GRIST] });
      } catch (e) {
        console.error("Argos : permission Grist", e);
      }
      if (!accordee) {
        actif.checked = false;
        return dire("Sans l'autorisation de lire grist.numerique.gouv.fr, l'import ne peut pas fonctionner.", true);
      }
      await regler({ actif: true }, "Activé.");
    } else {
      await regler({ actif: false }, "Désactivé : Argos ne peut plus lire Grist.");
      await messenger.permissions.remove({ origins: [ORIGINE_GRIST] }).catch(() => {});
      etat.permission = false;
      dessiner();
    }
  });
  enregistrerCle.addEventListener("click", () => {
    if (!cle.value.trim()) return dire("Collez d'abord la clé.", true);
    void regler({ cle: cle.value }, "Clé enregistrée sur cet ordinateur.");
  });
  adresse.addEventListener("change", () => void regler({ adresse: adresse.value }, "Adresse enregistrée."));
  domaine.addEventListener("change", () => void regler({ domaineId: domaine.value }, "Domaine enregistré."));
  ouvrir.addEventListener("change", () => {
    void regler({ ouvrirDans: ouvrir.value as EtatGrist["ouvrirDans"] }, "Enregistré.");
    document.dispatchEvent(new CustomEvent("argos-grist-ouverture", { detail: ouvrir.value }));
  });

  lire.addEventListener("click", async () => {
    lire.disabled = true;
    dire("Lecture de Grist…");
    const arreter = garderEveille();
    try {
      const apercu = await envoyer<ApercuGrist>({ type: "lireGrist" });
      dire("");
      ouvrirApercu(apercu);
    } catch (e) {
      dire(e instanceof Error ? e.message : String(e), true);
    } finally {
      arreter();
      lire.disabled = false;
    }
  });

  zone.replaceChildren(ligneActif, reglages, statut);
  void charger().catch((e) => zone.replaceChildren(messageErreur("L'état de l'import Grist n'a pas pu être lu.", e)));
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Fenêtre d'aperçu : ce qui sera créé ou mis à jour, à cocher ; « Importer » applique. */
function ouvrirApercu(a: ApercuGrist): void {
  const dlg = el("dialog", "dialogue boite apercu-grist");
  const form = el("form");
  form.method = "dialog";
  form.append(el("h2", "", `Import depuis Grist : ${a.domaine.nom}`));
  form.append(
    el("p", "aide", "Rien n'est encore enregistré. Cochez ce qu'Argos doit importer ; vos notes, tâches, conversations et rapports ne sont jamais modifiés. Une copie automatique est faite juste avant."),
  );
  if (a.champsAjoutes.length) form.append(el("p", "aide", `Champs ajoutés au domaine « ${a.domaine.nom} » : ${a.champsAjoutes.join(", ")}.`));
  for (const x of a.avertissements) form.append(el("p", "aide conv-erreur", x));

  const cases = new Map<string, HTMLInputElement>();
  const casesEtat = new Map<string, HTMLInputElement>();

  const bloc = (titre: string, lignes: LigneImport[], avecEtat: boolean) => {
    const section = el("section", "apercu-bloc");
    const actives = lignes.filter((l) => l.action !== "inchange" || l.etat);
    const inchangees = lignes.filter((l) => l.action === "inchange" && !l.etat);
    const n = (act: LigneImport["action"]) => lignes.filter((l) => l.action === act).length;
    section.append(el("h3", "", `${titre} : ${n("creer")} à créer, ${n("maj")} à mettre à jour, ${n("inchange")} inchangé${n("inchange") > 1 ? "s" : ""}`));
    const ul = el("ul", "apercu-lignes");
    for (const l of actives) {
      const li = el("li", `apercu-ligne ${l.action}`);
      if (l.action !== "inchange") {
        const lab = el("label", "case");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = true;
        cases.set(l.cle, cb);
        lab.append(cb, el("span", "apercu-action", l.action === "creer" ? "Nouveau" : "Modifié"), el("strong", "", l.libelle));
        li.append(lab);
      } else li.append(el("strong", "", l.libelle));
      if (l.detail) li.append(el("span", "aide", ` ${l.detail}`));
      if (l.action === "maj" && l.changements.length) {
        const ch = el("ul", "apercu-changements");
        for (const c of l.changements) ch.append(el("li", "", c.avant ? `${c.champ} : ${c.avant} → ${c.apres}` : `${c.champ} : ${c.apres}`));
        li.append(ch);
      }
      if (avecEtat && l.etat) {
        const lab = el("label", "case apercu-etat");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = false;
        casesEtat.set(l.cle, cb);
        lab.append(cb, `État du dossier : ${l.etat.avant} → ${l.etat.apres} (comme dans Grist)`);
        li.append(lab);
      }
      ul.append(li);
    }
    section.append(ul);
    if (inchangees.length) {
      const d = el("details", "apercu-inchanges");
      d.append(el("summary", "", `${pluriel(inchangees.length, "ligne")} sans changement`));
      const l2 = el("ul", "apercu-lignes");
      for (const l of inchangees) l2.append(el("li", "", l.libelle + (l.detail ? ` — ${l.detail}` : "")));
      d.append(l2);
      section.append(d);
    }
    return section;
  };
  const corps = el("div", "apercu-corps");
  corps.append(bloc("Laboratoires", a.labos, true), bloc("Personnes (annuaire)", a.personnes, false));
  form.append(corps);

  const etatTexte = el("p", "statut");
  etatTexte.setAttribute("aria-live", "polite");
  const annuler = bouton("secondaire", "Annuler");
  annuler.type = "submit";
  const importer = bouton("primaire", "Importer");
  const rien = !cases.size && !casesEtat.size;
  importer.disabled = rien;
  if (rien) etatTexte.textContent = "Tout est déjà à jour.";
  const actions = el("div", "actions");
  actions.append(annuler, importer);
  form.append(etatTexte, actions);
  dlg.append(form);
  // Fenêtre ouverte : l'arrière-plan reste éveillé (il relit Grist à l'import).
  const arreter = garderEveille();
  dlg.addEventListener("close", () => {
    arreter();
    dlg.remove();
  });
  document.body.append(dlg);
  dlg.showModal();

  importer.addEventListener("click", async () => {
    const coches = (prefixe: string, m: Map<string, HTMLInputElement>) => [...m].filter(([k, cb]) => cb.checked && k.startsWith(prefixe)).map(([k]) => k);
    importer.disabled = annuler.disabled = true;
    etatTexte.textContent = "Import en cours…";
    try {
      const b = await envoyer<BilanImportGrist>({
        type: "importerGrist",
        choix: { labos: coches("labo:", cases), personnes: coches("personne:", cases), etats: coches("labo:", casesEtat) },
      });
      dlg.close();
      await alerte(
        [
          `Laboratoires : ${b.crees} créé${b.crees > 1 ? "s" : ""}, ${b.misAJour} mis à jour.`,
          `Annuaire : ${b.personnesAjoutees} personne${b.personnesAjoutees > 1 ? "s" : ""} ajoutée${b.personnesAjoutees > 1 ? "s" : ""}, ${b.personnesCompletees} complétée${b.personnesCompletees > 1 ? "s" : ""}.`,
          b.champsAjoutes.length ? `Champs ajoutés : ${b.champsAjoutes.join(", ")}.` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        "Import terminé",
      );
      location.reload();
    } catch (e) {
      etatTexte.textContent = "";
      etatTexte.append(messageErreur(e instanceof Error ? e.message : "Import impossible.", e));
      importer.disabled = annuler.disabled = false;
    }
  });
}
