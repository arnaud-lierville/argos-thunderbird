// Messageries web (Zulip…) : consultées dans un onglet de Thunderbird, ouvert depuis l'arbre
// d'Argos ou par un bouton de la barre des espaces. Argos n'envoie rien : c'est l'onglet qui charge
// le site, comme un navigateur. Réglage local (`messageries`), hors sauvegardes.
// Commun à l'arrière-plan, aux pages et à vite.config.ts (icônes de la barre des espaces).
// Tracés repris de Lucide (https://lucide.dev), licence ISC (voir icones.ts et LICENCES-TIERS.md).

export interface Messagerie {
  id: string;
  nom: string;
  /** Adresse https du site. */
  url: string;
  /** Clé de ICONES_MESSAGERIES. */
  icone: string;
  /** Bouton dans la barre des espaces de Thunderbird. */
  barre: boolean;
}

type Trace = [string, Record<string, string>];

/** Icônes proposées (monochromes dans la barre des espaces, comme les boutons de Thunderbird). */
export const ICONES_MESSAGERIES: Record<string, { libelle: string; traces: Trace[] }> = {
  bulle: { libelle: "Bulle", traces: [["path", { d: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z" }]] },
  bulles: {
    libelle: "Discussions",
    traces: [
      ["path", { d: "M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" }],
      ["path", { d: "M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" }],
    ],
  },
  diese: {
    libelle: "Canaux",
    traces: [
      ["line", { x1: "4", x2: "20", y1: "9", y2: "9" }],
      ["line", { x1: "4", x2: "20", y1: "15", y2: "15" }],
      ["line", { x1: "10", x2: "8", y1: "3", y2: "21" }],
      ["line", { x1: "16", x2: "14", y1: "3", y2: "21" }],
    ],
  },
  personnes: {
    libelle: "Équipe",
    traces: [
      ["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" }],
      ["path", { d: "M16 3.128a4 4 0 0 1 0 7.744" }],
      ["path", { d: "M22 21v-2a4 4 0 0 0-3-3.87" }],
      ["circle", { cx: "9", cy: "7", r: "4" }],
    ],
  },
  annonce: {
    libelle: "Annonces",
    traces: [
      ["path", { d: "M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" }],
      ["path", { d: "M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14" }],
      ["path", { d: "M8 6v8" }],
    ],
  },
  ecran: {
    libelle: "Application web",
    traces: [
      ["rect", { width: "20", height: "14", x: "2", y: "3", rx: "2" }],
      ["line", { x1: "8", x2: "16", y1: "21", y2: "21" }],
      ["line", { x1: "12", x2: "12", y1: "17", y2: "21" }],
    ],
  },
};

export const ICONE_MESSAGERIE_DEFAUT = "bulles";

/** Teintes des icônes de la barre : foncée pour les thèmes clairs, claire pour les thèmes sombres. */
export const TEINTES_BARRE = { fonce: "#15141a", clair: "#fbfbfe" } as const;

/** Chemin (dans l'extension) de l'icône d'une messagerie pour la barre des espaces. */
export function cheminIconeBarre(icone: string, teinte: keyof typeof TEINTES_BARRE): string {
  const cle = icone in ICONES_MESSAGERIES ? icone : ICONE_MESSAGERIE_DEFAUT;
  return `icons/messageries/${cle}-${teinte}.svg`;
}

/** Texte SVG d'une icône (fichiers de la barre des espaces, produits au build). */
export function svgMessagerie(icone: string, couleur: string): string {
  const { traces } = ICONES_MESSAGERIES[icone] ?? ICONES_MESSAGERIES[ICONE_MESSAGERIE_DEFAUT];
  const corps = traces
    .map(([balise, attrs]) => `<${balise} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`)
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${couleur}" ` +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${corps}</svg>\n`
  );
}

/** Nom de l'espace d'une messagerie : lettres, chiffres et « _ » seulement (sinon spaces.create échoue). */
export function nomEspaceMessagerie(id: string): string {
  return `argos_web_${id.replace(/[^A-Za-z0-9_]/g, "_")}`;
}

export const PREFIXE_ESPACE_MESSAGERIE = "argos_web_";

/** Adresse acceptée : https seulement. Renvoie l'adresse normalisée, ou un message d'erreur. */
export function verifierAdresseMessagerie(brut: string): { url: string } | { erreur: string } {
  const texte = brut.trim();
  let u: URL;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(texte) ? texte : `https://${texte}`);
  } catch {
    return { erreur: "Adresse invalide." };
  }
  if (u.protocol !== "https:") return { erreur: "Seules les adresses https:// sont acceptées." };
  return { url: u.href };
}
