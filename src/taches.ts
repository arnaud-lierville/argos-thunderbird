// Tâches d'un dossier : calculs purs (testables sans Thunderbird), partagés par les pages.
// Export vers un agenda : des copies, sans synchronisation (rien n'est écrit chez Google par Argos).
//  - lienGoogleAgenda : page de création d'événement de Google, pré-remplie, ouverte dans le navigateur ;
//    l'utilisateur vérifie et enregistre lui-même.
//  - icsDesTaches : fichier .ics à importer (tâches en événements d'une journée : Google n'importe pas VTODO).

import type { Tache } from "./types";

export interface TacheExportee {
  tache: Tache;
  dossier: string;
}

/** « AAAA-MM-JJ » → « AAAAMMJJ » ; et le lendemain (fin exclue d'un événement d'une journée). */
function joursIcs(jour: string): [string, string] {
  const [a, m, j] = jour.split("-").map(Number);
  const lendemain = new Date(Date.UTC(a, m - 1, j + 1));
  const iso = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  return [jour.replace(/-/g, ""), iso(lendemain)];
}

export function lienGoogleAgenda(t: TacheExportee): string | null {
  if (!t.tache.echeance) return null;
  const [debut, fin] = joursIcs(t.tache.echeance);
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: t.tache.texte,
    dates: `${debut}/${fin}`,
    details: `Tâche Argos — dossier « ${t.dossier} »`,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** Texte iCal : \ ; , et retours à la ligne échappés (RFC 5545, 3.3.11). */
function echapper(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lignes de 75 octets au plus, suite précédée d'une espace (RFC 5545, 3.1). */
function plier(ligne: string): string {
  const octets = new TextEncoder();
  const morceaux: string[] = [];
  let courant = "";
  for (const c of ligne) {
    const limite = morceaux.length ? 74 : 75;
    if (octets.encode(courant + c).length > limite) {
      morceaux.push(courant);
      courant = c;
    } else courant += c;
  }
  morceaux.push(courant);
  return morceaux.join("\r\n ");
}

/** Fichier .ics des tâches qui ont une échéance (les autres sont ignorées). */
export function icsDesTaches(liste: TacheExportee[], maintenant = new Date()): string {
  const stamp = maintenant.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lignes = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Argos//Taches//FR", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Argos – tâches"];
  for (const { tache, dossier } of liste) {
    if (!tache.echeance) continue;
    const [debut, fin] = joursIcs(tache.echeance);
    lignes.push(
      "BEGIN:VEVENT",
      `UID:${tache.id}@argos`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${debut}`,
      `DTEND;VALUE=DATE:${fin}`,
      `SUMMARY:${echapper(tache.faiteLe ? `✓ ${tache.texte}` : tache.texte)}`,
      `DESCRIPTION:${echapper(`Tâche Argos — dossier « ${dossier} »`)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lignes.push("END:VCALENDAR");
  return lignes.map(plier).join("\r\n") + "\r\n";
}

/** Tâches à faire, celles en retard d'abord, puis par échéance ; sans échéance à la fin. */
export function trierTaches<T extends { tache: Tache }>(liste: T[]): T[] {
  return [...liste].sort(
    (a, b) =>
      Number(!!a.tache.faiteLe) - Number(!!b.tache.faiteLe) ||
      (a.tache.echeance ?? "9999").localeCompare(b.tache.echeance ?? "9999") ||
      a.tache.creeLe.localeCompare(b.tache.creeLe),
  );
}
