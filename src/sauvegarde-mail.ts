// Sauvegardes chiffrées (décidé le 19/12/2026).
// - Par mail : passer ses données d'un ordinateur à l'autre par sa propre boîte mail. Argos prépare le
//   mail (compte par défaut de Thunderbird, export chiffré en pièce jointe, en-tête X-Argos-Sync) ; c'est
//   l'utilisateur qui envoie (compose.beginNew, sans permission « compose »). L'autre ordinateur repère
//   le mail à son arrivée et propose de restaurer : remplacement complet, comme un import (sauvegarde
//   « argos-avant-import » et copie automatique d'abord).
// - Réglages de cet ordinateur (agendas, Albert, résidence personnelle, IGN, messageries) : fichier
//   chiffré téléchargé, réimporté par « Importer une sauvegarde… » ; les autorisations facultatives sont
//   ensuite redemandées au clic.
// Phrase de passe : tapée, ou retenue sur cet ordinateur si l'utilisateur coche la case (non cochée par
// défaut) ; Options → Sauvegarde l'affiche, la change ou l'oublie.

import {
  envoyer,
  type BilanReglagesOrdinateur,
  type EtatSauvegardesMail,
  type InfoSauvegardeMail,
  type PreparationSauvegardeMail,
  type ReglagesOrdinateur,
} from "./messages";
import {
  LONGUEUR_MIN_PHRASE,
  PhraseIncorrecte,
  chiffrerSauvegarde,
  dechiffrerSauvegarde,
  empreinte,
  lireEnveloppe,
  type EnveloppeChiffree,
} from "./chiffrement";
import { importerContenu, nomHorodate, telecharger } from "./sauvegarde";
import { alerte, confirmer } from "./ui";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

const dateHeure = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---------------------------------------------------------------------------
// Phrase de passe
// ---------------------------------------------------------------------------

const phraseRetenue = () => envoyer<string | null>({ type: "phraseSauvegarde" });

/**
 * Fenêtre de la phrase de passe. `essayer` reçoit la phrase et renvoie un message d'erreur (la fenêtre
 * reste ouverte) ou null (elle se ferme ; la phrase est retenue si la case est cochée). Résout à true si
 * `essayer` a abouti, false si annulé.
 */
function fenetrePhrase(opts: {
  titre: string;
  texte: string[];
  /** Nouvelle phrase : saisie deux fois, longueur minimale. */
  nouvelle: boolean;
  ok: string;
  essayer: (phrase: string) => Promise<string | null>;
}): Promise<boolean> {
  return new Promise((resolve) => {
    let reussi = false;
    const dlg = el("dialog", "dialogue boite phrase-sauvegarde");
    const form = el("form");
    form.method = "dialog";
    const h = el("h2", "", opts.titre);
    h.id = "phrase-titre";
    dlg.setAttribute("aria-labelledby", h.id);
    form.append(h);
    for (const t of opts.texte) form.append(el("p", "aide", t));

    const champ = (libelle: string, autocomplete: AutoFill) => {
      const label = el("label", "saisie");
      const input = el("input");
      input.type = "password";
      input.autocomplete = autocomplete;
      input.spellcheck = false;
      input.required = true;
      label.append(el("span", "", libelle), input);
      form.append(label);
      return input;
    };
    const phrase = champ("Phrase de passe", opts.nouvelle ? "new-password" : "current-password");
    const encore = opts.nouvelle ? champ("La même, une seconde fois", "new-password") : null;

    const retenir = el("input");
    retenir.type = "checkbox";
    const ligneRetenir = el("label", "case");
    ligneRetenir.append(retenir, document.createTextNode(" Retenir la phrase de passe sur cet ordinateur"));
    const avertissement = el("p", "aide", "Notez-la aussi ailleurs : sur un nouvel ordinateur, elle sera demandée. Elle reste sur cet ordinateur, hors des sauvegardes (Options → Sauvegarde : afficher, oublier).");
    avertissement.hidden = true;
    retenir.addEventListener("change", () => (avertissement.hidden = !retenir.checked));
    form.append(ligneRetenir, avertissement);

    const erreur = el("p", "statut erreur");
    erreur.setAttribute("aria-live", "polite");
    form.append(erreur);

    const actions = el("div", "actions");
    const annuler = el("button", "secondaire", "Annuler");
    annuler.type = "button";
    annuler.addEventListener("click", () => dlg.close());
    const ok = el("button", "primaire", opts.ok);
    ok.type = "submit";
    actions.append(annuler, ok);
    form.append(actions);

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      erreur.textContent = "";
      if (opts.nouvelle && phrase.value.length < LONGUEUR_MIN_PHRASE) {
        erreur.textContent = `Au moins ${LONGUEUR_MIN_PHRASE} caractères (une phrase de quelques mots est plus sûre et plus facile à retenir).`;
        phrase.focus();
        return;
      }
      if (encore && encore.value !== phrase.value) {
        erreur.textContent = "Les deux phrases ne sont pas identiques.";
        encore.focus();
        return;
      }
      ok.disabled = annuler.disabled = true;
      erreur.textContent = "Un instant…";
      try {
        const echec = await opts.essayer(phrase.value);
        if (echec === null) {
          if (retenir.checked) await envoyer({ type: "retenirPhrase", phrase: phrase.value });
          reussi = true;
          dlg.close();
          return;
        }
        erreur.textContent = echec;
        phrase.select();
      } catch (e) {
        console.error("Argos : sauvegarde chiffrée", e);
        erreur.textContent = message(e);
      } finally {
        ok.disabled = annuler.disabled = false;
      }
    });
    dlg.append(form);
    dlg.addEventListener("close", () => {
      dlg.remove();
      resolve(reussi);
    });
    document.body.append(dlg);
    dlg.showModal();
    phrase.focus();
  });
}

/** Chiffre avec la phrase retenue (sans rien demander), sinon la demande (deux fois). */
async function avecPhrasePourChiffrer(titre: string, texte: string[], ok: string, action: (phrase: string) => Promise<string | null>): Promise<boolean> {
  const retenue = await phraseRetenue();
  if (retenue) {
    const echec = await action(retenue);
    if (echec) await alerte(echec, titre);
    return echec === null;
  }
  return fenetrePhrase({ titre, texte, nouvelle: true, ok, essayer: action });
}

/** Déchiffre avec la phrase retenue si elle convient, sinon la demande. Renvoie le contenu, ou undefined si annulé. */
async function ouvrirEnveloppe(enveloppe: EnveloppeChiffree, titre: string, texte: string[]): Promise<unknown> {
  const retenue = await phraseRetenue();
  if (retenue) {
    try {
      return await dechiffrerSauvegarde(enveloppe, retenue);
    } catch (e) {
      if (!(e instanceof PhraseIncorrecte)) throw e;
    }
  }
  let contenu: unknown;
  const ouverte = await fenetrePhrase({
    titre,
    texte: [...texte, retenue ? "La phrase retenue sur cet ordinateur ne convient pas : tapez celle choisie pour cette sauvegarde." : "Tapez la phrase de passe choisie pour cette sauvegarde."],
    nouvelle: false,
    ok: "Déchiffrer",
    essayer: async (phrase) => {
      try {
        contenu = await dechiffrerSauvegarde(enveloppe, phrase);
        return null;
      } catch (e) {
        if (e instanceof PhraseIncorrecte) return "Phrase de passe incorrecte.";
        throw e;
      }
    },
  });
  return ouverte ? contenu : undefined;
}

// ---------------------------------------------------------------------------
// Sauvegarde par mail
// ---------------------------------------------------------------------------

/** « M'envoyer la sauvegarde par mail… » : fenêtre de rédaction pré-remplie (un clic si la phrase est retenue). */
export async function envoyerSauvegardeParMail(): Promise<void> {
  await avecPhrasePourChiffrer(
    "M'envoyer la sauvegarde par mail",
    [
      "Toutes vos données Argos sont chiffrées puis jointes à un mail adressé à votre compte par défaut de Thunderbird. Vous vérifiez et envoyez vous-même.",
      "Choisissez une phrase de passe : elle sera demandée pour restaurer la sauvegarde sur un autre ordinateur. Perdue, la sauvegarde est illisible.",
    ],
    "Préparer le mail",
    async (phrase) => {
      const p = await envoyer<PreparationSauvegardeMail>({ type: "preparerSauvegardeMail" });
      if (!p.destinataire) return "Thunderbird n'a pas de compte par défaut avec une adresse : réglez-le dans les paramètres des comptes.";
      const texte = await chiffrerSauvegarde(p.sauvegarde, phrase, p.machine);
      const entete = [
        "v=1",
        `machine=${p.machine.id}`,
        `nom=${encodeURIComponent(p.machine.nom)}`,
        `le=${p.sauvegarde.exporteLe}`,
        `schema=${p.sauvegarde.version}`,
        `empreinte=${await empreinte(texte)}`,
      ].join("; ");
      const quand = dateHeure(p.sauvegarde.exporteLe);
      const corps = [
        `Sauvegarde chiffrée des données Argos, faite sur ${p.machine.nom} le ${quand}.`,
        "",
        "Sur un autre ordinateur, Argos repère ce mail à son arrivée et propose de restaurer la sauvegarde (vue Aujourd'hui, ou Options → Sauvegarde). La restauration remplace toutes les données Argos de cet ordinateur ; la phrase de passe choisie à l'envoi est demandée.",
        "",
        "Gardez ce mail tant que vous en avez besoin ; les anciennes sauvegardes peuvent être supprimées.",
      ].join("\n");
      await messenger.compose.beginNew({
        identityId: p.destinataire.identityId,
        to: [p.destinataire.email],
        subject: `[Argos] Sauvegarde du ${quand} – ${p.machine.nom}`,
        plainTextBody: corps,
        isPlainText: true,
        attachments: [{ file: new File([texte], `${nomHorodate("argos-sauvegarde")}.argos`, { type: "application/octet-stream" }) }],
        customHeaders: [{ name: "X-Argos-Sync", value: entete }],
      });
      return null;
    },
  );
}

/** Restaure une sauvegarde reçue : phrase de passe, puis confirmation de l'import. Renvoie true si fait. */
export async function restaurerSauvegardeMail(info: InfoSauvegardeMail): Promise<boolean> {
  try {
    const texte = await envoyer<string>({ type: "lireSauvegardeMail", headerMessageId: info.headerMessageId });
    const enveloppe = lireEnveloppe(texte);
    if (!enveloppe || enveloppe.contenu !== "sauvegarde") {
      await alerte("La pièce jointe n'est pas une sauvegarde chiffrée d'Argos, ou elle vient d'une version plus récente : mettez Argos à jour.", "Restauration impossible");
      return false;
    }
    const contenu = await ouvrirEnveloppe(enveloppe, "Restaurer la sauvegarde reçue", [`Sauvegarde faite sur ${info.machine.nom} le ${dateHeure(info.exporteLe)}.`]);
    if (contenu === undefined) return false;
    if (!(await importerContenu(contenu, `reçue de ${info.machine.nom}`))) return false;
    await envoyer({ type: "marquerSauvegardeMail", headerMessageId: info.headerMessageId, statut: "restauree" });
    return true;
  } catch (e) {
    console.error("Argos : restauration d'une sauvegarde reçue", e);
    await alerte(message(e), "Restauration impossible");
    return false;
  }
}

/** Encadré d'Aujourd'hui : une sauvegarde est arrivée d'un autre ordinateur. */
export function encartSauvegardeRecue(info: InfoSauvegardeMail, apresRestauration: () => void): HTMLElement {
  const zone = el("div", "rappel-sauvegarde sauvegarde-recue");
  const texte = el("div", "");
  texte.append(
    el("strong", "", `Sauvegarde reçue de ${info.machine.nom}, faite le ${dateHeure(info.exporteLe)}.`),
    el("p", "aide", "La restaurer remplace toutes les données Argos de cet ordinateur (une sauvegarde et une copie automatique sont faites d'abord). Les mails ne sont pas touchés."),
  );
  const restaurer = el("button", "primaire petit", "Restaurer…");
  restaurer.type = "button";
  restaurer.addEventListener("click", () => {
    void restaurerSauvegardeMail(info).then((ok) => ok && apresRestauration());
  });
  const ignorer = el("button", "secondaire petit", "Ignorer");
  ignorer.type = "button";
  ignorer.title = "Ne plus la proposer (elle reste dans Options → Sauvegarde)";
  ignorer.addEventListener("click", () => {
    void envoyer({ type: "marquerSauvegardeMail", headerMessageId: info.headerMessageId, statut: "ignoree" })
      .then(() => zone.remove(), console.error);
  });
  zone.append(texte, restaurer, ignorer);
  return zone;
}

// ---------------------------------------------------------------------------
// Réglages de cet ordinateur
// ---------------------------------------------------------------------------

/** Télécharge les réglages de cet ordinateur, chiffrés. */
export async function exporterReglagesOrdinateur(): Promise<void> {
  await avecPhrasePourChiffrer(
    "Exporter les réglages de cet ordinateur",
    [
      "Agendas (avec leurs adresses secrètes), clé et réglages d'Albert, lieu de résidence personnelle, itinéraires IGN, messageries web : ce que la sauvegarde ordinaire ne contient pas.",
      "Le fichier est chiffré par une phrase de passe, demandée pour le réimporter.",
    ],
    "Exporter",
    async (phrase) => {
      const r = await envoyer<ReglagesOrdinateur>({ type: "reglagesOrdinateur" });
      const texte = await chiffrerSauvegarde(r, phrase, r.machine, "reglages-ordinateur");
      const nom = r.machine.nom.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      telecharger(`${nomHorodate(`argos-reglages-ordinateur-${nom}`)}.json`, texte, "application/json");
      return null;
    },
  );
}

const AUTORISATIONS: Record<BilanReglagesOrdinateur["aAutoriser"][number], { libelle: string; permission: { origins?: string[]; permissions?: string[] } }> = {
  agendas: { libelle: "Lecture des agendas Google", permission: { origins: ["https://calendar.google.com/*"] } },
  albert: { libelle: "Assistant Albert", permission: { origins: ["https://albert.api.etalab.gouv.fr/*"] } },
  ign: { libelle: "Itinéraires IGN", permission: { origins: ["https://data.geopf.fr/*"] } },
  telechargements: { libelle: "Téléchargements (sauvegarde avant mise à jour)", permission: { permissions: ["downloads"] } },
};

/** Après l'import des réglages : un bouton par autorisation à redonner (Thunderbird ne l'accorde qu'au clic). */
function fenetreAutorisations(liste: BilanReglagesOrdinateur["aAutoriser"]): Promise<void> {
  return new Promise((resolve) => {
    const dlg = el("dialog", "dialogue boite");
    const form = el("form");
    form.method = "dialog";
    form.append(
      el("h2", "", "Autorisations à redonner"),
      el("p", "aide", "Ces réglages servent avec des autorisations que Thunderbird ne transfère pas d'un fichier. Cliquez pour les accorder (ou plus tard, dans Options)."),
    );
    const boutons = el("div", "autorisations-a-donner");
    for (const cle of liste) {
      const a = AUTORISATIONS[cle];
      const b = el("button", "secondaire", `Autoriser : ${a.libelle}`);
      b.type = "button";
      b.addEventListener("click", async () => {
        // Directement dans le geste : Thunderbird n'accorde une permission qu'à la suite d'un clic.
        const accordee = await messenger.permissions.request(a.permission).catch(() => false);
        if (accordee) {
          b.disabled = true;
          b.textContent = `Autorisé : ${a.libelle}`;
        }
      });
      boutons.append(b);
    }
    const actions = el("div", "actions");
    const fermer = el("button", "primaire", "Terminé");
    fermer.type = "submit";
    actions.append(fermer);
    form.append(boutons, actions);
    dlg.append(form);
    dlg.addEventListener("close", () => {
      dlg.remove();
      resolve();
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

/**
 * Fichier chiffré choisi dans « Importer une sauvegarde… » : sauvegarde complète (pièce jointe d'un mail
 * enregistrée) ou réglages de cet ordinateur. Renvoie true si quelque chose a été importé.
 */
export async function importerEnveloppe(enveloppe: EnveloppeChiffree): Promise<boolean> {
  const quand = `faite sur ${enveloppe.machine.nom} le ${dateHeure(enveloppe.exporteLe)}`;
  if (enveloppe.contenu === "sauvegarde") {
    const contenu = await ouvrirEnveloppe(enveloppe, "Importer une sauvegarde chiffrée", [`Sauvegarde ${quand}.`]);
    return contenu !== undefined && importerContenu(contenu, quand);
  }
  const contenu = await ouvrirEnveloppe(enveloppe, "Importer les réglages d'un ordinateur", [`Réglages ${quand}.`]);
  if (contenu === undefined) return false;
  const ok = await confirmer(
    [
      `Remplacer les réglages de cet ordinateur par ceux ${quand} ?`,
      "Agendas, assistant Albert, lieu de résidence personnelle, itinéraires IGN, sauvegarde avant mise à jour, messageries web. Vos dossiers ne sont pas touchés ; une copie automatique est faite d'abord.",
    ].join("\n\n"),
    { titre: "Importer les réglages", ok: "Remplacer les réglages" },
  );
  if (!ok) return false;
  const bilan = await envoyer<BilanReglagesOrdinateur>({ type: "importerReglagesOrdinateur", reglages: contenu });
  if (bilan.aAutoriser.length) await fenetreAutorisations(bilan.aAutoriser);
  return true;
}

// ---------------------------------------------------------------------------
// Options → Sauvegarde
// ---------------------------------------------------------------------------

/** Ligne « Phrase de passe » : retenue ou non ; afficher, changer, oublier. */
function lignePhrase(): HTMLElement {
  const ligne = el("div", "ligne-phrase");
  const dessiner = async () => {
    const retenue = await phraseRetenue();
    const bouton = (libelle: string, action: () => void | Promise<void>, titre = "") => {
      const b = el("button", "secondaire petit", libelle);
      b.type = "button";
      if (titre) b.title = titre;
      b.addEventListener("click", () => void Promise.resolve(action()).catch(console.error));
      return b;
    };
    const changer = () =>
      fenetrePhrase({
        titre: retenue ? "Changer la phrase de passe" : "Retenir une phrase de passe",
        texte: ["Elle chiffrera les prochaines sauvegardes envoyées par mail et les réglages exportés. Les sauvegardes déjà faites gardent leur phrase."],
        nouvelle: true,
        ok: "Retenir",
        essayer: async (phrase) => {
          await envoyer({ type: "retenirPhrase", phrase });
          return null;
        },
      }).then(dessiner);
    if (!retenue) {
      ligne.replaceChildren(el("span", "", "Phrase de passe : demandée à chaque fois."), bouton("Retenir une phrase…", changer));
      return;
    }
    const valeur = el("code", "phrase-visible");
    valeur.hidden = true;
    valeur.textContent = retenue;
    const afficher = bouton("Afficher", () => {
      valeur.hidden = !valeur.hidden;
      afficher.textContent = valeur.hidden ? "Afficher" : "Masquer";
    }, "Pour la noter ailleurs : sur un nouvel ordinateur, elle sera demandée");
    const oublier = bouton("Oublier", async () => {
      if (!(await confirmer("La phrase sera demandée à chaque envoi et à chaque restauration. Les réglages de cet ordinateur ne seront plus téléchargés avant une mise à jour.", { titre: "Oublier la phrase de passe", ok: "Oublier" }))) return;
      await envoyer({ type: "retenirPhrase", phrase: null });
      await dessiner();
    });
    ligne.replaceChildren(el("span", "", "Phrase de passe retenue sur cet ordinateur."), afficher, bouton("Changer…", changer), oublier, valeur);
  };
  void dessiner().catch(console.error);
  return ligne;
}

/** Options → Sauvegarde : phrase de passe, envoi par mail, sauvegardes reçues, réglages de l'ordinateur. */
export function installerOptionsSauvegardeMail(apresRestauration: () => void): void {
  const zone = document.getElementById("zone-sauvegarde-mail");
  if (!zone) return;
  document.getElementById("envoyer-sauvegarde-mail")?.addEventListener("click", () => {
    void envoyerSauvegardeParMail().catch((e) => {
      console.error("Argos : sauvegarde par mail", e);
      void alerte(message(e), "Mail non préparé");
    });
  });
  document.getElementById("exporter-reglages-ordinateur")?.addEventListener("click", () => {
    void exporterReglagesOrdinateur().catch((e) => {
      console.error("Argos : réglages de l'ordinateur", e);
      void alerte(message(e), "Export impossible");
    });
  });
  document.getElementById("zone-phrase-sauvegarde")?.replaceChildren(lignePhrase());

  const statut = el("span", "statut");
  statut.setAttribute("aria-live", "polite");
  const liste = el("ul", "sauvegardes-mail");
  const chercher = el("button", "secondaire petit", "Chercher dans les mails");
  chercher.type = "button";
  chercher.title = "Relit les mails des 90 derniers jours dont l'objet commence par « [Argos] Sauvegarde »";

  const dessiner = (etat: EtatSauvegardesMail) => {
    liste.replaceChildren();
    if (!etat.recues.length) liste.append(el("li", "aide-options", "Aucune sauvegarde reçue d'un autre ordinateur."));
    for (const s of etat.recues) {
      const li = el("li", "");
      li.append(el("span", "", `${s.machine.nom} · faite le ${dateHeure(s.exporteLe)}`));
      if (s.statut === "restauree") li.append(el("span", "pastille-statut", "restaurée"));
      const b = el("button", "secondaire petit", "Restaurer…");
      b.type = "button";
      b.addEventListener("click", () => void restaurerSauvegardeMail(s).then((ok) => ok && apresRestauration()));
      li.append(b);
      liste.append(li);
    }
    statut.textContent = `Cet ordinateur : ${etat.machine.nom}.`;
  };
  const charger = (relire: boolean) => {
    if (relire) statut.textContent = "Recherche…";
    return envoyer<EtatSauvegardesMail>({ type: "sauvegardesMail", chercher: relire }).then(dessiner, (e) => {
      statut.textContent = "Erreur : voir la console";
      console.error(e);
    });
  };
  chercher.addEventListener("click", () => void charger(true));
  const ligne = el("div", "ligne-reglage");
  ligne.append(chercher, statut);
  zone.replaceChildren(el("h4", "", "Sauvegardes reçues par mail"), liste, ligne);
  void charger(false);
}
