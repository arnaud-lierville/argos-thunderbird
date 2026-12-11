// Amélioration continue du classement (1.2, décidé le 05/12/2026).
// Fonctions pures sur le journal des classements (réglage « journalClassement », 90 jours) :
// bilan de chaque règle, règles à mettre en pause, règles à proposer, montée en confiance.
// Le journal ne garde que des identifiants (conversation, dossier, règle, source de suggestion),
// l'adresse du correspondant et le List-Id : jamais l'objet ni le contenu des mails.

import type { Regle } from "./types";

/** Classements identiques (même expéditeur ou même liste → même dossier) avant de proposer une règle. */
export const SEUIL_PROPOSITION_REGLE = 3;
/** Suggestions d'une règle « proposer » acceptées sans refus ni correction avant de proposer « classer ». */
export const SEUIL_PROMOTION = 5;
/** Corrections d'une règle « classer » qui la mettent en pause. */
export const SEUIL_PAUSE = 2;
/** Un rattachement retiré ou déplacé dans ce délai après son classement est une correction. */
export const JOURS_CORRECTION = 7;
/** Durée de conservation du journal. */
export const JOURS_JOURNAL = 90;
/** Entrées gardées au plus (les plus récentes). */
export const MAX_JOURNAL = 5000;
/** « Pas maintenant » : la proposition revient après ce délai. */
export const JOURS_REPORT = 30;

const JOUR_MS = 24 * 60 * 60 * 1000;

export interface EntreeJournal {
  le: string;
  /** « classement » : une conversation rattachée ; « refus » : « × » sur une suggestion. */
  type: "classement" | "refus";
  dossierId: string;
  conversationId?: string;
  /** « regle:<id> » : classée automatiquement par cette règle ; absent : classement à la main. */
  par?: string;
  /** Suggestions affichées au moment du classement : « source>dossierId ». */
  proposees?: string[];
  /** Refus : la source écartée (« personne:… », « uai:… », « regle:… », « compte:… »). */
  source?: string;
  /** Adresse du correspondant principal du fil (dernier expéditeur qui n'est pas moi). */
  expediteur?: string;
  /** List-Id du fil (la partie entre chevrons), s'il y en a un. */
  liste?: string;
  /** Date de la correction : rattachement retiré ou déplacé dans les 7 jours. */
  corrige?: string;
}

/** Réponse à une proposition de règle (clé : « expediteur:adresse>dossierId » ou « liste:id>dossierId »). */
export interface ReponseProposition {
  jamais?: boolean;
  reporteLe?: string;
}

/** Garde les 90 derniers jours, au plus MAX_JOURNAL entrées. */
export function elaguer(journal: EntreeJournal[], maintenant = new Date()): EntreeJournal[] {
  const limite = new Date(maintenant.getTime() - JOURS_JOURNAL * JOUR_MS).toISOString();
  return journal.filter((e) => e.le > limite).slice(-MAX_JOURNAL);
}

/**
 * Marque comme corrigé le dernier classement de cette conversation dans ce dossier, s'il date
 * de moins de 7 jours. Renvoie l'entrée marquée (pour vérifier la règle qui l'a classée).
 */
export function marquerCorrection(journal: EntreeJournal[], conversationId: string, dossierId: string, maintenant = new Date()): EntreeJournal | undefined {
  const limite = new Date(maintenant.getTime() - JOURS_CORRECTION * JOUR_MS).toISOString();
  for (let i = journal.length - 1; i >= 0; i--) {
    const e = journal[i];
    if (e.type !== "classement" || e.conversationId !== conversationId || e.dossierId !== dossierId) continue;
    if (e.le < limite || e.corrige) return undefined;
    e.corrige = maintenant.toISOString();
    return e;
  }
  return undefined;
}

/** Annulation d'une action : la correction notée pour cette conversation et ce dossier est oubliée. */
export function demarquerCorrection(journal: EntreeJournal[], conversationId: string, dossierId: string): void {
  for (let i = journal.length - 1; i >= 0; i--) {
    const e = journal[i];
    if (e.type === "classement" && e.conversationId === conversationId && e.dossierId === dossierId && e.corrige) {
      delete e.corrige;
      return;
    }
  }
}

export interface BilanRegle {
  /** Conversations classées automatiquement par la règle. */
  classements: number;
  /** Fois où la règle a été proposée en suggestion. */
  proposee: number;
  /** … et où son dossier a été choisi. */
  acceptee: number;
  /** … où un autre dossier a été choisi, ou « × » sur sa suggestion. */
  refusee: number;
  /** Classements de la règle (automatiques ou acceptés) retirés ou déplacés dans les 7 jours. */
  corrections: number;
  /** Dernière fois que la règle a servi (classée ou proposée). */
  derniere?: string;
}

/** Depuis quand on compte : la dernière modification de la règle (une règle revue repart de zéro). */
function depuis(r: Regle): string {
  return r.modifieLe ?? r.creeLe;
}

export function bilanRegle(r: Regle, journal: EntreeJournal[]): BilanRegle {
  const cle = `regle:${r.id}`;
  const visee = `${cle}>${r.dossierId}`;
  const debut = depuis(r);
  const b: BilanRegle = { classements: 0, proposee: 0, acceptee: 0, refusee: 0, corrections: 0 };
  const servi = (le: string) => {
    if (!b.derniere || le > b.derniere) b.derniere = le;
  };
  for (const e of journal) {
    if (e.le < debut) continue;
    if (e.type === "refus") {
      if (e.source === cle) {
        b.refusee++;
        servi(e.le);
      }
      continue;
    }
    if (e.par === cle) {
      b.classements++;
      if (e.corrige) b.corrections++;
      servi(e.le);
    } else if (e.proposees?.includes(visee)) {
      b.proposee++;
      servi(e.le);
      if (e.dossierId === r.dossierId) {
        b.acceptee++;
        if (e.corrige) b.corrections++;
      } else {
        b.refusee++;
      }
    }
  }
  return b;
}

/** Règles « classer » actives qui se sont trompées au moins SEUIL_PAUSE fois depuis leur dernière modification. */
export function reglesAPauser(regles: Regle[], journal: EntreeJournal[]): { regle: Regle; corrections: number }[] {
  return regles
    .filter((r) => r.active && r.action === "classer")
    .map((regle) => ({ regle, corrections: bilanRegle(regle, journal).corrections }))
    .filter((x) => x.corrections >= SEUIL_PAUSE);
}

/** Règles « proposer » acceptées SEUIL_PROMOTION fois, sans refus ni correction : passer en « classer » ? */
export function promotionsAProposer(regles: Regle[], journal: EntreeJournal[], maintenant = new Date()): { regle: Regle; acceptee: number }[] {
  const report = new Date(maintenant.getTime() - JOURS_REPORT * JOUR_MS).toISOString();
  const res: { regle: Regle; acceptee: number }[] = [];
  for (const regle of regles) {
    if (!regle.active || regle.action !== "proposer" || regle.promotionRefusee) continue;
    if (regle.promotionReporteeLe && regle.promotionReporteeLe > report) continue;
    const b = bilanRegle(regle, journal);
    if (b.acceptee >= SEUIL_PROMOTION && b.refusee === 0 && b.corrections === 0) res.push({ regle, acceptee: b.acceptee });
  }
  return res;
}

export interface PropositionDeRegle {
  /** « expediteur:adresse>dossierId » ou « liste:id>dossierId ». */
  cle: string;
  type: "expediteur" | "liste";
  valeur: string;
  dossierId: string;
  /** Conversations classées ainsi à la main. */
  conversations: number;
}

/**
 * Règles à proposer : au moins SEUIL_PROPOSITION_REGLE conversations du même expéditeur (ou de la
 * même liste) classées à la main dans le même dossier, jamais ailleurs, jamais corrigées, sans règle
 * qui porte déjà sur cette adresse (ou cette liste), ni réponse « Jamais » ou « Pas maintenant » récente.
 */
export function propositionsDeRegles(
  journal: EntreeJournal[],
  regles: Regle[],
  reponses: Record<string, ReponseProposition>,
  maintenant = new Date(),
): PropositionDeRegle[] {
  const report = new Date(maintenant.getTime() - JOURS_REPORT * JOUR_MS).toISOString();
  type Cumul = { dossiers: Map<string, Set<string>>; corriges: Set<string> };
  const parCle = new Map<string, Cumul>();
  const cumuler = (cle: string, e: EntreeJournal) => {
    const c = parCle.get(cle) ?? { dossiers: new Map(), corriges: new Set() };
    if (e.corrige) c.corriges.add(e.dossierId);
    else c.dossiers.set(e.dossierId, (c.dossiers.get(e.dossierId) ?? new Set()).add(e.conversationId ?? e.le));
    parCle.set(cle, c);
  };
  for (const e of journal) {
    if (e.type !== "classement" || e.par) continue; // seulement les classements à la main
    if (e.liste) cumuler(`liste:${e.liste}`, e);
    else if (e.expediteur) cumuler(`expediteur:${e.expediteur}`, e);
  }
  const couvert = (type: string, valeur: string) =>
    regles.some((r) => (type === "liste" ? !!r.conditions.liste && valeur.includes(r.conditions.liste) : r.conditions.expediteur === valeur));
  const res: PropositionDeRegle[] = [];
  for (const [cleSource, c] of parCle) {
    if (c.dossiers.size !== 1) continue; // classé dans plusieurs dossiers : pas de règle simple
    const [[dossierId, convs]] = [...c.dossiers];
    if (convs.size < SEUIL_PROPOSITION_REGLE || c.corriges.has(dossierId)) continue;
    const type = cleSource.startsWith("liste:") ? "liste" : "expediteur";
    const valeur = cleSource.slice(cleSource.indexOf(":") + 1);
    if (couvert(type, valeur)) continue;
    const cle = `${cleSource}>${dossierId}`;
    const rep = reponses[cle];
    if (rep?.jamais || (rep?.reporteLe && rep.reporteLe > report)) continue;
    res.push({ cle, type, valeur, dossierId, conversations: convs.size });
  }
  return res.sort((a, b) => b.conversations - a.conversations);
}

/** Sortes de suggestions, d'après le début de leur source. */
export const SORTES_SUGGESTION = [
  { id: "regle", libelle: "Règles « Proposer »" },
  { id: "uai", libelle: "Établissement (adresse ou rôle)" },
  { id: "personne", libelle: "Personne déjà dans le dossier" },
  { id: "champ", libelle: "Personne inscrite dans un champ du dossier" },
  { id: "compte", libelle: "Compte habituel du domaine" },
] as const;

export interface StatSuggestion {
  sorte: string;
  proposees: number;
  acceptees: number;
  refusees: number;
}

/** Pour chaque sorte : suggestions affichées lors d'un classement, choisies, refusées (« × » compris). */
export function statsSuggestions(journal: EntreeJournal[]): StatSuggestion[] {
  const stats = new Map<string, StatSuggestion>(SORTES_SUGGESTION.map((s) => [s.id, { sorte: s.id, proposees: 0, acceptees: 0, refusees: 0 }]));
  const sorteDe = (source: string) => stats.get(source.slice(0, source.indexOf(":")));
  for (const e of journal) {
    if (e.type === "refus") {
      const s = e.source ? sorteDe(e.source) : undefined;
      if (s) s.refusees++;
      continue;
    }
    for (const p of e.proposees ?? []) {
      const [source, dossierId] = [p.slice(0, p.lastIndexOf(">")), p.slice(p.lastIndexOf(">") + 1)];
      const s = sorteDe(source);
      if (!s) continue;
      s.proposees++;
      if (dossierId === e.dossierId && !e.corrige) s.acceptees++;
      else s.refusees++;
    }
  }
  return [...stats.values()];
}

/** Règle qui n'a pas servi depuis 90 jours (et qui existe depuis au moins 90 jours). */
export function inutilisee(r: Regle, b: BilanRegle, maintenant = new Date()): boolean {
  const limite = new Date(maintenant.getTime() - JOURS_JOURNAL * JOUR_MS).toISOString();
  return depuis(r) < limite && (!b.derniere || b.derniere < limite);
}

/** « Liste <cpd-maths.ac-orleans-tours.fr> » → « cpd-maths.ac-orleans-tours.fr ». */
export function idDeListe(listId: string): string {
  return (listId.match(/<([^>]+)>/)?.[1] ?? listId).trim().toLowerCase();
}
