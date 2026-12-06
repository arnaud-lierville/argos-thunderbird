// Mode développement et base utilisée, côté onglet (voir src/mode-base.ts pour l'arrière-plan) :
// choix de la base au premier lancement en développement, bandeau permanent, sauvegarde proposée,
// retour à la version installée, base illisible. Appelé avant le premier chargement des données.

import { envoyer, type ChoixDev, type EtatModeBase } from "./messages";
import { SCHEMA_DONNEES } from "./migrations";
import { exporter } from "./sauvegarde";
import { alerte, confirmer } from "./ui";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

const date = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

const RAPPEL_REGLAGES =
  "Retirer le module de débogage revient à le désinstaller : Thunderbird efface alors la base d'Argos, sauf si les réglages extensions.webextensions.keepStorageOnUninstall et extensions.webextensions.keepUuidOnUninstall sont à true (Paramètres → Général → Éditeur de configuration).";

/** Fenêtre du choix de la base. `annulable` : changement en cours de route (sinon, choix obligatoire). */
function choisirBase(etat: EtatModeBase, annulable: boolean): Promise<(ChoixDev & { sauvegarder: boolean }) | null> {
  return new Promise((resolve) => {
    const dlg = el("dialog", "dialogue boite choix-base");
    const form = el("form");
    form.method = "dialog";
    form.append(el("h2", "", "Mode développement : quelle base ?"));
    form.append(
      el(
        "p",
        "",
        "Cette version d'Argos est chargée en débogage. Elle peut travailler sur vos vraies données (la base de la version installée) ou sur une base de test à part. Vos mails et vos agendas ne sont jamais modifiés, quel que soit le choix.",
      ),
    );
    const options: { valeur: string; titre: string; texte: string }[] = [
      { valeur: "reelle", titre: "Base réelle", texte: "Vos dossiers, tels qu'ils sont. Une copie automatique est prise d'abord ; au retour à la version installée, Argos proposera de continuer ou de revenir à cette copie." },
      { valeur: "test-copie", titre: "Base de test, recopiée depuis la base réelle", texte: "Une copie de vos données, à part : rien de ce que vous y faites ne touche la base réelle." },
      { valeur: "test-vide", titre: "Base de test vide", texte: "Comme une première installation." },
    ];
    if (etat.testExiste) options.push({ valeur: "test-garder", titre: "Base de test, telle qu'elle était", texte: "Reprendre la base de test laissée la dernière fois." });
    const actuelle = annulable ? (etat.base === "test" ? (etat.testExiste ? "test-garder" : "test-copie") : "reelle") : "reelle";
    const liste = el("div", "choix-base-options");
    for (const o of options) {
      const l = el("label", "choix-base-option");
      const r = el("input");
      r.type = "radio";
      r.name = "base";
      r.value = o.valeur;
      r.checked = o.valeur === actuelle;
      const t = el("span");
      t.append(el("strong", "", o.titre), el("span", "aide", o.texte));
      l.append(r, t);
      liste.append(l);
    }
    const sauver = el("label", "choix-base-sauvegarde");
    const caseSauver = el("input");
    caseSauver.type = "checkbox";
    caseSauver.checked = true;
    sauver.append(caseSauver, document.createTextNode(" Télécharger aussi une sauvegarde (fichier JSON) avant de commencer"));
    // En cours de route, la base réelle n'est pas encore ouverte : la sauvegarde est proposée après le rechargement.
    const majSauver = () => (sauver.hidden = annulable || (liste.querySelector<HTMLInputElement>("input:checked")?.value ?? "") !== "reelle");
    liste.addEventListener("change", majSauver);
    majSauver();
    form.append(liste, sauver, el("p", "aide", `Le choix est gardé ; « Changer de base… » dans le bandeau du mode développement pour en changer (le module se recharge). ${RAPPEL_REGLAGES}`));

    const actions = el("div", "actions");
    if (annulable) {
      const non = el("button", "secondaire", "Annuler");
      non.type = "submit";
      non.value = "annuler";
      actions.append(non);
    }
    const ok = el("button", "primaire", annulable ? "Changer et recharger" : "Continuer");
    ok.type = "submit";
    ok.value = "ok";
    actions.append(ok);
    form.append(actions);
    dlg.append(form);
    // Premier lancement : pas d'échappatoire, les données attendent ce choix.
    if (!annulable) dlg.addEventListener("cancel", (ev) => ev.preventDefault());
    dlg.addEventListener("close", () => {
      dlg.remove();
      if (dlg.returnValue !== "ok") return resolve(null);
      const v = liste.querySelector<HTMLInputElement>("input:checked")?.value ?? "reelle";
      if (v === "reelle") return resolve({ base: "reelle", sauvegarder: caseSauver.checked });
      resolve({ base: "test", test: v.slice(5) as ChoixDev["test"], sauvegarder: false });
    });
    document.body.append(dlg);
    dlg.showModal();
    ok.focus();
  });
}

/** Bandeau permanent du mode développement, sous la barre de l'onglet. */
function bandeauDev(etat: EtatModeBase): void {
  const b = el("div", etat.base === "reelle" ? "bandeau-dev reelle" : "bandeau-dev");
  b.setAttribute("role", "status");
  b.append(
    el("strong", "", "Mode développement"),
    document.createTextNode(etat.base === "reelle" ? " · base réelle : vos vraies données" : " · base de test : la base réelle n'est pas touchée"),
  );
  const changer = el("button", "lien", "Changer de base…");
  changer.type = "button";
  changer.addEventListener("click", async () => {
    const c = await choisirBase(etat, true);
    if (!c) return;
    b.replaceChildren(el("strong", "", "Rechargement du module…"));
    await envoyer({ type: "choisirBaseDev", choix: { base: c.base, test: c.test } });
  });
  b.append(changer);
  document.querySelector("header.barre")?.after(b);
}

/** Base réelle illisible (structure modifiée par une version plus récente) : rien d'autre ne marche. */
async function baseIllisible(etat: EtatModeBase): Promise<never> {
  const message =
    etat.illisible === "structure"
      ? "La base d'Argos a été modifiée par une version plus récente (sans doute une version de développement) : cette version ne peut pas l'ouvrir.\n\nSolutions : recharger la version de développement ; ou effacer cette base, puis importer une sauvegarde (Options → Sauvegarde → Importer), par exemple celle téléchargée à l'entrée en mode développement."
      : `La base d'Argos ne s'ouvre pas : ${etat.illisible}.`;
  for (;;) {
    const effacer = await confirmer(message, { titre: "Base illisible", ok: "Effacer la base…", annuler: "Plus tard", danger: true });
    if (!effacer) {
      // Rien ne peut fonctionner : l'onglet reste sur ce message (le rouvrir pour revoir le choix).
      document.querySelector(".cadre")?.replaceChildren(el("p", "conv-erreur base-illisible", message.split("\n\n")[0]));
      return new Promise<never>(() => {});
    }
    if (await confirmer("Toutes les données d'Argos de ce profil seront effacées (dossiers, notes, tâches, copies automatiques). Les mails ne sont pas touchés. Vous pourrez ensuite importer une sauvegarde.", { titre: "Effacer la base ?", ok: "Effacer", annuler: "Annuler", danger: true })) {
      await envoyer({ type: "effacerBaseIllisible" });
      await alerte("Base effacée : Argos redémarre. Importez ensuite votre sauvegarde dans Options → Sauvegarde.");
    }
  }
}

/** Retour à la version installée après un passage en développement sur la base réelle. */
async function retourVersionInstallee(etat: EtatModeBase): Promise<void> {
  const r = etat.retour!;
  const plusRecent = r.schema > SCHEMA_DONNEES;
  const periode = r.depuis === r.jusqua ? `le ${date(r.depuis)}` : `du ${date(r.depuis)} au ${date(r.jusqua)}`;
  if (!r.copieId) {
    await alerte(`La base a été utilisée par la version de développement ${r.version} ${periode}. Aucune copie d'avant n'a été trouvée : les données sont gardées telles quelles.`, "Retour à la version installée");
    await envoyer({ type: "finirRetourDev", restaurer: false });
    return;
  }
  const texte = plusRecent
    ? `La base a été utilisée par la version de développement ${r.version} ${periode}, qui a mis les données dans un format plus récent que celui de cette version.\n\nRecommandé : revenir à la copie prise avant le mode développement (ce qui a été fait depuis dans la base réelle est perdu ; une copie de l'état actuel est prise d'abord).`
    : `La base a été utilisée par la version de développement ${r.version} ${periode}. Les données sont dans un format que cette version sait lire.\n\nGarder les données telles qu'elles sont, ou revenir à la copie prise avant le mode développement (une copie de l'état actuel est prise d'abord) ?`;
  const revenir = plusRecent
    ? await confirmer(texte, { titre: "Retour à la version installée", ok: "Revenir à la copie", annuler: "Garder quand même" })
    : !(await confirmer(texte, { titre: "Retour à la version installée", ok: "Garder les données", annuler: "Revenir à la copie" }));
  try {
    await envoyer({ type: "finirRetourDev", restaurer: revenir });
    if (revenir) await alerte("Données revenues à la copie d'avant le mode développement.");
  } catch (e) {
    await alerte(`Copie non restaurée : ${e instanceof Error ? e.message : String(e)}. Vous la retrouvez dans Options → Version et mises à jour → Copies automatiques.`);
  }
}

/** À appeler avant le premier chargement des données de l'onglet. */
export async function verifierModeBase(): Promise<void> {
  const etat = await envoyer<EtatModeBase | null>({ type: "etatModeBase" }).catch(() => null);
  if (!etat) return;
  if (etat.illisible) await baseIllisible(etat);
  if (etat.dev) {
    if (etat.choixAttendu) {
      const c = await choisirBase(etat, false);
      const choix = c ?? { base: "reelle" as const, sauvegarder: true };
      await envoyer({ type: "choisirBaseDev", choix: { base: choix.base, test: choix.test } });
      etat.base = choix.base;
      if (choix.base === "reelle" && choix.sauvegarder) await exporter("argos-avant-dev").catch((e) => console.error("Argos : sauvegarde", e));
      if (choix.base === "reelle") await envoyer({ type: "sauvegardeProposeeVue" });
    } else if (etat.sauvegardeAProposer) {
      await envoyer({ type: "sauvegardeProposeeVue" });
      if (
        await confirmer("Cette version de développement travaille sur la base réelle. Une copie automatique vient d'être prise. Télécharger aussi une sauvegarde (fichier JSON) ?", {
          titre: "Mode développement",
          ok: "Télécharger",
          annuler: "Non merci",
        })
      )
        await exporter("argos-avant-dev").catch((e) => console.error("Argos : sauvegarde", e));
    }
    bandeauDev(etat);
  } else if (etat.retour) {
    await retourVersionInstallee(etat);
  }
}
