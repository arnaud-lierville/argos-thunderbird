// Agendas Google en lecture seule : lecture d'un fichier iCal (adresse secrète ou publique).
// Calculs purs (testables sans Thunderbird) ; le téléchargement et le stockage sont dans
// background.ts (section « Agendas »). Bibliothèque : ical.js (Mozilla, MPL 2.0), celle de
// l'agenda de Thunderbird : répétitions, exceptions, fuseaux horaires, journées entières.

import ICAL from "ical.js";
import type { EvenementAgenda } from "./agenda-commun";

export { MOTIF_ADRESSE_AGENDA, ORIGINE_GOOGLE_AGENDA, jourDe, joursCouverts, type EvenementAgenda } from "./agenda-commun";

const LONGUEUR_DESCRIPTION = 2000;
/** Au plus tant d'occurrences parcourues par événement répété (une répétition sans fin). */
const MAX_ITERATIONS = 20000;

function texte(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/\r\n?/g, "\n").trim();
  return t || undefined;
}

/** Date ou date-heure iCal → « AAAA-MM-JJ » (journée) ou ISO UTC. */
function enChaine(t: ICAL.Time): string {
  if (t.isDate) return `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
  return t.toJSDate().toISOString();
}

function personne(p: ICAL.Property | null): string | undefined {
  if (!p) return undefined;
  const adresse = String(p.getFirstValue() ?? "").replace(/^mailto:/i, "");
  const nom = p.getParameter("cn");
  if (!adresse && !nom) return undefined;
  return nom && adresse ? `${nom} <${adresse}>` : String(nom || adresse);
}

/**
 * Événements d'un fichier iCal qui touchent la période [debut, fin[, répétitions dépliées.
 * Lève une erreur si le texte n'est pas un agenda iCal.
 */
export function lireAgenda(ics: string, agendaId: string, debut: Date, fin: Date): EvenementAgenda[] {
  if (!/^\s*BEGIN:VCALENDAR/i.test(ics)) throw new Error("Ce n'est pas un agenda au format iCal.");
  const racine = new ICAL.Component(ICAL.parse(ics));
  for (const tz of racine.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(tz);
  const evenements = racine.getAllSubcomponents("vevent").map((v) => new ICAL.Event(v));
  const principaux = evenements.filter((e) => !e.isRecurrenceException());
  for (const ex of evenements.filter((e) => e.isRecurrenceException())) {
    principaux.find((p) => p.uid === ex.uid)?.relateException(ex);
  }
  const tDebut = ICAL.Time.fromJSDate(debut, true);
  const tFin = ICAL.Time.fromJSDate(fin, true);
  const res: EvenementAgenda[] = [];

  const ajouter = (e: ICAL.Event, d: ICAL.Time, f: ICAL.Time, occurrence?: ICAL.Time) => {
    // Dans la période : se termine après son début et commence avant sa fin.
    if (f.compare(tDebut) <= 0 || d.compare(tFin) >= 0) return;
    const statut = e.component.getFirstPropertyValue("status");
    if (typeof statut === "string" && statut.toUpperCase() === "CANCELLED") return;
    const description = texte(e.description);
    const invites = e.attendees.map(personne).filter((x): x is string => !!x);
    const organisateur = personne(e.component.getFirstProperty("organizer"));
    res.push({
      agendaId,
      // Une occurrence déplacée garde sa clé : c'est sa date d'origine (RECURRENCE-ID).
      cle: `${e.uid}|${enChaine(occurrence ?? d)}`,
      uid: e.uid,
      ...(occurrence ? { serie: true } : {}),
      debut: enChaine(d),
      fin: enChaine(f),
      journee: d.isDate,
      titre: texte(e.summary) ?? "(sans titre)",
      ...(texte(e.location) ? { lieu: texte(e.location) } : {}),
      ...(description ? { description: description.length > LONGUEUR_DESCRIPTION ? `${description.slice(0, LONGUEUR_DESCRIPTION)}…` : description } : {}),
      ...(invites.length ? { invites } : {}),
      ...(organisateur ? { organisateur } : {}),
    });
  };

  for (const e of principaux) {
    if (!e.startDate) continue;
    if (!e.isRecurring()) {
      ajouter(e, e.startDate, e.endDate ?? e.startDate);
      continue;
    }
    const it = e.iterator();
    let n: ICAL.Time | null;
    for (let i = 0; i < MAX_ITERATIONS && (n = it.next()) && n.compare(tFin) < 0; i++) {
      const o = e.getOccurrenceDetails(n);
      ajouter(o.item, o.startDate, o.endDate, o.recurrenceId);
    }
  }
  return res.sort((a, b) => a.debut.localeCompare(b.debut));
}
