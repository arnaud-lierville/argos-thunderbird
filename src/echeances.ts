// Échéances faites (19/12/2026) : un champ date marqué « échéance » peut être validé pour sa date
// actuelle (« ✓ Faite »), avant, le jour même ou après. Partagé par l'arrière-plan et les pages.

import type { Dossier } from "./types";

/**
 * Jour où l'échéance de ce champ, à cette date, a été marquée faite (AAAA-MM-JJ), "" si elle l'a été
 * par l'ancien « Vu » (jour inconnu), ou null si elle ne l'est pas. Une autre date dans le champ
 * n'est pas faite.
 */
export function echeanceFaite(d: Pick<Dossier, "echeancesFaites" | "echeancesVues">, champId: string, date: string): string | null {
  if (!date) return null;
  const f = d.echeancesFaites?.[champId];
  if (f && f.date === date) return f.faiteLe;
  if (d.echeancesVues?.[champId] === date) return "";
  return null;
}
