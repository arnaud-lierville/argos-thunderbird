// Sauvegarde : export et import JSON des données Argos (fichier local, rien n'est envoyé ailleurs).
// Utilisé par la page Options.

import { envoyer, type BilanImport } from "./messages";

/** Télécharge toutes les données Argos dans un fichier JSON. */
export async function exporter(prefixe = "argos-sauvegarde"): Promise<void> {
  const sauvegarde = await envoyer<unknown>({ type: "exporter" });
  const blob = new Blob([JSON.stringify(sauvegarde, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date();
  const deux = (n: number) => String(n).padStart(2, "0");
  a.href = url;
  a.download = `${prefixe}-${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}${deux(d.getMinutes())}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Importe un fichier de sauvegarde, après confirmation. Remplace toutes les données ;
 * l'état actuel est d'abord téléchargé (« argos-avant-import »). Renvoie true si l'import a eu lieu.
 */
export async function importerFichier(fichier: File): Promise<boolean> {
  let contenu: unknown;
  try {
    contenu = JSON.parse(await fichier.text());
  } catch {
    alert("Ce fichier n'est pas un JSON lisible.");
    return false;
  }
  const s = contenu as { format?: string; exporteLe?: string; donnees?: Record<string, unknown[]> };
  if (s?.format !== "argos") {
    alert("Ce fichier n'est pas une sauvegarde Argos.");
    return false;
  }
  const n = (k: string) => (Array.isArray(s.donnees?.[k]) ? s.donnees![k].length : 0);
  const date = s.exporteLe ? new Date(s.exporteLe).toLocaleString("fr-FR") : "date inconnue";
  const ok = confirm(
    [
      `Importer la sauvegarde du ${date} ?`,
      `Elle contient ${n("domaines")} domaine(s), ${n("dossiers")} dossier(s), ${n("conversations")} conversation(s).`,
      "Toutes les données Argos actuelles seront REMPLACÉES. Une sauvegarde des données actuelles va d'abord être téléchargée.",
      "Les mails ne sont pas modifiés.",
    ].join("\n\n"),
  );
  if (!ok) return false;
  try {
    // Filet de sécurité : l'état actuel est téléchargé avant d'être remplacé.
    await exporter("argos-avant-import");
    const bilan = await envoyer<BilanImport>({ type: "importer", contenu });
    alert(
      `Import terminé : ${bilan.domaines} domaine(s), ${bilan.dossiers} dossier(s), ` +
        `${bilan.conversations} conversation(s), ${bilan.rattachements} rattachement(s).`,
    );
    return true;
  } catch (e) {
    // Les erreurs de vérification arrivent avant toute écriture ; le remplacement lui-même est atomique.
    alert(
      `Import impossible.\n\n${e instanceof Error ? e.message : String(e)}\n\n` +
        "La sauvegarde « argos-avant-import » téléchargée juste avant permet de revenir à l'état précédent.",
    );
    console.error(e);
    return false;
  }
}
