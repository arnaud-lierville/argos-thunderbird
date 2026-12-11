// Applications Grist, côté Options : activation, clé, ouverture, et réglage de chaque application
// (document, table, colonnes ; modèle LaboMath). La vue elle-même est dans src/vue-applis-grist.ts.

import { envoyer, type DomainesEtDossiers } from "./messages";
import { MODELES_GRIST, ORIGINE_GRIST, type AppGrist, type ColonneGrist, type EtatGrist, type TableGrist } from "./grist-commun";
import { messageErreur } from "./retours";
import { confirmer } from "./ui";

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

/** Carte « Applications Grist » d'Options (groupe Données). `ouvrirVue` : la vue « Applications Grist ». */
export function installerOptionsGrist(ouvrirVue?: () => void): void {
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
  ligneActif.append(actif, el("strong", "", "Activer les applications Grist"));

  const cle = el("input");
  cle.type = "password";
  cle.autocomplete = "off";
  cle.spellcheck = false;
  cle.setAttribute("aria-label", "Clé d'API Grist");
  const enregistrerCle = bouton("secondaire petit", "Enregistrer la clé");
  const ligneCle = el("div", "ligne-reglage assistant-cle");
  ligneCle.append(cle, enregistrerCle);

  const ouvrir = el("select");
  ouvrir.setAttribute("aria-label", "Où ouvrir Grist");
  for (const [v, t] of [["thunderbird", "dans un onglet de Thunderbird"], ["navigateur", "dans le navigateur"]]) {
    const o = el("option", "", t);
    o.value = v;
    ouvrir.append(o);
  }
  const ligneOuvrir = el("label", "ligne-reglage");
  ligneOuvrir.title = "Bouton « Ouvrir dans Grist » de la vue et des fiches. Dans Thunderbird, connectez-vous une première fois à Grist dans l'onglet ouvert.";
  ligneOuvrir.append(el("span", "", "Ouvrir Grist"), ouvrir);

  const listeApps = el("ul", "grist-apps");
  const ajouter = bouton("secondaire", "Ajouter une application…");
  const voir = bouton("lien", "Voir les applications");
  voir.hidden = !ouvrirVue;
  voir.addEventListener("click", () => ouvrirVue?.());
  const ligneApps = el("div", "ligne-reglage");
  ligneApps.append(ajouter, voir);

  const reglages = el("div", "assistant-reglages");
  reglages.append(ligneCle, ligneOuvrir, el("h4", "", "Applications"), listeApps, ligneApps);

  let etat: EtatGrist;
  let domaines: DomainesEtDossiers["domaines"] = [];

  const dessiner = () => {
    actif.checked = etat.actif && etat.permission;
    reglages.hidden = !actif.checked;
    cle.value = "";
    cle.placeholder = etat.cle ? `Clé enregistrée (${etat.cle}) : en coller une autre pour la remplacer` : "Clé d'API Grist";
    ouvrir.value = etat.ouvrirDans;
    ajouter.disabled = !etat.cle;
    ajouter.title = etat.cle ? "" : "Enregistrez d'abord votre clé d'API";
    listeApps.replaceChildren(
      ...(etat.apps.length
        ? etat.apps.map((a) => {
            const li = el("li", "grist-app");
            const modifier = bouton("secondaire petit", "Modifier…");
            modifier.disabled = !etat.cle;
            modifier.addEventListener("click", () => ouvrirReglageApp(a, domaines, (e) => ((etat = e), dessiner())));
            const retirer = bouton("lien", "Retirer");
            retirer.addEventListener("click", async () => {
              const ok = await confirmer(`Retirer « ${a.nom} » d'Argos ? Les dossiers reliés à ses lignes sont déliés ; ils ne sont pas supprimés. Rien ne change dans Grist.`, {
                titre: "Retirer une application",
                ok: "Retirer",
              });
              if (!ok) return;
              etat = await envoyer<EtatGrist>({ type: "supprimerAppGrist", id: a.id });
              dessiner();
            });
            li.append(el("strong", "", a.nom), el("span", "aide", ` table ${a.table}`), modifier, retirer);
            return li;
          })
        : [el("li", "aide", "Aucune application pour l'instant.")]),
    );
  };

  const charger = async () => {
    [etat, domaines] = await Promise.all([
      envoyer<EtatGrist>({ type: "etatGrist" }),
      envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }).then((r) => r.domaines),
    ]);
    dessiner();
  };

  const regler = async (r: { actif?: boolean; cle?: string; ouvrirDans?: EtatGrist["ouvrirDans"] }, message: string) => {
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
        return dire("Sans l'autorisation de lire grist.numerique.gouv.fr, les applications Grist ne peuvent pas fonctionner.", true);
      }
      await regler({ actif: true }, "Activé.");
    } else {
      await regler({ actif: false }, "Désactivé : Argos ne peut plus lire Grist.");
      await messenger.permissions.remove({ origins: [ORIGINE_GRIST] }).catch(() => {});
      etat.permission = false;
      dessiner();
    }
    document.dispatchEvent(new CustomEvent("argos-grist-change"));
  });
  enregistrerCle.addEventListener("click", () => {
    if (!cle.value.trim()) return dire("Collez d'abord la clé.", true);
    void regler({ cle: cle.value }, "Clé enregistrée sur cet ordinateur.");
  });
  ouvrir.addEventListener("change", () => {
    void regler({ ouvrirDans: ouvrir.value as EtatGrist["ouvrirDans"] }, "Enregistré.");
    document.dispatchEvent(new CustomEvent("argos-grist-ouverture", { detail: ouvrir.value }));
  });
  ajouter.addEventListener("click", () => ouvrirReglageApp(null, domaines, (e) => ((etat = e), dessiner())));

  zone.replaceChildren(ligneActif, reglages, statut);
  void charger().catch((e) => zone.replaceChildren(messageErreur("L'état des applications Grist n'a pas pu être lu.", e)));
}

/** Liste déroulante de colonnes (« — » : aucune). */
function choixColonne(colonnes: ColonneGrist[], valeur: string | undefined, vide: string | null): HTMLSelectElement {
  const s = el("select");
  if (vide !== null) {
    const o = el("option", "", vide);
    o.value = "";
    s.append(o);
  }
  for (const c of colonnes) {
    const o = el("option", "", c.libelle === c.id ? c.id : `${c.libelle} (${c.id})`);
    o.value = c.id;
    s.append(o);
  }
  s.value = valeur && colonnes.some((c) => c.id === valeur) ? valeur : vide !== null ? "" : (colonnes[0]?.id ?? "");
  return s;
}

function ligne(libelle: string, controle: HTMLElement, aide = ""): HTMLElement {
  const l = el("label", "ligne-reglage grist-ligne");
  l.append(el("span", "", libelle), controle);
  if (aide) l.title = aide;
  return l;
}

/** Fenêtre de réglage d'une application (nouvelle si `app` est nul). */
function ouvrirReglageApp(app: AppGrist | null, domaines: DomainesEtDossiers["domaines"], apres: (e: EtatGrist) => void): void {
  const dlg = el("dialog", "dialogue boite reglage-grist");
  const form = el("form");
  form.method = "dialog";
  form.append(el("h2", "", app ? `Application « ${app.nom} »` : "Ajouter une application Grist"));
  form.append(
    el("p", "aide", "Argos montre les lignes d'une table du document (une tuile par ligne) et ne garde que ce qui est montré. Rien n'est jamais écrit dans Grist."),
  );

  const nom = el("input");
  nom.value = app?.nom ?? "";
  nom.required = true;
  const adresse = el("input");
  adresse.type = "url";
  adresse.spellcheck = false;
  adresse.placeholder = "https://grist.numerique.gouv.fr/o/…/…";
  adresse.value = app?.adresse ?? "";
  const modele = el("select");
  for (const [v, t] of [["", "Aucun (choisir les colonnes)"], ...Object.entries(MODELES_GRIST).map(([k, m]) => [k, m.libelle])]) {
    const o = el("option", "", t);
    o.value = v;
    modele.append(o);
  }
  modele.value = app?.modele ?? "";
  const domaine = el("select");
  domaine.append(Object.assign(el("option", "", "À choisir au moment de relier"), { value: "" }));
  for (const d of domaines) domaine.append(Object.assign(el("option", "", d.nom), { value: d.id }));
  domaine.value = app?.domaineId ?? "";
  const lire = bouton("secondaire", app ? "Relire le document" : "Lire le document");
  const etatLecture = el("span", "aide");
  const ligneLire = el("div", "ligne-reglage");
  ligneLire.append(lire, etatLecture);

  const colonnesZone = el("div", "grist-colonnes");
  form.append(
    ligne("Nom", nom),
    ligne("Document", adresse, "Adresse du document tel qu'il s'affiche dans Grist"),
    ligne("Modèle", modele, "Pré-remplit le choix des colonnes ; tout reste modifiable"),
    ligne("Domaine des dossiers créés", domaine, "Proposé quand vous créez un dossier relié à une ligne"),
    ligneLire,
    colonnesZone,
  );
  const message = el("p", "statut");
  message.setAttribute("aria-live", "polite");
  const annuler = Object.assign(bouton("secondaire", "Annuler"), { type: "submit" as const });
  const enregistrer = bouton("primaire", "Enregistrer");
  enregistrer.disabled = true;
  const actions = el("div", "actions");
  actions.append(annuler, enregistrer);
  form.append(message, actions);
  dlg.append(form);
  const arreter = garderEveille();
  dlg.addEventListener("close", () => {
    arreter();
    dlg.remove();
  });
  document.body.append(dlg);
  dlg.showModal();

  let structure: TableGrist[] = [];
  // Réglage en cours (partant de l'application, ou d'un modèle).
  let brouillon: Omit<AppGrist, "id" | "nom" | "adresse"> = app ?? { table: "", titre: "", appoint: [], personnes: [], liees: [], jamais: [] };
  let lire_colonnes: () => Omit<AppGrist, "id" | "nom" | "adresse"> = () => brouillon;

  const dessinerColonnes = () => {
    const tables = structure;
    const table = el("select");
    for (const t of tables) table.append(Object.assign(el("option", "", t.id), { value: t.id }));
    table.value = tables.some((t) => t.id === brouillon.table) ? brouillon.table : (tables[0]?.id ?? "");
    const zone = el("div");
    const remplir = () => {
      const t = tables.find((x) => x.id === table.value);
      const cols = t?.colonnes ?? [];
      const refs = cols.filter((c) => c.ref);
      const titre = choixColonne(cols, brouillon.titre, null);
      const etab = choixColonne(cols, brouillon.etablissement, "—");
      const titreEtab = el("input");
      titreEtab.type = "checkbox";
      titreEtab.checked = !!brouillon.titreEtablissement;
      const caseTitreEtab = el("label", "case");
      caseTitreEtab.append(titreEtab, " Titre = nom de l'établissement (Commune), d'après l'annuaire d'Argos");
      const etatC = choixColonne(cols, brouillon.etat, "—");
      const lien = choixColonne(cols, brouillon.lien, "—");
      const appoint = [0, 1, 2].map((i) => choixColonne(cols, brouillon.appoint[i], "—"));
      const boiteAppoint = el("div", "grist-appoint");
      boiteAppoint.append(...appoint);
      const cases = (liste: { id: string; libelle: string }[], coches: string[]) => {
        const boite = el("div", "grist-cases");
        const m = new Map<string, HTMLInputElement>();
        for (const x of liste) {
          const cb = el("input");
          cb.type = "checkbox";
          cb.checked = coches.includes(x.id);
          const l = el("label", "case");
          l.append(cb, ` ${x.libelle}`);
          boite.append(l);
          m.set(x.id, cb);
        }
        if (!liste.length) boite.append(el("span", "aide", "aucune"));
        return { boite, coches: () => [...m].filter(([, cb]) => cb.checked).map(([k]) => k) };
      };
      const personnes = cases(
        refs.map((c) => ({ id: c.id, libelle: `${c.libelle} → ${c.ref}` })),
        brouillon.personnes,
      );
      // Tables liées : celles qui ont une référence vers la table principale.
      const candidates = tables.filter((x) => x.id !== table.value && x.colonnes.some((c) => c.type === `Ref:${table.value}`));
      const liees = cases(
        candidates.map((x) => ({ id: x.id, libelle: x.id })),
        brouillon.liees,
      );
      // Colonnes jamais lues : table principale et tables liées.
      const jamaisListe = [t, ...candidates].filter((x): x is TableGrist => !!x).flatMap((x) => x.colonnes.map((c) => ({ id: `${x.id}.${c.id}`, libelle: `${x.id} · ${c.libelle}` })));
      const jamais = cases(jamaisListe, brouillon.jamais);
      const detailsJamais = el("details", "grist-jamais");
      detailsJamais.append(el("summary", "", "Colonnes jamais gardées ni montrées"), jamais.boite);
      if (brouillon.jamais.length) detailsJamais.open = true;

      zone.replaceChildren(
        ligne("Titre de la tuile", titre),
        ligne("Établissement", etab, "Référence vers une table avec une colonne UAI, ou texte contenant l'UAI"),
        caseTitreEtab,
        ligne("État", etatC, "Pastille et filtre de la vue"),
        ligne("Sur la tuile", boiteAppoint, "Jusqu'à trois colonnes d'appoint"),
        ligne("Adresse d'une ligne", lien, "Colonne contenant l'adresse propre à chaque ligne ; sinon le bouton ouvre le document"),
        el("p", "grist-sous-titre", "Personnes (annuaire, suggestions de classement)"),
        personnes.boite,
        el("p", "grist-sous-titre", "Tables liées montrées dans le détail"),
        liees.boite,
        detailsJamais,
      );
      lire_colonnes = () => ({
        ...(brouillon.modele ? { modele: brouillon.modele } : {}),
        ...(brouillon.colonnesLiees ? { colonnesLiees: brouillon.colonnesLiees } : {}),
        table: table.value,
        titre: titre.value,
        appoint: appoint.map((s) => s.value).filter(Boolean),
        ...(etatC.value ? { etat: etatC.value } : {}),
        personnes: personnes.coches(),
        ...(etab.value ? { etablissement: etab.value } : {}),
        ...(titreEtab.checked ? { titreEtablissement: true } : {}),
        ...(lien.value ? { lien: lien.value } : {}),
        liees: liees.coches(),
        jamais: jamais.coches(),
      });
    };
    table.addEventListener("change", () => {
      brouillon = { ...lire_colonnes(), table: table.value };
      remplir();
    });
    remplir();
    colonnesZone.replaceChildren(ligne("Table", table, "Une tuile par ligne de cette table"), zone);
    enregistrer.disabled = !tables.length;
  };

  const appliquerModele = () => {
    const m = MODELES_GRIST[modele.value];
    if (!m) return;
    brouillon = { ...m.app };
    if (!nom.value.trim()) nom.value = m.app.nom;
    if (!domaine.value) domaine.value = domaines.find((d) => /labo ?maths?/i.test(d.nom))?.id ?? "";
  };
  modele.addEventListener("change", () => {
    appliquerModele();
    if (structure.length) dessinerColonnes();
  });

  lire.addEventListener("click", async () => {
    lire.disabled = true;
    etatLecture.textContent = "Lecture du document…";
    message.textContent = "";
    try {
      structure = await envoyer<TableGrist[]>({ type: "structureGrist", adresse: adresse.value });
      etatLecture.textContent = `${structure.length} table${structure.length > 1 ? "s" : ""}`;
      if (!app && modele.value && !brouillon.table) appliquerModele();
      dessinerColonnes();
    } catch (e) {
      etatLecture.textContent = "";
      message.textContent = e instanceof Error ? e.message : String(e);
    } finally {
      lire.disabled = false;
    }
  });

  enregistrer.addEventListener("click", async () => {
    if (!nom.value.trim()) return void (message.textContent = "Donnez un nom à l'application.");
    const r: AppGrist = { id: app?.id ?? "", nom: nom.value.trim(), adresse: adresse.value.trim(), ...lire_colonnes(), ...(domaine.value ? { domaineId: domaine.value } : {}) };
    if (!domaine.value) delete r.domaineId;
    enregistrer.disabled = true;
    try {
      const e = await envoyer<EtatGrist>({ type: "enregistrerAppGrist", app: r });
      dlg.close();
      apres(e);
      document.dispatchEvent(new CustomEvent("argos-grist-change"));
    } catch (e) {
      message.textContent = e instanceof Error ? e.message : String(e);
      enregistrer.disabled = false;
    }
  });
  // Application existante : le document est relu tout de suite pour montrer ses colonnes.
  if (app) lire.click();
}
