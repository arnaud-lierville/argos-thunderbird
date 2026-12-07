// Assistant : client de l'API d'Albert (arrière-plan seulement). Compatible OpenAI : GET /v1/models,
// POST /v1/chat/completions, clé en « Authorization: Bearer ». Interface interchangeable : un autre
// service compatible n'aurait qu'à changer l'adresse.
// Ne fait rien sans la permission facultative (ORIGINE_ALBERT), demandée par Options à l'activation.

import { ADRESSE_ALBERT, ORIGINE_ALBERT, type ModeleAssistant } from "./assistant-commun";

/** Certains modèles « qui réfléchissent » (deepseek, 06/12/2026) dépassaient 2 minutes. */
const DELAI_MS = 240_000;

export interface MessageAssistant {
  role: "system" | "user";
  content: string;
}

async function appeler(chemin: string, cle: string, corps?: unknown): Promise<unknown> {
  if (!(await messenger.permissions.contains({ origins: [ORIGINE_ALBERT] }))) {
    throw new Error("Argos n'a pas l'autorisation de joindre Albert (Options → Assistant : l'activer).");
  }
  if (!cle) throw new Error("Aucune clé d'API (Options → Assistant).");
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), DELAI_MS);
  let rep: Response;
  try {
    rep = await fetch(`${ADRESSE_ALBERT}${chemin}`, {
      method: corps === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${cle}`, ...(corps === undefined ? {} : { "Content-Type": "application/json" }) },
      body: corps === undefined ? undefined : JSON.stringify(corps),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: arret.signal,
    });
  } catch (e) {
    throw new Error(arret.signal.aborted ? "Albert n'a pas répondu à temps (4 minutes) : essayez un modèle plus rapide (Options → Assistant)." : "Albert ne répond pas (pas de connexion ?).");
  } finally {
    clearTimeout(minuterie);
  }
  if (rep.status === 401 || rep.status === 403) throw new Error("Clé refusée par Albert (vérifiez-la dans Options → Assistant).");
  if (rep.status === 429) throw new Error("Quota d'Albert atteint : réessayez plus tard.");
  if (!rep.ok) {
    let detail = "";
    try {
      const j = (await rep.json()) as { detail?: unknown };
      detail = typeof j.detail === "string" ? ` : ${j.detail}` : "";
    } catch {
      /* pas de détail */
    }
    throw new Error(`Albert a répondu ${rep.status}${detail.slice(0, 200)}.`);
  }
  return rep.json();
}

/** Modèles de génération de texte offerts à cette clé (n'envoie que la clé). */
export async function modelesAlbert(cle: string): Promise<ModeleAssistant[]> {
  const r = (await appeler("/v1/models", cle)) as { data?: { id: string; type?: string; max_context_length?: number | null }[] };
  return (r.data ?? [])
    .filter((m) => !m.type || m.type === "text-generation" || m.type === "image-text-to-text")
    // Modèles de lecture de documents (OCR) : pas faits pour rédiger.
    .filter((m) => !/ocr/i.test(m.id))
    .map((m) => ({ id: m.id, ...(m.max_context_length ? { contexte: m.max_context_length } : {}) }));
}

export interface Completion {
  texte: string;
  /** Jetons comptés par Albert, s'il les donne. */
  jetons?: { envoyes: number; recus: number };
}

export async function completer(cle: string, modele: string, messages: MessageAssistant[]): Promise<Completion> {
  const r = (await appeler("/v1/chat/completions", cle, { model: modele, messages, temperature: 0.2, stream: false })) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  // Certains modèles entourent tout de même leur réponse d'un bloc « ```markdown … ``` » : on le retire.
  const texte = r.choices?.[0]?.message?.content
    ?.trim()
    .replace(/^```[a-z]*[ \t]*\r?\n([\s\S]*?)\r?\n?```$/i, "$1")
    .trim();
  if (!texte) throw new Error("Albert n'a rien répondu.");
  const u = r.usage;
  return {
    texte,
    ...(u && typeof u.prompt_tokens === "number" && typeof u.completion_tokens === "number"
      ? { jetons: { envoyes: u.prompt_tokens, recus: u.completion_tokens } }
      : {}),
  };
}
