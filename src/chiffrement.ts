// Chiffrement des sauvegardes qui quittent Argos : sauvegarde envoyée par mail (Options → Sauvegarde,
// « M'envoyer la sauvegarde par mail… ») et fichier des réglages de cet ordinateur. Pages et arrière-plan
// (WebCrypto, CompressionStream). La phrase de passe est tapée, ou retenue sur cet ordinateur si
// l'utilisateur l'a demandé (réglage local « phraseSauvegarde ») ; perdue, la sauvegarde est illisible.
//
// Enveloppe JSON lisible (contenu, date, format, machine) + données compressées
// (gzip) puis chiffrées (AES-GCM 256, clé dérivée par PBKDF2-SHA-256). L'en-tête de l'enveloppe est
// lié au chiffré (données associées) : le modifier rend la sauvegarde illisible.

/** Ordinateur qui a fait la sauvegarde (réglage local « machineArgos »). */
export interface MachineArgos {
  id: string;
  nom: string;
}

/** Ce que l'enveloppe contient : toutes les données (export), ou les réglages de cet ordinateur. */
export type ContenuChiffre = "sauvegarde" | "reglages-ordinateur";

export interface EnveloppeChiffree {
  format: "argos-chiffre";
  version: 1;
  contenu: ContenuChiffre;
  exporteLe: string;
  /** Format des données (SCHEMA_DONNEES) de la sauvegarde. */
  schema: number;
  machine: MachineArgos;
  kdf: { algo: "PBKDF2"; hash: "SHA-256"; iterations: number; sel: string };
  chiffre: { algo: "AES-GCM"; iv: string };
  compression: "gzip";
  donnees: string;
}

/** Recommandation OWASP (2023) pour PBKDF2-HMAC-SHA256. */
const ITERATIONS = 600_000;
export const LONGUEUR_MIN_PHRASE = 10;

function versBase64(octets: Uint8Array): string {
  let s = "";
  // Par tranches : String.fromCharCode(...tout) dépasse la pile sur quelques Mo.
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}

function depuisBase64(texte: string): Uint8Array<ArrayBuffer> {
  const s = atob(texte);
  const octets = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) octets[i] = s.charCodeAt(i);
  return octets;
}

async function transformer(octets: Uint8Array<ArrayBuffer>, flux: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const sortie = new Blob([octets]).stream().pipeThrough(flux);
  return new Uint8Array(await new Response(sortie).arrayBuffer());
}

async function cle(phrase: string, sel: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(phrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: sel, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Données associées : ce que l'enveloppe montre en clair ne peut pas être changé sans casser le chiffré. */
function associees(e: Pick<EnveloppeChiffree, "contenu" | "exporteLe" | "schema" | "machine">): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(`argos-chiffre:1|${e.contenu}|${e.exporteLe}|${e.schema}|${e.machine.id}`);
}

/** Empreinte courte (SHA-256, 16 caractères hexadécimaux) : repère une sauvegarde sans rien en dire. */
export async function empreinte(texte: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte)));
  return [...h.slice(0, 8)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

/** Sauvegarde (objet JSON de l'export, ou réglages de l'ordinateur) → texte de l'enveloppe chiffrée. */
export async function chiffrerSauvegarde(
  sauvegarde: { version: number; exporteLe: string },
  phrase: string,
  machine: MachineArgos,
  contenu: ContenuChiffre = "sauvegarde",
): Promise<string> {
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const tete = { contenu, exporteLe: sauvegarde.exporteLe, schema: sauvegarde.version, machine };
  const compresse = await transformer(new TextEncoder().encode(JSON.stringify(sauvegarde)), new CompressionStream("gzip"));
  const chiffre = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: associees(tete) }, await cle(phrase, sel, ITERATIONS), compresse),
  );
  const enveloppe: EnveloppeChiffree = {
    format: "argos-chiffre",
    version: 1,
    ...tete,
    kdf: { algo: "PBKDF2", hash: "SHA-256", iterations: ITERATIONS, sel: versBase64(sel) },
    chiffre: { algo: "AES-GCM", iv: versBase64(iv) },
    compression: "gzip",
    donnees: versBase64(chiffre),
  };
  return JSON.stringify(enveloppe);
}

/** Lit l'enveloppe (sans la déchiffrer) ; null si ce n'est pas une sauvegarde chiffrée d'Argos. */
export function lireEnveloppe(texte: string): EnveloppeChiffree | null {
  try {
    const e = JSON.parse(texte) as Partial<EnveloppeChiffree>;
    if (e?.format !== "argos-chiffre") return null;
    if (e.version !== 1 || (e.contenu !== "sauvegarde" && e.contenu !== "reglages-ordinateur")) throw new Error("version");
    return e as EnveloppeChiffree;
  } catch {
    return null;
  }
}

/** Phrase de passe fausse (ou enveloppe modifiée) : AES-GCM refuse de déchiffrer. */
export class PhraseIncorrecte extends Error {
  constructor() {
    super("Phrase de passe incorrecte.");
    this.name = "PhraseIncorrecte";
  }
}

/** Enveloppe → objet de la sauvegarde (à vérifier et importer comme un fichier exporté). */
export async function dechiffrerSauvegarde(e: EnveloppeChiffree, phrase: string): Promise<unknown> {
  if (e.kdf?.algo !== "PBKDF2" || e.chiffre?.algo !== "AES-GCM" || e.compression !== "gzip") {
    throw new Error("Sauvegarde chiffrée d'un format inconnu : mettez Argos à jour.");
  }
  const k = await cle(phrase, depuisBase64(e.kdf.sel), e.kdf.iterations);
  let clair: Uint8Array<ArrayBuffer>;
  try {
    clair = new Uint8Array(
      await crypto.subtle.decrypt({ name: "AES-GCM", iv: depuisBase64(e.chiffre.iv), additionalData: associees(e) }, k, depuisBase64(e.donnees)),
    );
  } catch {
    throw new PhraseIncorrecte();
  }
  const json = new TextDecoder().decode(await transformer(clair, new DecompressionStream("gzip")));
  return JSON.parse(json);
}
