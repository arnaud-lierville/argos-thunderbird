// « Un problème, une idée ? » : signaler un bug ou proposer une fonction, sur GitHub ou par mail.
// Un court diagnostic (versions, système, apparence, nombres de domaines et de dossiers : jamais de
// contenu) est montré à l'utilisateur, qui le copie ou l'envoie lui-même : rien ne part tout seul.
// Le ticket GitHub s'ouvre dans le navigateur, pré-rempli (modèles .github/ISSUE_TEMPLATE/*.yml).

import { envoyer, type DomainesEtDossiers } from "./messages";

/** Dépôt public (tickets) et adresse de contact : à un seul endroit. */
export const DEPOT = "arnaud-lierville/argos-thunderbird";
export const CONTACT = "argos.feedback@proton.me";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

const SYSTEMES: Record<string, string> = { mac: "macOS", win: "Windows", linux: "Linux" };
const APPARENCES: Record<string, string> = { native: "Native Thunderbird", dsfr: "Inspirée du DSFR", moderne: "Application moderne", croquis: "Croquis" };

/** Diagnostic sans contenu : à joindre à un signalement. */
export async function diagnostic(): Promise<string> {
  const manifest = messenger.runtime.getManifest() as { version: string };
  const tb = await Promise.resolve(messenger.runtime.getBrowserInfo?.()).catch(() => null);
  const os = await Promise.resolve(messenger.runtime.getPlatformInfo?.()).catch(() => null);
  const d = await envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }).catch(() => null);
  const theme = document.documentElement.dataset.theme ?? "native";
  const generaux = new Set(d?.domaines.map((x) => x.dossierGeneralId));
  return [
    `Argos : ${manifest.version}${messenger.runtime.id === "argos@arnaud.local" ? "" : " (développement)"}`,
    `Thunderbird : ${tb?.version ?? "?"}`,
    `Système : ${os ? (SYSTEMES[os.os] ?? os.os) : "?"}`,
    `Apparence : ${APPARENCES[theme] ?? theme}`,
    d ? `Domaines : ${d.domaines.length} · dossiers : ${d.dossiers.filter((x) => !generaux.has(x.id)).length}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Trame du message (mail, ticket sans modèle). */
export function trame(modele: "bug" | "idee", diag: string): string {
  const questions =
    modele === "bug"
      ? ["Ce que j'ai fait :", "Ce que j'attendais :", "Ce qui s'est passé :"]
      : ["Ce que je voudrais faire :", "Comment je fais aujourd'hui :"];
  return `${questions.join("\n\n\n")}\n\n\n-- Diagnostic (Argos) --\n${diag}\n`;
}

/**
 * Page « nouveau ticket » de GitHub, pré-remplie. Avec le modèle (.github/ISSUE_TEMPLATE/*.yml en
 * ligne) : champs `title` et `diagnostic`. Sans modèle trouvé, GitHub prend `title` et `body`.
 */
function lienTicket(modele: "bug" | "idee", diag: string): string {
  const p = new URLSearchParams({
    template: `${modele}.yml`,
    title: modele === "bug" ? "[Problème] " : "[Idée] ",
    diagnostic: diag,
    body: trame(modele, diag),
  });
  return `https://github.com/${DEPOT}/issues/new?${p}`;
}

async function copier(texte: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch {
    return false;
  }
}

/** Carte « Un problème, une idée ? » d'Options. */
export function installerOptionsRetours(annoncer: (message: string) => void): void {
  const zone = document.getElementById("zone-retours");
  if (!zone) return;
  // Bloc de texte, pas une zone de saisie (elle invitait à taper).
  const texte = el("pre", "diagnostic");
  texte.setAttribute("aria-label", "Diagnostic joint");
  texte.textContent = "…";
  let diag = "";
  void diagnostic().then((d) => (texte.textContent = diag = d));

  /** Sur GitHub : ticket pré-rempli dans le navigateur (compte GitHub nécessaire). */
  const surGithub = (modele: "bug" | "idee") => async () => {
    await envoyer({ type: "ouvrirDansNavigateur", url: lienTicket(modele, diag || (await diagnostic())) });
  };

  /**
   * Par mail : fenêtre de rédaction de Thunderbird pré-remplie (compose.beginNew, sans permission
   * « compose ») ; c'est l'utilisateur qui envoie. Sinon : lien mailto vers le client mail du système.
   */
  const parMail = (modele: "bug" | "idee") => async () => {
    const d = diag || (await diagnostic());
    const objet = modele === "bug" ? "[Argos] Problème : " : "[Argos] Idée : ";
    const corps = `Bonjour,\n\n${trame(modele, d)}`;
    try {
      await messenger.compose.beginNew({ to: [CONTACT], subject: objet, plainTextBody: corps, isPlainText: true });
    } catch (e) {
      console.warn("Argos : fenêtre de rédaction non ouverte, repli sur mailto", e);
      const url = `mailto:${CONTACT}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(corps)}`;
      await envoyer({ type: "ouvrirDansNavigateur", url });
    }
  };

  const bouton = (libelle: string, titre: string, action: () => Promise<void>) => {
    const b = el("button", "secondaire petit", libelle);
    b.type = "button";
    b.title = titre;
    b.addEventListener("click", () => void action().catch((e) => console.error("Argos : retour", e)));
    return b;
  };
  const TITRE_GITHUB = "Ouvre GitHub dans le navigateur, avec le diagnostic : vous relisez et publiez (compte GitHub nécessaire ; le ticket est public)";
  const TITRE_MAIL = `Ouvre dans Thunderbird un mail pré-rempli pour ${CONTACT} (objet, trame, diagnostic) : vous complétez et envoyez`;
  const lignes = el("div", "retours-lignes");
  for (const [modele, libelle, aide] of [
    ["bug", "Un problème", "quelque chose ne marche pas comme prévu"],
    ["idee", "Une idée", "une fonction qui manque, une amélioration"],
  ] as const) {
    const l = el("div", "retours-ligne");
    const t = el("span", "retours-titre");
    t.append(el("strong", "", libelle), el("span", "aide", ` — ${aide}`));
    l.append(t, bouton("Sur GitHub", TITRE_GITHUB, surGithub(modele)), bouton("Par mail…", TITRE_MAIL, parMail(modele)));
    lignes.append(l);
  }

  const adresse = el("button", "lien", CONTACT);
  adresse.type = "button";
  adresse.title = "Copier l'adresse";
  adresse.addEventListener("click", async () => {
    if (await copier(CONTACT)) annoncer("Adresse copiée.");
  });
  const note = el("p", "aide");
  note.append(
    document.createTextNode("Par mail : sans compte GitHub, à "),
    adresse,
    document.createTextNode(". Le diagnostic ci-dessous est joint dans les deux cas ; il ne contient ni mails, ni noms, ni adresses. Rien n'est envoyé sans vous."),
  );
  zone.replaceChildren(
    el("p", "", "Décrivez ce que vous avez fait, ce que vous attendiez et ce qui s'est passé ; une capture d'écran aide beaucoup."),
    lignes,
    note,
    texte,
  );
}
