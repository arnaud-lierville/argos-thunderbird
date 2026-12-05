// Détacher un mail de sa conversation : calculs purs (testables sans Thunderbird).
// Le stockage et les requêtes sont dans background.ts (section « Détacher un mail »).

import type { ChangementSuivi, EtatRattachement } from "./types";

const ID = /<[^>]+>/g;
const nettoyer = (id: string) => id.trim().replace(/^<|>$/g, "");

/**
 * Message-ID cités par un mail, du plus proche au plus lointain : In-Reply-To, puis References de
 * la fin vers le début (le dernier de References est le mail auquel on répond).
 */
export function parentsProches(full: { headers?: Record<string, string[]> }): string[] {
  const h = full.headers ?? {};
  const extraire = (v?: string[]) => (v ?? []).join(" ").match(ID)?.map(nettoyer) ?? [];
  return [...new Set([...extraire(h["in-reply-to"]), ...extraire(h["references"]).reverse()])];
}

/**
 * Conversation d'un mail d'après des Message-ID : le sien, puis ses parents du plus proche au plus
 * lointain. Un mail détaché coupe le fil : ni lui ni ce qui lui répond ne retournent dans la
 * conversation qu'il a quittée. Classé ailleurs, il est dans une autre conversation, et ses
 * réponses (détachées avec lui ou à venir) l'y suivent.
 * `detaches` : Message-ID détaché → id de la conversation quittée.
 */
export function conversationDesParents<C extends { id: string }>(
  propre: string,
  parents: string[],
  convDe: (id: string) => C | undefined,
  detaches: Map<string, string>,
): C | undefined {
  const sienne = convDe(propre);
  if (sienne) return sienne;
  const quittee = detaches.get(propre);
  for (const ref of parents) {
    if (ref === propre) continue;
    const conv = convDe(ref);
    if (conv) return conv.id === quittee ? undefined : conv;
    if (detaches.has(ref)) return undefined;
  }
  return undefined;
}

/**
 * État d'un rattachement après le détachement de `partants` : on défait, du plus récent au plus
 * ancien, les changements du suivi automatique faits par ces mails, tant que l'état n'a pas été
 * choisi à la main depuis (`etatDepuis` différent). `rendu` : l'état a changé.
 */
export function etatApresDetachement(
  r: { etat: EtatRattachement; etatDepuis: string; suiviAuto?: ChangementSuivi[] },
  partants: { has(id: string): boolean },
): { etat: EtatRattachement; etatDepuis: string; suiviAuto: ChangementSuivi[]; rendu: boolean; change: boolean } {
  const histo = [...(r.suiviAuto ?? [])];
  let { etat, etatDepuis } = r;
  let rendu = false;
  while (histo.length) {
    const dernier = histo[histo.length - 1];
    if (!partants.has(dernier.messageId) || etatDepuis !== dernier.depuis) break;
    etat = dernier.etat;
    etatDepuis = dernier.etatDepuis;
    histo.pop();
    rendu = true;
  }
  const suiviAuto = histo.filter((c) => !partants.has(c.messageId));
  return { etat, etatDepuis, suiviAuto, rendu, change: rendu || suiviAuto.length !== (r.suiviAuto?.length ?? 0) };
}
