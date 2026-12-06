// Agendas Google : ce que les pages et l'arrière-plan partagent (sans ical.js, réservé à
// l'arrière-plan : les pages n'ont pas à le charger).

/** Un événement (ou une occurrence d'un événement répété) dans la période lue. */
export interface EvenementAgenda {
  agendaId: string;
  /** UID iCal + début (d'origine pour une occurrence) : unique par occurrence. */
  cle: string;
  /** UID iCal : le même pour toutes les occurrences d'une série. */
  uid: string;
  /** Occurrence d'un événement qui se répète. */
  serie?: boolean;
  /** Journée entière : « AAAA-MM-JJ » ; sinon date ISO (UTC). */
  debut: string;
  fin: string;
  journee: boolean;
  titre: string;
  lieu?: string;
  /** Texte seul (jamais affiché comme HTML), tronqué. */
  description?: string;
  /** Invités : « Nom <adresse> » ou adresse. */
  invites?: string[];
  organisateur?: string;
}

/** Seul site contacté, demandé en permission facultative au premier agenda ajouté. */
export const ORIGINE_GOOGLE_AGENDA = "https://calendar.google.com/*";

/** Adresses acceptées : agendas Google au format iCal (adresse secrète « private-… » ou publique). */
export const MOTIF_ADRESSE_AGENDA = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/\s]+\/[^/\s]+\/basic\.ics$/;

/** Jour local (« AAAA-MM-JJ ») où commence un événement, pour le regrouper par jour. */
export function jourDe(e: EvenementAgenda): string {
  if (e.journee) return e.debut;
  const d = new Date(e.debut);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Jours (locaux) couverts par un événement : une journée entière de 3 jours apparaît 3 jours. */
export function joursCouverts(e: EvenementAgenda): string[] {
  const premier = jourDe(e);
  const dernierExclu = e.journee ? e.fin : null;
  const jours = [premier];
  const d = new Date(`${premier}T12:00`);
  const finLocale = e.journee ? new Date(`${dernierExclu}T12:00`) : new Date(e.fin);
  for (let i = 0; i < 60; i++) {
    d.setDate(d.getDate() + 1);
    const j = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    // Journée entière : DTEND exclu ; avec heure : le jour où il se termine compte s'il finit après minuit.
    if (e.journee ? d >= finLocale : new Date(`${j}T00:00`) >= finLocale) break;
    jours.push(j);
  }
  return jours;
}
