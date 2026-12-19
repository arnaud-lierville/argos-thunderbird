// Sauvegarde : export et import JSON des données Argos (fichier local, rien n'est envoyé ailleurs).
// Utilisé par la page Options.

import { envoyer, type BilanImport } from "./messages";
import { alerte, confirmer } from "./ui";
import { lireEnveloppe } from "./chiffrement";
import { importerEnveloppe } from "./sauvegarde-mail";
import type { Comparaison } from "./comparaison";
import { apercuComparaison } from "./vue-comparaison";

/** « argos-sauvegarde » → « argos-sauvegarde-2026-11-29-1432 » (horodatage local). */
export function nomHorodate(prefixe: string): string {
  const d = new Date();
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${prefixe}-${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}${deux(d.getMinutes())}`;
}

/** Fait télécharger un fichier généré dans la page. */
export function telecharger(nomFichier: string, contenu: string, type: string): void {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichier;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Dernier fichier de sauvegarde téléchargé par l'API downloads (pour « Ouvrir le dossier »). */
const CLE_DERNIER_TELECHARGEMENT = "argos.dernierTelechargementSauvegarde";
const PERMISSION_TELECHARGEMENTS = { permissions: ["downloads"] };

/** Télécharge toutes les données Argos dans un fichier JSON. */
export async function exporter(prefixe = "argos-sauvegarde"): Promise<void> {
  const sauvegarde = await envoyer<unknown>({ type: "exporter" });
  const nom = `${nomHorodate(prefixe)}.json`;
  const contenu = JSON.stringify(sauvegarde, null, 2);
  // Permission « downloads » accordée (« Ouvrir le dossier des sauvegardes ») : le fichier est suivi.
  if (await messenger.permissions.contains(PERMISSION_TELECHARGEMENTS).catch(() => false)) {
    const url = URL.createObjectURL(new Blob([contenu], { type: "application/json" }));
    try {
      const id: number = await messenger.downloads.download({ url, filename: nom, conflictAction: "uniquify" });
      localStorage.setItem(CLE_DERNIER_TELECHARGEMENT, String(id));
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return;
    } catch (e) {
      URL.revokeObjectURL(url);
      console.warn("Argos : téléchargement par l'API, repli", e);
    }
  }
  telecharger(nom, contenu, "application/json");
}

/**
 * « Ouvrir le dossier des sauvegardes » : montre la dernière sauvegarde dans le Finder / l'Explorateur,
 * sinon le dossier des téléchargements. Demande la permission facultative « downloads » au premier clic
 * (à appeler directement depuis le clic : Thunderbird n'accorde une permission qu'à la suite d'un geste).
 */
export async function ouvrirDossierSauvegardes(): Promise<string> {
  const accordee = await messenger.permissions.request(PERMISSION_TELECHARGEMENTS).catch(() => false);
  if (!accordee) return "Sans l'autorisation « Téléchargements », Argos ne peut pas ouvrir le dossier.";
  const dl = messenger.downloads;
  const essayer = async (id: number) => {
    const [x] = await dl.search({ id });
    if (!x?.exists) return false;
    await dl.show(id);
    return true;
  };
  try {
    const memo = Number(localStorage.getItem(CLE_DERNIER_TELECHARGEMENT));
    if (memo && (await essayer(memo))) return "";
    // Sauvegarde téléchargée avant la permission : retrouvée par son nom, si Thunderbird l'a gardée en mémoire.
    const recents: { id: number; filename: string; exists: boolean }[] = await dl.search({ orderBy: ["-startTime"], limit: 50 });
    const x = recents.find((r) => r.exists && /argos-(sauvegarde|avant)[^/\\]*\.json$/.test(r.filename));
    if (x && (await essayer(x.id))) return "";
    await dl.showDefaultFolder();
    return "Dossier des téléchargements ouvert (la dernière sauvegarde n'y a pas été retrouvée).";
  } catch (e) {
    console.error("Argos : ouverture du dossier des sauvegardes", e);
    return "Le dossier n'a pas pu être ouvert.";
  }
}

/**
 * Importe un fichier de sauvegarde, après confirmation. Remplace toutes les données ;
 * l'état actuel est d'abord téléchargé (« argos-avant-import »). Renvoie true si l'import a eu lieu.
 */
export async function importerFichier(fichier: File): Promise<boolean> {
  let contenu: unknown;
  const texte = await fichier.text();
  try {
    contenu = JSON.parse(texte);
  } catch {
    await alerte("Ce fichier n'est pas un JSON lisible.", "Import impossible");
    return false;
  }
  // Fichier chiffré : sauvegarde reçue par mail (pièce jointe enregistrée) ou réglages d'un ordinateur.
  if ((contenu as { format?: string } | null)?.format === "argos-chiffre") {
    const enveloppe = lireEnveloppe(texte);
    if (!enveloppe) {
      await alerte("Ce fichier chiffré vient d'une version plus récente d'Argos : mettez Argos à jour.", "Import impossible");
      return false;
    }
    try {
      return await importerEnveloppe(enveloppe);
    } catch (e) {
      console.error(e);
      await alerte(e instanceof Error ? e.message : String(e), "Import impossible");
      return false;
    }
  }
  return importerContenu(contenu);
}

/**
 * Importe une sauvegarde déjà lue (fichier, ou mail déchiffré), après confirmation. `origine` complète
 * la question (« reçue de Windows »).
 */
export async function importerContenu(contenu: unknown, origine = ""): Promise<boolean> {
  const s = contenu as { format?: string; exporteLe?: string; donnees?: Record<string, unknown[]> };
  if (s?.format !== "argos") {
    await alerte("Ce fichier n'est pas une sauvegarde Argos.", "Import impossible");
    return false;
  }
  const date = s.exporteLe ? new Date(s.exporteLe).toLocaleString("fr-FR") : "date inconnue";
  // Aperçu : différences avec les données actuelles (la sauvegarde est vérifiée au passage).
  let comparaison: Comparaison;
  try {
    comparaison = await envoyer<Comparaison>({ type: "comparerSauvegarde", contenu });
  } catch (e) {
    await alerte(e instanceof Error ? e.message : String(e), "Import impossible");
    return false;
  }
  const ok = await confirmer(
    [
      `Importer la sauvegarde du ${date}${origine ? ` ${origine}` : ""} ?`,
      "Toutes les données Argos actuelles seront REMPLACÉES par celles de la sauvegarde. Une sauvegarde des données actuelles va d'abord être téléchargée. Les mails ne sont pas modifiés.",
      "Ce que l'import changerait :",
    ].join("\n\n"),
    {
      titre: "Importer une sauvegarde",
      ok: "Remplacer les données",
      danger: true,
      contenu: apercuComparaison(comparaison),
      classe: "apercu-import-boite",
    },
  );
  if (!ok) return false;
  try {
    // Filet de sécurité : l'état actuel est téléchargé avant d'être remplacé.
    await exporter("argos-avant-import");
    const bilan = await envoyer<BilanImport>({ type: "importer", contenu });
    await alerte(
      `${bilan.domaines} domaine(s), ${bilan.dossiers} dossier(s), ` +
        `${bilan.conversations} conversation(s), ${bilan.rattachements} rattachement(s).`,
      "Import terminé",
    );
    return true;
  } catch (e) {
    // Les erreurs de vérification arrivent avant toute écriture ; le remplacement lui-même est atomique.
    await alerte(
      `${e instanceof Error ? e.message : String(e)}\n\n` +
        "La sauvegarde « argos-avant-import » téléchargée juste avant permet de revenir à l'état précédent.",
      "Import impossible",
    );
    console.error(e);
    return false;
  }
}
