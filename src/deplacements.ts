// Déplacements : calculs purs, communs à l'arbre, à la fiche, aux synthèses et à l'arrière-plan.
// Estimation des km sans connexion (vol d'oiseau × coefficient), année scolaire, libellés, CSV.
// Stockage : background.ts (Dossier.deplacements) ; pages : vue-deplacements.ts.

import type { Deplacement, DepartDeplacement, Etablissement, EtapeFrais, EtapeOM, LieuDeplacement } from "./types";

/** Lieux de résidence personnelle (`domicile`, reste sur l'ordinateur) et administrative (`rectorat`), dans Options. */
export interface LieuxDeplacement {
  domicile?: LieuDeplacement;
  /** Résidence administrative du rôle principal. */
  rectorat?: LieuDeplacement;
  /** Résidences administratives des rôles du profil (lieu absent : ni résidence ni lieu saisis). */
  administratives?: { roleId: string; fonction: string; lieu?: LieuDeplacement; domaines: string[]; principal: boolean }[];
}

/** Rôle dont la résidence administrative sert de départ dans un domaine : celui qui le couvre, sinon le principal. */
export function roleDuDomaine(lieux: LieuxDeplacement, domaineId: string | undefined): string | undefined {
  const r = lieux.administratives ?? [];
  return (r.find((x) => domaineId && x.domaines.includes(domaineId)) ?? r.find((x) => x.principal) ?? r[0])?.roleId;
}

export const ETAPES_OM: { id: EtapeOM; label: string; aFaire?: boolean }[] = [
  { id: "sans", label: "Sans OM" },
  /** Ordre de mission permanent (annuel) : couvre le déplacement, rien à demander. */
  { id: "permanent", label: "OM permanent" },
  { id: "a_demander", label: "OM à demander", aFaire: true },
  { id: "demande", label: "OM demandé" },
  { id: "valide", label: "OM validé" },
  { id: "recu", label: "OM reçu" },
];

export const ETAPES_FRAIS: { id: EtapeFrais; label: string; aFaire?: boolean }[] = [
  { id: "sans", label: "Sans frais" },
  { id: "a_saisir", label: "Frais à saisir", aFaire: true },
  { id: "saisi", label: "Frais saisis" },
  { id: "rembourse", label: "Remboursé" },
];

export const labelOM = (e: EtapeOM) => ETAPES_OM.find((x) => x.id === e)?.label ?? e;
export const labelFrais = (e: EtapeFrais) => ETAPES_FRAIS.find((x) => x.id === e)?.label ?? e;

/** Service d'itinéraire et de géocodage de l'IGN (Géoplateforme) : permission facultative. */
export const ORIGINE_IGN = "https://data.geopf.fr/*";
/** Points intermédiaires au plus (itinéraire IGN) : 15, donc 17 points avec départ et arrivée. */
export const MAX_POINTS_IGN = 17;

/** Itinéraire calculé par l'IGN. */
export interface ResultatItineraire {
  km: number;
  minutes: number;
  trace: string;
}

/** Une adresse proposée par le géocodage de l'IGN. */
export interface AdresseIgn {
  libelle: string;
  lat: number;
  lon: number;
  type: string;
}

/** Points du parcours, s'ils ont tous une position (sinon undefined). */
export function pointsPositionnes(d: Pick<Deplacement, "depart" | "etapes" | "retour">, lieux: LieuxDeplacement): { lat: number; lon: number }[] | undefined {
  const res: { lat: number; lon: number }[] = [];
  for (const p of pointsParcours(d, lieux)) {
    if (p?.lat == null || p.lon == null) return undefined;
    res.push({ lat: p.lat, lon: p.lon });
  }
  return res.length >= 2 ? res : undefined;
}

/** Décode une polyline encodée (précision 5, latitude d'abord) en [lon, lat] (ordre GeoJSON). */
export function decoderPolyline(s: string): [number, number][] {
  const res: [number, number][] = [];
  let i = 0, lat = 0, lon = 0;
  while (i < s.length) {
    const valeurs: number[] = [];
    for (let k = 0; k < 2; k++) {
      let decalage = 0, v = 0, b: number;
      do {
        if (i >= s.length) return res; // tronquée : on garde ce qui est lisible
        b = s.charCodeAt(i++) - 63;
        v |= (b & 0x1f) << decalage;
        decalage += 5;
      } while (b >= 0x20);
      valeurs.push(v & 1 ? ~(v >> 1) : v >> 1);
    }
    lat += valeurs[0];
    lon += valeurs[1];
    res.push([lon / 1e5, lat / 1e5]);
  }
  return res;
}

/** Coefficient de l'estimation : la route est plus longue que le vol d'oiseau. */
export const COEF_ROUTE = 1.3;
/** « OM à demander » remonte dans Aujourd'hui ce nombre de jours avant le déplacement. */
export const JOURS_RAPPEL_OM = 15;

/** Distance à vol d'oiseau, en km (formule de haversine). */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Lieu de départ d'un déplacement, d'après les lieux d'Options (absent : non renseigné). */
export function lieuDepart(depart: DepartDeplacement, lieux: LieuxDeplacement): LieuDeplacement | undefined {
  if (depart.type === "autre") return depart.lieu;
  if (depart.type === "domicile") return lieux.domicile;
  const role = depart.roleId ? lieux.administratives?.find((x) => x.roleId === depart.roleId) : undefined;
  return role ? role.lieu : lieux.rectorat;
}

export function libelleDepart(depart: DepartDeplacement, lieux: LieuxDeplacement): string {
  if (depart.type === "autre") return depart.lieu.libelle || "Autre";
  const l = lieuDepart(depart, lieux);
  const nom = depart.type === "domicile" ? "Résidence personnelle" : "Résidence administrative";
  return l?.libelle && depart.type === "rectorat" ? l.libelle : nom;
}

/** Points du parcours dans l'ordre : départ, étapes, départ si retour. */
export function pointsParcours(d: Pick<Deplacement, "depart" | "etapes" | "retour">, lieux: LieuxDeplacement): (LieuDeplacement | undefined)[] {
  const depart = lieuDepart(d.depart, lieux);
  return [depart, ...d.etapes, ...(d.retour ? [depart] : [])];
}

/**
 * Estimation des km : vol d'oiseau entre les points successifs × COEF_ROUTE, arrondie.
 * `undefined` si un point n'a pas de position (on saisit alors les km à la main).
 */
export function estimerKm(d: Pick<Deplacement, "depart" | "etapes" | "retour">, lieux: LieuxDeplacement): number | undefined {
  const points = pointsParcours(d, lieux);
  if (points.length < 2) return undefined;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a?.lat == null || a.lon == null || b?.lat == null || b.lon == null) return undefined;
    total += distanceKm({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon });
  }
  return Math.round(total * COEF_ROUTE);
}

/** Lieu d'un établissement (copie du nom et de la position). */
export function lieuEtablissement(e: Etablissement): LieuDeplacement {
  return { uai: e.uai, libelle: `${e.nom}, ${e.commune}`, ...(e.lat != null && e.lon != null ? { lat: e.lat, lon: e.lon } : {}) };
}

/**
 * Communes de l'académie, avec une position approchée (moyenne de leurs établissements) :
 * de quoi placer un domicile ou un lieu libre sans connexion.
 */
export function communes(etablissements: Etablissement[]): Map<string, { commune: string; codePostal: string; lat: number; lon: number }> {
  const acc = new Map<string, { commune: string; codePostal: string; lat: number; lon: number; n: number }>();
  for (const e of etablissements) {
    if (e.lat == null || e.lon == null || !e.commune) continue;
    const cle = `${e.commune} (${e.codePostal.slice(0, 2)})`;
    const c = acc.get(cle) ?? { commune: e.commune, codePostal: e.codePostal, lat: 0, lon: 0, n: 0 };
    c.lat += e.lat;
    c.lon += e.lon;
    c.n++;
    acc.set(cle, c);
  }
  return new Map([...acc].map(([cle, c]) => [cle, { commune: c.commune, codePostal: c.codePostal, lat: c.lat / c.n, lon: c.lon / c.n }]));
}

/** Année scolaire d'une date AAAA-MM-JJ : « 2026-2027 » (septembre à août). */
export function anneeScolaire(jour: string): string {
  const a = Number(jour.slice(0, 4));
  const m = Number(jour.slice(5, 7));
  return m >= 9 ? `${a}-${a + 1}` : `${a - 1}-${a}`;
}

/** Ce qui reste à faire sur un déplacement, au jour `aujourdhui` (AAAA-MM-JJ). */
export function aFaire(d: Deplacement, aujourdhui: string): { om: boolean; frais: boolean } {
  const limiteOM = new Date(`${aujourdhui}T12:00`);
  limiteOM.setDate(limiteOM.getDate() + JOURS_RAPPEL_OM);
  const limite = `${limiteOM.getFullYear()}-${String(limiteOM.getMonth() + 1).padStart(2, "0")}-${String(limiteOM.getDate()).padStart(2, "0")}`;
  const fin = d.dateRetour ?? d.date;
  return {
    om: d.om === "a_demander" && d.date <= limite,
    frais: d.frais === "a_saisir" && fin < aujourdhui,
  };
}

/** Résumé du parcours : « Résidence personnelle → Collège Victor Hugo, Orléans → Résidence personnelle ». */
export function resumeParcours(d: Deplacement, lieux: LieuxDeplacement): string {
  const depart = libelleDepart(d.depart, lieux);
  return [depart, ...d.etapes.map((e) => e.libelle), ...(d.retour ? [depart] : [])].join(" → ");
}

/** Une ligne de synthèse : le déplacement, son dossier et les dossiers qu'il visite aussi. */
export interface LigneDeplacement {
  deplacement: Deplacement;
  dossierId: string;
  dossier: string;
  domaineId: string;
  /** Autres dossiers visités (Deplacement.aussi), lisibles. */
  aussi: { id: string; nom: string; domaineId: string }[];
  /** Dossier archivé : ses km comptent toujours, mais plus d'« OM à demander ». */
  archive?: boolean;
}

/** Ce qui reste à faire sur une ligne : comme `aFaire`, sans OM à demander pour un dossier archivé. */
export function aFaireLigne(l: LigneDeplacement, aujourdhui: string): { om: boolean; frais: boolean } {
  const f = aFaire(l.deplacement, aujourdhui);
  return { om: f.om && !l.archive, frais: f.frais };
}

/** Export CSV (séparateur « ; », BOM : Excel et LibreOffice ouvrent les accents). */
export function csvDeplacements(lignes: LigneDeplacement[], lieux: LieuxDeplacement, nomDomaine: (id: string) => string): string {
  const champ = (v: string | number | undefined) => {
    const s = v == null ? "" : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const entete = ["Date", "Date de retour", "Domaine", "Dossier", "Autres dossiers", "Objet", "Parcours", "Km", "Km estimés", "OM", "N° d'OM", "Frais", "Note"];
  const corps = lignes.map((l) => {
    const d = l.deplacement;
    return [
      d.date,
      d.dateRetour ?? "",
      nomDomaine(l.domaineId),
      l.dossier,
      l.aussi.map((x) => x.nom).join(", "),
      d.objet,
      resumeParcours(d, lieux),
      d.km ?? "",
      d.kmEstimes ? "oui" : "",
      labelOM(d.om),
      d.omNumero ?? "",
      labelFrais(d.frais),
      d.note ?? "",
    ].map(champ).join(";");
  });
  return "﻿" + [entete.join(";"), ...corps].join("\r\n");
}
