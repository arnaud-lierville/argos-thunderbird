// Assistant (Albert), côté pages : carte « Assistant » d'Options, et fenêtre « Rapport… » de la fiche.
// Rien ne part sans un clic : la fenêtre montre d'abord le texte exact qui sera envoyé (aperçu), puis
// l'envoie sur « Envoyer à Albert ». Voir src/assistant-commun.ts.

import { envoyer, type DomainesEtDossiers } from "./messages";
import { ORIGINE_ALBERT, type EnvoiPrepare, type EtatAssistant, type ReponseAssistant } from "./assistant-commun";
import { messageErreur } from "./retours";
import { icone } from "./icones";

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

const nombre = (n: number) => n.toLocaleString("fr-FR");

/**
 * Requête longue (réponse d'Albert, lecture de nombreux mails) : Thunderbird suspend l'arrière-plan
 * après ~30 s sans événement, même avec une réponse en attente (« Receiving end does not exist »).
 * Un message toutes les 10 s le garde éveillé.
 */
async function sansSuspendre<T>(travail: () => Promise<T>): Promise<T> {
  const garde = setInterval(() => void envoyer({ type: "garderEveille" }).catch(() => {}), 10_000);
  try {
    return await travail();
  } finally {
    clearInterval(garde);
  }
}

/** L'assistant peut-il servir pour ce domaine ? (bouton « Rapport… » de la fiche) */
export async function assistantPour(domaineId: string): Promise<boolean> {
  const e = await envoyer<EtatAssistant>({ type: "etatAssistant" }).catch(() => null);
  return !!e && e.actif && e.permission && !!e.modele && !e.exclus.includes(domaineId);
}

/** Carte « Assistant (Albert) » d'Options. */
export function installerOptionsAssistant(): void {
  const zone = document.getElementById("zone-assistant");
  if (!zone) return;
  const statut = el("span", "statut");
  statut.setAttribute("aria-live", "polite");
  const dire = (t: string, erreur = false) => {
    statut.textContent = t;
    statut.classList.toggle("erreur", erreur);
  };

  const actif = el("input");
  actif.type = "checkbox";
  const ligneActif = el("label", "case");
  ligneActif.append(actif, el("strong", "", "Activer l'assistant"));

  const cle = el("input");
  cle.type = "password";
  cle.autocomplete = "off";
  cle.spellcheck = false;
  cle.placeholder = "Clé d'API d'Albert";
  cle.setAttribute("aria-label", "Clé d'API d'Albert");
  const enregistrerCle = bouton("secondaire petit", "Enregistrer la clé");
  const tester = bouton("secondaire petit", "Tester la connexion");
  tester.title = "Demande à Albert la liste des modèles : seule la clé part";
  const ligneCle = el("div", "ligne-reglage assistant-cle");
  ligneCle.append(cle, enregistrerCle, tester);

  const modele = el("select");
  modele.setAttribute("aria-label", "Modèle");
  const ligneModele = el("label", "ligne-reglage");
  ligneModele.append(el("span", "", "Modèle"), modele);

  const exclus = el("fieldset", "cases assistant-exclus");
  const journal = el("div", "assistant-journal");

  const reglages = el("div", "assistant-reglages");
  reglages.append(ligneCle, ligneModele, el("p", "aide-options", "Domaines exclus : rien de leurs dossiers n'est jamais envoyé."), exclus, journal);

  let etat: EtatAssistant;
  let domaines: DomainesEtDossiers["domaines"] = [];

  const dessiner = () => {
    actif.checked = etat.actif && etat.permission;
    reglages.hidden = !actif.checked;
    cle.value = "";
    cle.placeholder = etat.cle ? `Clé enregistrée (${etat.cle}) : en coller une autre pour la remplacer` : "Clé d'API d'Albert";
    tester.disabled = !etat.cle;
    modele.replaceChildren(
      ...(etat.modeles.length
        ? etat.modeles.map((m) => {
            const o = el("option", "", m.contexte ? `${m.id} (contexte ${nombre(m.contexte)} jetons)` : m.id);
            o.value = m.id;
            return o;
          })
        : [el("option", "", etat.modele || "Tester la connexion pour voir les modèles")]),
    );
    modele.value = etat.modele;
    modele.disabled = !etat.modeles.length;

    exclus.replaceChildren(el("legend", "", "Domaines exclus"));
    for (const d of domaines) {
      const l = el("label", "case");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = etat.exclus.includes(d.id);
      cb.addEventListener("change", async () => {
        const liste = cb.checked ? [...etat.exclus, d.id] : etat.exclus.filter((x) => x !== d.id);
        etat = await envoyer<EtatAssistant>({ type: "reglerAssistant", exclus: liste });
        dire(cb.checked ? `« ${d.nom} » exclu.` : `« ${d.nom} » n'est plus exclu.`);
      });
      l.append(cb, d.nom);
      exclus.append(l);
    }
    if (!domaines.length) exclus.append(el("span", "vide", "Aucun domaine."));

    journal.replaceChildren(el("h4", "", "Ce qui est parti"));
    if (!etat.journal.length) journal.append(el("p", "vide", "Rien n'a encore été envoyé à Albert."));
    else {
      const ul = el("ul", "assistant-envois");
      for (const j of etat.journal.slice(0, 10)) {
        const quand = new Date(j.le).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
        ul.append(el("li", j.ok ? "" : "conv-erreur", `${quand} — ${j.objet} — ${nombre(j.caracteres)} caractères (${j.modele})${j.ok ? "" : ` — échec : ${j.erreur ?? ""}`}`));
      }
      const oublier = bouton("lien", "Effacer ce journal");
      oublier.addEventListener("click", async () => {
        etat = await envoyer<EtatAssistant>({ type: "oublierJournalAssistant" });
        dessiner();
      });
      journal.append(ul, oublier);
    }
  };

  const charger = async () => {
    [etat, domaines] = await Promise.all([
      envoyer<EtatAssistant>({ type: "etatAssistant" }),
      envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }).then((r) => r.domaines),
    ]);
    dessiner();
  };

  actif.addEventListener("change", async () => {
    dire("");
    if (actif.checked) {
      // Demandée au clic : Thunderbird n'accorde une permission qu'à la suite d'un geste.
      let accordee = false;
      try {
        accordee = await messenger.permissions.request({ origins: [ORIGINE_ALBERT] });
      } catch (e) {
        console.error("Argos : permission Albert", e);
      }
      if (!accordee) {
        actif.checked = false;
        return dire("Sans l'autorisation de joindre albert.api.etalab.gouv.fr, l'assistant ne peut pas fonctionner.", true);
      }
      etat = await envoyer<EtatAssistant>({ type: "reglerAssistant", actif: true });
      dire(etat.exclus.length ? "Activé. PPCR est exclu d'office : modifiable ci-dessous." : "Activé.");
    } else {
      etat = await envoyer<EtatAssistant>({ type: "reglerAssistant", actif: false });
      await messenger.permissions.remove({ origins: [ORIGINE_ALBERT] }).catch(() => {});
      etat.permission = false;
      dire("Désactivé : Argos ne peut plus joindre Albert.");
    }
    dessiner();
  });

  enregistrerCle.addEventListener("click", async () => {
    if (!cle.value.trim()) return dire("Collez d'abord la clé.", true);
    etat = await envoyer<EtatAssistant>({ type: "reglerAssistant", cle: cle.value });
    dessiner();
    dire("Clé enregistrée sur cet ordinateur. Testez la connexion pour choisir un modèle.");
  });

  tester.addEventListener("click", async () => {
    tester.disabled = true;
    dire("Connexion à Albert…");
    try {
      etat = await envoyer<EtatAssistant>({ type: "testerAssistant" });
      dessiner();
      dire(`Connexion réussie : ${etat.modeles.length} modèle${etat.modeles.length > 1 ? "s" : ""}.`);
    } catch (e) {
      dire(e instanceof Error ? e.message : String(e), true);
    } finally {
      tester.disabled = !etat.cle;
    }
  });

  modele.addEventListener("change", async () => {
    etat = await envoyer<EtatAssistant>({ type: "reglerAssistant", modele: modele.value });
    dire("Modèle enregistré.");
  });

  zone.replaceChildren(ligneActif, statut, reglages);
  void charger().catch((e) => zone.replaceChildren(messageErreur("L'état de l'assistant n'a pas pu être lu.", e)));
}

/**
 * Fenêtre « Rapport d'activité » d'un dossier : aperçu de ce qui part, envoi, résultat
 * (copier, ajouter aux notes). `ajouterAuxNotes` enregistre et redessine la fiche.
 */
export function ouvrirRapport(dossierId: string, nom: string, ajouterAuxNotes: (texte: string) => Promise<void>): void {
  const dlg = el("dialog", "dialogue boite rapport-assistant");
  const form = el("form");
  form.method = "dialog";
  const titre = el("h2", "", `Rapport d'activité : ${nom}`);
  const aide = el(
    "p",
    "aide",
    "Voici le texte exact qui sera envoyé à Albert (IA de l'État) : les données du dossier, sans aucune adresse e-mail. Rien ne part avant « Envoyer à Albert ».",
  );
  const avecMails = el("input");
  avecMails.type = "checkbox";
  const caseMails = el("label", "case");
  caseMails.append(avecMails, "Inclure le texte des mails (sans les citations) : rapport plus précis, envoi plus long");
  const infos = el("p", "aide");
  const apercu = el("pre", "diagnostic rapport-apercu");
  const resultat = el("div", "md-rendu rapport-resultat");
  resultat.hidden = true;
  const etat = el("p", "statut");
  etat.setAttribute("aria-live", "polite");

  const fermer = bouton("secondaire", "Fermer");
  fermer.type = "submit";
  const envoyerBouton = bouton("primaire", "Envoyer à Albert");
  envoyerBouton.prepend(icone("etincelles", 16));
  const copier = bouton("secondaire", "Copier");
  const ajouter = bouton("secondaire", "Ajouter aux notes");
  copier.hidden = ajouter.hidden = true;
  const actions = el("div", "actions");
  actions.append(fermer, copier, ajouter, envoyerBouton);
  form.append(titre, aide, caseMails, infos, apercu, resultat, etat, actions);
  dlg.append(form);
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();

  let prepare: EnvoiPrepare | null = null;
  let texteRendu = "";

  const preparer = async () => {
    prepare = null;
    envoyerBouton.disabled = true;
    avecMails.disabled = true;
    infos.textContent = avecMails.checked ? "Lecture des mails…" : "Préparation…";
    try {
      prepare = await sansSuspendre(() => envoyer<EnvoiPrepare>({ type: "preparerRapport", dossierId, avecMails: avecMails.checked }));
      apercu.textContent = prepare.texte;
      infos.textContent =
        `${nombre(prepare.caracteres)} caractères` +
        (avecMails.checked ? `, texte de ${prepare.mails} mail${prepare.mails > 1 ? "s" : ""}${prepare.tronque ? " (les plus anciens coupés pour rester dans la limite)" : ""}` : "") +
        ".";
      envoyerBouton.disabled = false;
    } catch (e) {
      infos.replaceChildren(messageErreur(e instanceof Error ? e.message : "Aperçu impossible.", e));
    } finally {
      avecMails.disabled = false;
    }
  };
  avecMails.addEventListener("change", () => void preparer());

  envoyerBouton.addEventListener("click", async () => {
    if (!prepare) return;
    envoyerBouton.disabled = avecMails.disabled = true;
    // Temps écoulé affiché : l'attente peut durer, selon le modèle.
    const debut = Date.now();
    const attente = () => (etat.textContent = `Albert rédige le rapport… ${Math.round((Date.now() - debut) / 1000)} s`);
    attente();
    const chrono = setInterval(attente, 1000);
    try {
      const jeton = prepare.jeton;
      const r = await sansSuspendre(() => envoyer<ReponseAssistant>({ type: "envoyerAssistant", jeton }));
      clearInterval(chrono);
      texteRendu = r.texte;
      const { rendreMarkdown } = await import("./rendu-markdown");
      // HTML sûr : markdown-it sans HTML brut, aucune image chargée.
      resultat.innerHTML = rendreMarkdown(r.texte);
      resultat.hidden = false;
      apercu.hidden = caseMails.hidden = infos.hidden = true;
      aide.textContent = "Rédigé par Albert à partir des seules données envoyées : relisez-le, une IA peut se tromper.";
      etat.textContent = `Modèle : ${r.modele}.`;
      envoyerBouton.hidden = true;
      copier.hidden = ajouter.hidden = false;
    } catch (e) {
      clearInterval(chrono);
      etat.textContent = "";
      etat.append(messageErreur(e instanceof Error ? e.message : "Envoi impossible.", e));
      // Un aperçu ne sert qu'une fois : on le refait pour pouvoir réessayer.
      await preparer();
    }
  });

  copier.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(texteRendu);
      etat.textContent = "Copié.";
    } catch {
      etat.textContent = "Copie impossible.";
    }
  });
  ajouter.addEventListener("click", async () => {
    const jour = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    await ajouterAuxNotes(`### Rapport d'activité du ${jour} (Albert)\n\n${texteRendu}`);
    dlg.close();
  });

  void preparer();
}
