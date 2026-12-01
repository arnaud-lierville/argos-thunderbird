// Page Options : apparence, relances, échéances, annuaire, sauvegarde (export / import JSON), mises à jour.

import { envoyer, type BilanImport, type InfosMiseAJour, type Reglages, type VerificationMiseAJour } from "./messages";
import { exporter, importerFichier, nomHorodate, telecharger } from "./sauvegarde";
import { alerte, confirmer, installerInfobulles } from "./ui";
import { appliquerApparence, installerApparence } from "./apparence";
import { APPARENCES, type Apparence } from "./types";

installerInfobulles();
installerApparence();

const delai = document.getElementById("delai") as HTMLInputElement;
const statut = document.getElementById("statut-delai") as HTMLElement;
const delaiEcheance = document.getElementById("delai-echeance") as HTMLInputElement;
const statutEcheance = document.getElementById("statut-echeance") as HTMLElement;
const seuil = document.getElementById("seuil") as HTMLInputElement;
const statutSeuil = document.getElementById("statut-seuil") as HTMLElement;
const statutRecalcul = document.getElementById("statut-recalcul") as HTMLElement;
const fichier = document.getElementById("fichier-import") as HTMLInputElement;

const boiteApparences = document.getElementById("apparences") as HTMLFieldSetElement;
const statutApparence = document.getElementById("statut-apparence") as HTMLElement;

function afficherApparences(actuelle: Apparence): void {
  boiteApparences.replaceChildren(
    ...APPARENCES.map((a) => {
      const label = document.createElement("label");
      label.className = "apparence";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "apparence";
      radio.value = a.id;
      radio.checked = a.id === actuelle;
      radio.addEventListener("change", async () => {
        appliquerApparence(a.id);
        try {
          await envoyer({ type: "modifierReglages", reglages: { apparence: a.id } });
          statutApparence.textContent = "Enregistré";
        } catch (e) {
          statutApparence.textContent = "Erreur d'enregistrement : voir la console";
          console.error(e);
        }
      });
      const titre = document.createElement("span");
      titre.append(radio, document.createTextNode(a.label));
      const aide = document.createElement("small");
      aide.textContent = a.aide;
      label.append(titre, aide);
      return label;
    }),
  );
}

async function charger(): Promise<void> {
  const r = await envoyer<Reglages>({ type: "lireReglages" });
  afficherApparences(r.apparence);
  delai.value = String(r.delaiRelanceJours);
  delaiEcheance.value = String(r.delaiEcheanceJours);
  seuil.value = String(r.seuilDiffusion);
}

/** Réglage numérique enregistré après une courte pause dans la saisie. */
function reglageNumerique(
  champ: HTMLInputElement,
  zoneStatut: HTMLElement,
  min: number,
  max: number,
  unite: string,
  versReglages: (n: number) => Partial<Reglages>,
): void {
  let minuteur: number | undefined;
  champ.addEventListener("input", () => {
    clearTimeout(minuteur);
    const n = Number(champ.value);
    if (!Number.isInteger(n) || n < min || n > max) {
      zoneStatut.textContent = `Entre ${min} et ${max} ${unite}`;
      return;
    }
    zoneStatut.textContent = "…";
    minuteur = window.setTimeout(async () => {
      try {
        await envoyer({ type: "modifierReglages", reglages: versReglages(n) });
        zoneStatut.textContent = "Enregistré";
      } catch (e) {
        zoneStatut.textContent = "Erreur d'enregistrement : voir la console";
        console.error(e);
      }
    }, 500);
  });
}

reglageNumerique(delai, statut, 1, 90, "jours", (n) => ({ delaiRelanceJours: n }));
reglageNumerique(delaiEcheance, statutEcheance, 1, 90, "jours", (n) => ({ delaiEcheanceJours: n }));
reglageNumerique(seuil, statutSeuil, 2, 500, "destinataires", (n) => ({ seuilDiffusion: n }));

document.getElementById("recalculer")?.addEventListener("click", async () => {
  const ok = await confirmer(
    "Recalculer les protagonistes de toutes les conversations avec le seuil actuel ?\n\n" +
      "Les fiches de l'annuaire (noms, rôles, téléphones) sont conservées ; seuls les comptages sont refaits, à la prochaine consultation.",
    { titre: "Recalculer les protagonistes", ok: "Recalculer" },
  );
  if (!ok) return;
  statutRecalcul.textContent = "…";
  try {
    await envoyer({ type: "recalculerProtagonistes" });
    statutRecalcul.textContent = "Fait : les comptages seront refaits à la prochaine consultation";
  } catch (e) {
    statutRecalcul.textContent = "Erreur : voir la console";
    console.error(e);
  }
});

document.getElementById("exporter")?.addEventListener("click", () => {
  exporter().catch((e) => {
    void alerte("Voir la console pour le détail.", "Export impossible");
    console.error(e);
  });
});
document.getElementById("importer")?.addEventListener("click", () => {
  fichier.value = "";
  fichier.click();
});
fichier.addEventListener("change", async () => {
  const f = fichier.files?.[0];
  if (f && (await importerFichier(f))) await charger();
});

// --- Version et mises à jour --------------------------------------------------------

const statutMaj = document.getElementById("statut-maj") as HTMLElement;

const dateLongue = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });

/** Version d'Argos à l'ouverture de la page (une mise à jour peut arriver pendant qu'elle est ouverte). */
let versionALOuverture: string | undefined;

async function chargerMisesAJour(): Promise<void> {
  const infos = await envoyer<InfosMiseAJour>({ type: "infosMiseAJour" });
  versionALOuverture ??= infos.version;
  const faite = document.getElementById("maj-faite") as HTMLElement;
  faite.hidden = infos.version === versionALOuverture;
  if (!faite.hidden) {
    (document.getElementById("texte-maj-faite") as HTMLElement).textContent =
      `Argos vient d'être mis à jour en ${infos.version}, depuis l'ouverture de cette page. ` +
      "Rechargez-la pour afficher la nouvelle version.";
  }
  const version = document.getElementById("version-argos") as HTMLElement;
  version.textContent =
    `Version installée : ${infos.version}` +
    (infos.derniere ? ` (mise à jour depuis la ${infos.derniere.de} le ${dateLongue(infos.derniere.le)})` : "");
  const attente = document.getElementById("maj-en-attente") as HTMLElement;
  attente.hidden = !infos.enAttente;
  if (infos.enAttente) {
    (document.getElementById("texte-en-attente") as HTMLElement).textContent =
      `La version ${infos.enAttente} est prête. Elle s'installera au prochain démarrage de Thunderbird, ` +
      "ou tout de suite (les onglets d'Argos se fermeront).";
  }
  afficherInstantanes(infos.instantanes);
}

function afficherInstantanes(liste: InfosMiseAJour["instantanes"]): void {
  const ul = document.getElementById("instantanes") as HTMLUListElement;
  if (!liste.length) {
    const li = document.createElement("li");
    li.className = "vide";
    li.textContent = "Aucune copie pour l'instant.";
    ul.replaceChildren(li);
    return;
  }
  ul.replaceChildren(
    ...liste.map((i) => {
      const li = document.createElement("li");
      const quand = document.createElement("span");
      quand.className = "quand";
      quand.textContent = dateLongue(i.le);
      const raison = document.createElement("small");
      raison.textContent = `${i.raison} · Argos ${i.versionArgos}`;
      quand.append(raison);

      const dl = document.createElement("button");
      dl.type = "button";
      dl.className = "secondaire";
      dl.textContent = "Télécharger";
      dl.addEventListener("click", async () => {
        try {
          const s = await envoyer<unknown>({ type: "lireInstantane", id: i.id });
          telecharger(`${nomHorodate("argos-copie")}.json`, JSON.stringify(s, null, 2), "application/json");
        } catch (e) {
          void alerte("Voir la console pour le détail.", "Téléchargement impossible");
          console.error(e);
        }
      });

      const rest = document.createElement("button");
      rest.type = "button";
      rest.className = "secondaire";
      rest.textContent = "Restaurer…";
      rest.addEventListener("click", async () => {
        const ok = await confirmer(
          [
            `Revenir aux données du ${dateLongue(i.le)} (${i.raison}) ?`,
            "Toutes les données Argos actuelles seront REMPLACÉES. Une copie des données actuelles est faite d'abord : elle apparaîtra dans cette liste.",
            "Les mails ne sont pas modifiés.",
          ].join("\n\n"),
          { titre: "Restaurer une copie", ok: "Restaurer", danger: true },
        );
        if (!ok) return;
        try {
          const b = await envoyer<BilanImport>({ type: "restaurerInstantane", id: i.id });
          await alerte(
            `${b.domaines} domaine(s), ${b.dossiers} dossier(s), ${b.conversations} conversation(s), ${b.rattachements} rattachement(s).`,
            "Copie restaurée",
          );
          await charger();
          await chargerMisesAJour();
        } catch (e) {
          await alerte(e instanceof Error ? e.message : String(e), "Restauration impossible");
          console.error(e);
        }
      });
      li.append(quand, dl, rest);
      return li;
    }),
  );
}

document.getElementById("verifier-maj")?.addEventListener("click", async () => {
  statutMaj.textContent = "…";
  try {
    const v = await envoyer<VerificationMiseAJour>({ type: "verifierMiseAJour" });
    statutMaj.textContent = v.disponible
      ? `La version ${v.disponible} est disponible. Thunderbird la téléchargera à sa prochaine vérification ; ` +
        "pour ne pas attendre : menu Outils → Modules et thèmes → roue dentée → Rechercher des mises à jour."
      : `Argos est à jour (${v.installee}).`;
    await chargerMisesAJour();
  } catch (e) {
    statutMaj.textContent = "Vérification impossible (réseau ?) : voir la console";
    console.error(e);
  }
});

document.getElementById("installer-maj")?.addEventListener("click", async () => {
  const ok = await confirmer("Installer la nouvelle version maintenant ? Les onglets d'Argos vont se fermer.", {
    titre: "Installer la mise à jour",
    ok: "Installer",
  });
  if (ok) await envoyer({ type: "installerMiseAJour" });
});

document.getElementById("recharger-page")?.addEventListener("click", () => location.reload());

// Retour sur l'onglet : la section reflète l'état actuel (mise à jour installée entre-temps, copie prise…).
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") chargerMisesAJour().catch(console.error);
});

chargerMisesAJour().catch((e) => {
  statutMaj.textContent = "Erreur : voir la console";
  console.error(e);
});

charger().catch((e) => {
  statut.textContent = "Erreur : voir la console";
  console.error(e);
});
