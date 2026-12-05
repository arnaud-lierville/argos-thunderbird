// Agendas Google (lecture seule) côté pages : vue « Agenda » de l'onglet, bloc d'Aujourd'hui,
// carte « Agendas » des Options. Le contenu des événements vient de tiers (invitations) :
// toujours affiché en texte, jamais en HTML.

import { ORIGINE_GOOGLE_AGENDA, joursCouverts, type EvenementAgenda } from "./agenda-commun";
import { envoyer, type AgendaAffiche, type VueAgenda } from "./messages";
import { PALETTE } from "./modeles";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

/** « AAAA-MM-JJ » du jour local, décalé de `n` jours. */
export function jourLocal(n = 0, depuis = new Date()): string {
  const d = new Date(depuis);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function titreJour(jour: string): string {
  const d = new Date(`${jour}T12:00`);
  const date = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  if (jour === jourLocal(0)) return `Aujourd'hui · ${date}`;
  if (jour === jourLocal(1)) return `Demain · ${date}`;
  return date.charAt(0).toUpperCase() + date.slice(1);
}

const heure = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Horaire affiché pour un jour donné (un événement sur plusieurs jours : « jusqu'à », « depuis »). */
function horaire(e: EvenementAgenda, jour: string): string {
  if (e.journee) return "Journée";
  const premier = joursCouverts(e);
  const debutLa = premier[0] === jour;
  const finLa = premier[premier.length - 1] === jour;
  if (debutLa && finLa) return `${heure(e.debut)} – ${heure(e.fin)}`;
  if (debutLa) return `dès ${heure(e.debut)}`;
  if (finLa) return `jusqu'à ${heure(e.fin)}`;
  return "Toute la journée";
}

function ligneEvenement(e: EvenementAgenda, jour: string, agenda: AgendaAffiche | undefined): HTMLLIElement {
  const li = el("li", "evenement");
  const b = el("button", "evt-ligne");
  b.type = "button";
  b.setAttribute("aria-expanded", "false");
  const pastille = el("span", "evt-pastille");
  if (agenda) pastille.style.background = agenda.couleur;
  b.append(el("span", "evt-heure", horaire(e, jour)), pastille, el("span", "evt-titre", e.titre));
  if (agenda) b.append(el("span", "evt-agenda", agenda.nom));
  const detail = el("div", "evt-detail");
  detail.hidden = true;
  const champ = (nom: string, valeur?: string) => {
    if (!valeur) return;
    const p = el("p");
    p.append(el("strong", "", `${nom} : `), document.createTextNode(valeur));
    detail.append(p);
  };
  if (!e.journee) champ("Quand", `${new Date(e.debut).toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })} – ${heure(e.fin)}`);
  champ("Lieu", e.lieu);
  champ("Organisateur", e.organisateur);
  champ("Invités", e.invites?.join(", "));
  if (e.description) detail.append(el("div", "evt-description", e.description));
  if (!detail.childElementCount) detail.append(el("p", "vide", "Pas d'autre détail."));
  b.addEventListener("click", () => {
    detail.hidden = !detail.hidden;
    b.setAttribute("aria-expanded", String(!detail.hidden));
    li.classList.toggle("deplie", !detail.hidden);
  });
  li.append(b, detail);
  return li;
}

/** Les jours de `jours` avec leurs événements (un événement de plusieurs jours sous chacun). */
function listeParJour(vue: VueAgenda, jours: string[], videParJour: boolean): HTMLElement {
  const parId = new Map(vue.agendas.map((a) => [a.id, a]));
  const parJour = new Map<string, EvenementAgenda[]>(jours.map((j) => [j, []]));
  for (const e of vue.evenements) for (const j of joursCouverts(e)) parJour.get(j)?.push(e);
  const bloc = el("div", "agenda-jours");
  for (const [jour, evts] of parJour) {
    if (!evts.length && !videParJour) continue;
    const section = el("section", "agenda-jour");
    section.append(el("h3", "", titreJour(jour)));
    if (!evts.length) section.append(el("p", "vide", "Rien de prévu."));
    else {
      // Journées entières d'abord, puis par heure.
      evts.sort((a, b) => Number(b.journee) - Number(a.journee) || a.debut.localeCompare(b.debut));
      const ul = el("ul", "evenements");
      ul.append(...evts.map((e) => ligneEvenement(e, jour, parId.get(e.agendaId))));
      section.append(ul);
    }
    bloc.append(section);
  }
  if (!bloc.childElementCount) bloc.append(el("p", "vide", "Aucun événement sur cette période."));
  return bloc;
}

function erreursAgendas(vue: VueAgenda): HTMLElement[] {
  return vue.agendas
    .filter((a) => !a.masque && a.erreur)
    .map((a) =>
      el(
        "p",
        "conv-erreur",
        `Agenda « ${a.nom} » : ${a.erreur}${a.lu ? ` (copie du ${new Date(a.lu).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} affichée)` : ""}`,
      ),
    );
}

/** Bloc d'Aujourd'hui : aujourd'hui et demain. Rempli après coup (la lecture peut prendre du temps). */
export function blocAgendaAujourdhui(ouvrirAgenda: () => void): HTMLElement {
  const bloc = el("section", "agenda-aujourdhui");
  const titre = el("h2", "", "Agenda — aujourd'hui et demain");
  const voir = el("button", "lien", "Voir l'agenda");
  voir.type = "button";
  voir.addEventListener("click", ouvrirAgenda);
  titre.append(" ", voir);
  bloc.append(titre, el("p", "vide", "Lecture des agendas…"));
  void envoyer<VueAgenda>({ type: "vueAgenda", depuis: jourLocal(0), jours: 2 })
    .then((vue) => bloc.replaceChildren(titre, ...erreursAgendas(vue), listeParJour(vue, [jourLocal(0), jourLocal(1)], true)))
    .catch((e) => {
      console.error("Argos : agenda", e);
      bloc.replaceChildren(titre, el("p", "conv-erreur", "Agendas illisibles : voir la console."));
    });
  return bloc;
}

/** Vue « Agenda » : 30 jours à partir de `depuis`, par jour. */
export async function afficherVueAgenda(
  zone: HTMLElement,
  depuis: string,
  actions: { deplacer: (depuis: string) => void; options: () => void; estAJour: () => boolean },
  forcer = false,
): Promise<void> {
  const JOURS = 30;
  const titre = el("h1", "titre-manuscrit", "Agenda");
  zone.replaceChildren(titre, el("p", "vide", "Lecture des agendas…"));
  const vue = await envoyer<VueAgenda>({ type: "vueAgenda", depuis, jours: JOURS, forcer });
  if (!actions.estAJour()) return;
  if (!vue.agendas.length) {
    const p = el("p", "vide", "Aucun agenda. Ajoutez vos agendas Google dans les Options. ");
    const b = el("button", "lien", "Options → Agendas");
    b.type = "button";
    b.addEventListener("click", actions.options);
    p.append(b);
    zone.replaceChildren(titre, p);
    return;
  }
  const debut = new Date(`${depuis}T12:00`);
  const jours = Array.from({ length: JOURS }, (_, i) => jourLocal(i, debut));
  const barre = el("div", "agenda-barre");
  const bouton = (txt: string, aide: string, action: () => void, actif = true) => {
    const b = el("button", "secondaire petit", txt);
    b.type = "button";
    b.title = aide;
    b.disabled = !actif;
    b.addEventListener("click", action);
    return b;
  };
  // Argos garde de 60 jours avant à 180 jours après aujourd'hui.
  const plusTot = jourLocal(-JOURS, debut);
  const plusTard = jourLocal(JOURS, debut);
  barre.append(
    bouton("← Plus tôt", "Les 30 jours d'avant", () => actions.deplacer(plusTot), plusTot >= jourLocal(-60)),
    bouton("Aujourd'hui", "Revenir à aujourd'hui", () => actions.deplacer(jourLocal(0)), depuis !== jourLocal(0)),
    bouton("Plus tard →", "Les 30 jours suivants", () => actions.deplacer(plusTard), plusTard < jourLocal(180)),
    bouton("Relire", "Relire les agendas chez Google maintenant", () => void afficherVueAgenda(zone, depuis, actions, true)),
  );
  const legende = el("p", "agenda-legende");
  for (const a of vue.agendas.filter((x) => !x.masque)) {
    const s = el("span", "", a.nom);
    const p = el("span", "evt-pastille");
    p.style.background = a.couleur;
    s.prepend(p);
    legende.append(s);
  }
  const lus = vue.agendas.filter((a) => !a.masque && a.lu).map((a) => a.lu!).sort();
  const note = el(
    "p",
    "aide",
    `Lecture seule. ${lus.length ? `Lu chez Google le ${new Date(lus[0]).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}` : "Pas encore lu"} ; Google peut mettre quelques heures à refléter un changement.`,
  );
  zone.replaceChildren(titre, barre, legende, ...erreursAgendas(vue), listeParJour(vue, jours, false), note);
}

/** Carte « Agendas » des Options. */
export function installerOptionsAgendas(changes: (agendas: AgendaAffiche[]) => void): void {
  const liste = document.getElementById("liste-agendas");
  const nom = document.getElementById("agenda-nom") as HTMLInputElement | null;
  const adresse = document.getElementById("agenda-adresse") as HTMLInputElement | null;
  const couleur = document.getElementById("agenda-couleur") as HTMLInputElement | null;
  const ajouter = document.getElementById("agenda-ajouter") as HTMLButtonElement | null;
  const statut = document.getElementById("statut-agendas");
  if (!liste || !nom || !adresse || !couleur || !ajouter || !statut) return;

  const dire = (t: string, erreur = false) => {
    statut.textContent = t;
    statut.classList.toggle("erreur", erreur);
  };

  const dessiner = (agendas: AgendaAffiche[]) => {
    couleur.value = PALETTE[agendas.length % PALETTE.length].couleur;
    liste.replaceChildren(
      ...agendas.map((a) => {
        const li = el("li", "agenda-option");
        const c = el("input") as HTMLInputElement;
        c.type = "color";
        c.value = a.couleur;
        c.title = "Couleur";
        c.addEventListener("change", () => void envoyer({ type: "modifierAgenda", id: a.id, couleur: c.value }).then(() => (dire("Enregistré."), charger())));
        const n = el("input") as HTMLInputElement;
        n.value = a.nom;
        n.setAttribute("aria-label", "Nom de l'agenda");
        n.addEventListener("change", () => void envoyer({ type: "modifierAgenda", id: a.id, nom: n.value }).then(() => (dire("Enregistré."), charger())));
        const voir = el("label", "case");
        const cb = el("input") as HTMLInputElement;
        cb.type = "checkbox";
        cb.checked = !a.masque;
        cb.addEventListener("change", () => void envoyer({ type: "modifierAgenda", id: a.id, masque: !cb.checked }).then(() => (dire("Enregistré."), charger())));
        voir.append(cb, " Affiché");
        const suppr = el("button", "danger petit", "Supprimer");
        suppr.type = "button";
        suppr.addEventListener("click", async () => {
          const reste = await envoyer<number>({ type: "supprimerAgenda", id: a.id });
          // Plus aucun agenda : Argos rend l'autorisation de lire Google Agenda.
          if (!reste) await messenger.permissions.remove({ origins: [ORIGINE_GOOGLE_AGENDA] }).catch(() => {});
          dire(`« ${a.nom} » supprimé.`);
          await charger();
        });
        const infos = el(
          "span",
          a.erreur ? "aide conv-erreur" : "aide",
          `${a.secret ? "Adresse secrète" : "Adresse publique"} ${a.adresseCourte}` +
            (a.erreur ? ` — ${a.erreur}` : a.lu ? ` — lu le ${new Date(a.lu).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}` : ""),
        );
        li.append(c, n, voir, suppr, infos);
        return li;
      }),
    );
    if (!agendas.length) liste.append(el("li", "vide", "Aucun agenda."));
  };

  const charger = async () => {
    const liste = await envoyer<AgendaAffiche[]>({ type: "listerAgendas" });
    dessiner(liste);
    changes(liste);
  };

  ajouter.addEventListener("click", async () => {
    dire("");
    // Demandée ici, au clic : Thunderbird n'accorde une permission qu'à la suite d'un geste.
    let accordee = false;
    try {
      accordee = await messenger.permissions.request({ origins: [ORIGINE_GOOGLE_AGENDA] });
    } catch (e) {
      console.error("Argos : permission Google Agenda", e);
    }
    if (!accordee) return dire("Sans l'autorisation de lire calendar.google.com, Argos ne peut pas afficher l'agenda.", true);
    ajouter.disabled = true;
    dire("Lecture de l'agenda…");
    try {
      const a = await envoyer<AgendaAffiche>({ type: "ajouterAgenda", nom: nom.value, url: adresse.value, couleur: couleur.value });
      nom.value = "";
      adresse.value = "";
      dire(`« ${a.nom} » ajouté.`);
      await charger();
    } catch (e) {
      dire(e instanceof Error ? e.message : String(e), true);
    } finally {
      ajouter.disabled = false;
    }
  });
  void charger();
}
