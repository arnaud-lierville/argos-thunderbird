// Éléments d'interface communs aux pages (onglet, options, popup) :
// boîtes de dialogue (à la place de alert / confirm) et info-bulles (à la place des `title` natifs).
// Le bandeau injecté dans les mails ne s'en sert pas : il vit dans le document du mail.

/** Texte avec des paragraphes séparés par une ligne vide → paragraphes HTML (texte seulement, jamais de HTML). */
function paragraphes(texte: string): HTMLParagraphElement[] {
  return texte.split(/\n{2,}/).map((bloc) => {
    const p = document.createElement("p");
    bloc.split("\n").forEach((ligne, i) => {
      if (i) p.append(document.createElement("br"));
      p.append(document.createTextNode(ligne));
    });
    return p;
  });
}

interface OptionsDialogue {
  titre?: string;
  /** Libellé du bouton principal. */
  ok?: string;
  /** Libellé du bouton d'annulation (absent : simple message). */
  annuler?: string;
  /** Action destructrice : bouton principal en rouge. */
  danger?: boolean;
  /** Contenu ajouté après le message (aperçu, tableau…). */
  contenu?: HTMLElement;
  /** Classe ajoutée à la boîte (largeur, par exemple). */
  classe?: string;
}

/** Dialogue modal ; se résout à true si l'utilisateur valide, false s'il annule (Échap compris). */
function dialogue(message: string, opts: OptionsDialogue): Promise<boolean> {
  return new Promise((resolve) => {
    const precedent = document.activeElement as HTMLElement | null;
    const dlg = document.createElement("dialog");
    dlg.className = `dialogue boite${opts.classe ? ` ${opts.classe}` : ""}`;
    const corps = document.createElement("form");
    corps.method = "dialog";
    const idTitre = `boite-titre-${Math.random().toString(36).slice(2)}`;
    if (opts.titre) {
      const h = document.createElement("h2");
      h.id = idTitre;
      h.textContent = opts.titre;
      corps.append(h);
      dlg.setAttribute("aria-labelledby", idTitre);
    }
    const texte = document.createElement("div");
    texte.className = "boite-texte";
    texte.append(...paragraphes(message));
    corps.append(texte);
    if (opts.contenu) corps.append(opts.contenu);

    const actions = document.createElement("div");
    actions.className = "actions";
    const ok = document.createElement("button");
    ok.type = "submit";
    ok.value = "ok";
    ok.className = opts.danger ? "danger" : "primaire";
    ok.textContent = opts.ok ?? "OK";
    if (opts.annuler) {
      const non = document.createElement("button");
      non.type = "submit";
      non.value = "annuler";
      non.className = "secondaire";
      non.textContent = opts.annuler;
      actions.append(non);
    }
    actions.append(ok);
    corps.append(actions);
    dlg.append(corps);

    dlg.addEventListener("close", () => {
      dlg.remove();
      precedent?.focus?.();
      resolve(dlg.returnValue === "ok");
    });
    document.body.append(dlg);
    dlg.showModal();
    // Action destructrice : le focus va sur « Annuler », pour qu'Entrée ne supprime pas par mégarde.
    const cible = opts.danger && opts.annuler ? (actions.firstElementChild as HTMLButtonElement) : ok;
    cible.focus();
  });
}

/** Message à lire (remplace alert). */
export async function alerte(message: string, titre?: string): Promise<void> {
  await dialogue(message, { titre, ok: "OK" });
}

/** Demande de confirmation (remplace confirm). */
export function confirmer(
  message: string,
  opts: { titre?: string; ok?: string; annuler?: string; danger?: boolean; contenu?: HTMLElement; classe?: string } = {},
): Promise<boolean> {
  return dialogue(message, { ok: "Confirmer", annuler: "Annuler", ...opts });
}

// ---------------------------------------------------------------------------
// Info-bulles : tout élément avec un attribut `title` (ou `data-infobulle`) en reçoit une,
// au survol (après un court délai) et au focus clavier. Le `title` est retiré pour éviter
// la bulle native en double ; le texte reste lu par les lecteurs d'écran (aria-describedby).
// ---------------------------------------------------------------------------

let bulle: HTMLDivElement | null = null;
let cibleBulle: HTMLElement | null = null;
let minuteurBulle: number | undefined;

function elementAvecInfobulle(cible: EventTarget | null): HTMLElement | null {
  if (!(cible instanceof Element)) return null;
  const el = cible.closest<HTMLElement>("[title], [data-infobulle]");
  if (!el) return null;
  // Les cartes MapLibre gèrent leurs propres bulles.
  if (el.closest(".maplibregl-map")) return null;
  if (el.hasAttribute("title")) {
    const t = el.getAttribute("title") ?? "";
    el.removeAttribute("title");
    if (t) el.dataset.infobulle = t;
  }
  return el.dataset.infobulle ? el : null;
}

function montrer(el: HTMLElement): void {
  const texte = el.dataset.infobulle;
  if (!texte) return;
  if (!bulle) {
    bulle = document.createElement("div");
    bulle.className = "infobulle";
    bulle.id = "argos-infobulle";
    bulle.setAttribute("role", "tooltip");
    document.body.append(bulle);
  }
  bulle.textContent = texte;
  bulle.hidden = false;
  cibleBulle = el;
  el.setAttribute("aria-describedby", bulle.id);

  // Sous l'élément, ou au-dessus s'il n'y a pas la place ; toujours dans la fenêtre.
  const r = el.getBoundingClientRect();
  const b = bulle.getBoundingClientRect();
  const marge = 8;
  let haut = r.bottom + 6;
  if (haut + b.height > window.innerHeight - marge) haut = r.top - b.height - 6;
  let gauche = r.left + r.width / 2 - b.width / 2;
  gauche = Math.max(marge, Math.min(gauche, window.innerWidth - b.width - marge));
  bulle.style.top = `${Math.max(marge, haut)}px`;
  bulle.style.left = `${gauche}px`;
}

function cacher(): void {
  clearTimeout(minuteurBulle);
  if (bulle) bulle.hidden = true;
  if (cibleBulle) cibleBulle.removeAttribute("aria-describedby");
  cibleBulle = null;
}

/** À appeler une fois par page. */
export function installerInfobulles(): void {
  document.addEventListener("pointerover", (ev) => {
    const el = elementAvecInfobulle(ev.target);
    if (el === cibleBulle) return;
    cacher();
    if (!el) return;
    minuteurBulle = window.setTimeout(() => montrer(el), 450);
  });
  document.addEventListener("pointerout", (ev) => {
    const vers = (ev as PointerEvent).relatedTarget;
    if (cibleBulle && vers instanceof Node && cibleBulle.contains(vers)) return;
    if (!cibleBulle && !minuteurBulle) return;
    cacher();
  });
  document.addEventListener("focusin", (ev) => {
    const el = elementAvecInfobulle(ev.target);
    cacher();
    // Au clavier seulement (pas au clic de souris, qui donne aussi le focus).
    if (el && el.matches(":focus-visible")) montrer(el);
  });
  document.addEventListener("focusout", cacher);
  document.addEventListener("pointerdown", cacher);
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") cacher();
  });
  window.addEventListener("scroll", cacher, true);
}

/**
 * Fenêtres (`<dialog>` modales) déplaçables : on les saisit par leur titre (`h2`) ou par leur bord.
 * Elles restent dans l'écran ; un double-clic sur le titre, ou une nouvelle ouverture, les recentre.
 * Posé une fois pour toute la page (y compris les fenêtres créées plus tard).
 */
export function installerDialoguesDeplacables(): void {
  const recentrer = (dlg: HTMLDialogElement) => {
    if (dlg.dataset.deplace === undefined) return;
    for (const p of ["margin", "left", "top", "right", "bottom"]) dlg.style.removeProperty(p);
    delete dlg.dataset.deplace;
  };
  /** La fenêtre modale dont on saisit le titre ou le bord, sinon rien (champs, boutons, liens exclus). */
  const poignee = (cible: EventTarget | null): HTMLDialogElement | null => {
    if (!(cible instanceof Element)) return null;
    const dlg = cible.closest("dialog");
    if (!dlg?.open || !dlg.matches(":modal")) return null;
    if (cible === dlg) return dlg;
    const titre = cible.closest("h2");
    if (!titre || !dlg.contains(titre) || cible.closest("button, a, input, select, textarea, label")) return null;
    return dlg;
  };

  document.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const dlg = poignee(ev.target);
    if (!dlg) return;
    const r = dlg.getBoundingClientRect();
    const dx = ev.clientX - r.left;
    const dy = ev.clientY - r.top;
    ev.preventDefault(); // pas de sélection de texte pendant le glissement
    dlg.setPointerCapture(ev.pointerId);
    const bouger = (e: PointerEvent) => {
      const gauche = Math.min(Math.max(0, e.clientX - dx), Math.max(0, window.innerWidth - r.width));
      const haut = Math.min(Math.max(0, e.clientY - dy), Math.max(0, window.innerHeight - r.height));
      dlg.dataset.deplace = "";
      // right / bottom à auto : sinon la fenêtre (position fixe) s'étire jusqu'au bord.
      Object.assign(dlg.style, { margin: "0", left: `${gauche}px`, top: `${haut}px`, right: "auto", bottom: "auto" });
    };
    const lacher = () => {
      dlg.removeEventListener("pointermove", bouger);
      dlg.removeEventListener("pointerup", lacher);
      dlg.removeEventListener("pointercancel", lacher);
    };
    dlg.addEventListener("pointermove", bouger);
    dlg.addEventListener("pointerup", lacher);
    dlg.addEventListener("pointercancel", lacher);
  });
  document.addEventListener("dblclick", (ev) => {
    const dlg = poignee(ev.target);
    if (dlg) recentrer(dlg);
  });
  // « close » ne remonte pas : écouté en phase de capture. Rouverte, la fenêtre est au centre.
  document.addEventListener("close", (ev) => ev.target instanceof HTMLDialogElement && recentrer(ev.target), true);
}
