// Stockage (carte d'Options) et vue « Statistiques » : tout est calculé sur cet ordinateur
// (background.ts, section « Stockage et statistiques »). Graphiques : barres HTML, une teinte
// (l'accent du thème), un graphique par mesure, infobulle par barre, chiffres en tableau.

import { messageErreur } from "./retours";
import { envoyer, type EtatStockage, type PeriodeStatistiques, type Statistiques } from "./messages";
import type { Domaine } from "./types";
import { marqueDomaine } from "./icones-domaines";
import { SORTES_SUGGESTION } from "./apprentissage";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

export function taille(o: number): string {
  if (o < 1024) return `${o} o`;
  if (o < 1024 * 1024) return `${(o / 1024).toFixed(o < 10240 ? 1 : 0).replace(".", ",")} Ko`;
  return `${(o / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const nombre = (n: number) => n.toLocaleString("fr-FR");

// ---------------------------------------------------------------------------
// Options → Stockage
// ---------------------------------------------------------------------------

export function installerOptionsStockage(actions: { statistiques: () => void; confirmer: (message: string, titre: string) => Promise<boolean> }): void {
  const zone = document.getElementById("zone-stockage");
  const voir = document.getElementById("voir-statistiques");
  if (!zone) return;
  voir?.addEventListener("click", actions.statistiques);

  const dessiner = async (etat: EtatStockage) => {
    // Total vu par Thunderbird (toute la base, fichier compris) ; peut manquer.
    const estimation = await navigator.storage?.estimate?.().catch(() => undefined);
    const total = estimation?.usage || undefined;
    const tete = el("p", "stockage-total");
    tete.append(
      el("strong", "", total !== undefined ? taille(total) : taille(etat.stores.reduce((n, s) => n + s.taille, 0))),
      document.createTextNode(total !== undefined ? " occupés par Argos dans Thunderbird." : " de données (estimation)."),
    );

    const table = el("table", "table-stockage");
    const corps = el("tbody");
    const max = Math.max(...etat.stores.map((s) => s.taille), 1);
    for (const s of [...etat.stores].sort((a, b) => b.taille - a.taille)) {
      const tr = el("tr");
      const jauge = el("span", "jauge");
      jauge.style.setProperty("--part", String(s.taille / max));
      const cJauge = el("td", "col-jauge");
      cJauge.append(jauge);
      tr.append(el("th", "", s.libelle), el("td", "nombre", nombre(s.nombre)), el("td", "nombre", taille(s.taille)), cJauge);
      corps.append(tr);
    }
    const tete2 = el("thead");
    const trh = el("tr");
    trh.append(el("th", "", "Données"), el("th", "nombre", "Éléments"), el("th", "nombre", "Taille"), el("th", "col-jauge"));
    tete2.append(trh);
    table.append(tete2, corps);

    const details = el("details", "aide-options");
    details.append(el("summary", "", "Réglages les plus lourds, copies automatiques"));
    const ulR = el("ul");
    for (const r of etat.reglages) ulR.append(el("li", "", `${r.libelle} : ${taille(r.taille)}`));
    const ulC = el("ul");
    for (const c of etat.copies) ulC.append(el("li", "", `${date(c.le)} — ${c.raison} (Argos ${c.versionArgos}) : ${taille(c.taille)}`));
    details.append(el("p", "", "Réglages :"), ulR, el("p", "", `Copies automatiques (${etat.copies.length}, 5 au plus) :`), ulC);

    const infos = el("p", "aide");
    infos.textContent = [
      etat.installeLe ? `Premier lancement : ${date(etat.installeLe)}` : "",
      `dernière sauvegarde exportée : ${etat.derniereSauvegarde ? date(etat.derniereSauvegarde) : "jamais"}`,
      etat.etablissementsMajLe ? `établissements mis à jour le ${date(etat.etablissementsMajLe)}` : "",
      `format des données : ${etat.schema}`,
    ]
      .filter(Boolean)
      .join(" · ");

    // Ménage : chaque action est confirmée.
    const menage = el("div", "boutons menage");
    const action = (libelle: string, quoi: number, texteQuoi: string, confirmation: string, a: "cacheAgendas" | "anciennesCopies" | "ecartes") => {
      const b = el("button", "secondaire petit", `${libelle}${quoi ? ` (${texteQuoi})` : ""}`);
      b.type = "button";
      b.disabled = !quoi;
      b.addEventListener("click", async () => {
        if (!(await actions.confirmer(confirmation, libelle))) return;
        b.disabled = true;
        await dessiner(await envoyer<EtatStockage>({ type: "menageStockage", action: a }));
      });
      menage.append(b);
    };
    action(
      "Vider la copie des agendas",
      etat.menage.cacheAgendas > 2 ? etat.menage.cacheAgendas : 0,
      taille(etat.menage.cacheAgendas),
      "La copie des agendas Google sera relue chez Google à la prochaine ouverture de l'Agenda ou d'Aujourd'hui. Vos agendas et vos rendez-vous rattachés ne changent pas.",
      "cacheAgendas",
    );
    action(
      "Supprimer les anciennes copies",
      etat.menage.anciennesCopies,
      taille(etat.menage.anciennesCopies),
      "Les copies automatiques sauf la plus récente seront supprimées : vous ne pourrez plus revenir à ces états-là. Pensez à exporter une sauvegarde avant.",
      "anciennesCopies",
    );
    action(
      "Oublier les mails écartés",
      etat.menage.ecartes,
      `${etat.menage.ecartes}`,
      "Les mails écartés d'« À classer » y reviennent s'ils sont encore récents, et les suggestions refusées « pas pour ce fil » pourront être reproposées. Vos choix « ne plus proposer ce dossier d'après … » sont gardés.",
      "ecartes",
    );
    zone.replaceChildren(
      tete,
      table,
      details,
      infos,
      menage,
      el("p", "aide", "Après un ménage, Thunderbird peut mettre un moment à réduire la taille du fichier."),
    );
  };
  zone.replaceChildren(el("p", "vide", "Calcul…"));
  void envoyer<EtatStockage>({ type: "etatStockage" })
    .then(dessiner)
    .catch((e) => {
      console.error("Argos : stockage", e);
      zone.replaceChildren(messageErreur("Calcul impossible.", e));
    });
}

// ---------------------------------------------------------------------------
// Vue « Statistiques »
// ---------------------------------------------------------------------------

function tuile(valeur: string, libelle: string, detail = ""): HTMLElement {
  const t = el("div", "tuile-stat");
  t.append(el("strong", "", valeur), el("span", "", libelle));
  if (detail) t.append(el("span", "aide", detail));
  return t;
}

const jourMois = (jour: string) => new Date(`${jour}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(/^1 /, "1er ");
const moisAn = (jour: string) => new Date(`${jour}T12:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const moisCourt = (jour: string) => new Date(`${jour}T12:00`).toLocaleDateString("fr-FR", { month: "short" });

type Tranche = Statistiques["tranches"][number];

/** Libellés d'une tranche : infobulle, axe, tableau. */
function libelles(s: Statistiques) {
  const semaine = s.pas === "semaine";
  return {
    bulle: (t: Tranche) => (semaine ? `Semaine du ${jourMois(t.debut)}` : moisAn(t.debut).replace(/^./, (c) => c.toUpperCase())),
    axe: (t: Tranche, i: number, n: number) => (semaine ? (n <= 4 || i % 4 === 0 || i === n - 1 ? jourMois(t.debut) : "") : moisCourt(t.debut)),
    colonne: semaine ? "Semaine du" : "Mois",
    ligne: (t: Tranche) => (semaine ? jourMois(t.debut) : moisAn(t.debut)),
    periode: s.periode === "annee" ? `depuis le ${jourMois(s.debut)}` : `en ${s.tranches.length} semaines`,
  };
}

/** Barres d'une mesure sur la période (une teinte, infobulle par barre). */
function barres(s: Statistiques, titre: string, valeur: (t: Tranche) => number, unite = ""): HTMLElement {
  const l = libelles(s);
  const valeurs = s.tranches.map((t) => ({ t, n: valeur(t) }));
  const bloc = el("figure", "graphe-semaines");
  const max = Math.max(...valeurs.map((v) => v.n), 1);
  const total = valeurs.reduce((a, v) => a + v.n, 0);
  const legende = el("figcaption");
  legende.append(el("strong", "", titre), el("span", "aide", ` · ${nombre(total)}${unite} ${l.periode}`));
  const zone = el("div", "graphe-zone");
  zone.setAttribute("role", "img");
  zone.setAttribute("aria-label", `${titre} : ${valeurs.map((v) => `${l.bulle(v.t)}, ${v.n}${unite}`).join(" ; ")}`);
  zone.append(el("span", "graphe-max", nombre(max)));
  const bulle = el("div", "graphe-bulle");
  bulle.hidden = true;
  for (const v of valeurs) {
    const colonne = el("div", "graphe-colonne");
    const barre = el("div", v.n ? "graphe-barre" : "graphe-barre vide");
    barre.style.setProperty("--h", String(v.n / max));
    colonne.append(barre);
    // Zone de survol : toute la colonne, plus large que la barre.
    colonne.addEventListener("mouseenter", () => {
      bulle.textContent = `${l.bulle(v.t)} : ${nombre(v.n)}${unite}`;
      bulle.hidden = false;
      bulle.style.left = `${colonne.offsetLeft + colonne.offsetWidth / 2}px`;
      colonne.classList.add("survol");
    });
    colonne.addEventListener("mouseleave", () => {
      bulle.hidden = true;
      colonne.classList.remove("survol");
    });
    zone.append(colonne);
  }
  zone.append(bulle);
  const axe = el("div", "graphe-axe");
  for (const [i, v] of valeurs.entries()) axe.append(el("span", "", l.axe(v.t, i, valeurs.length)));
  bloc.append(legende, zone, axe);
  return bloc;
}

const CLE_DOMAINES_OUVERT = "argos.statsDomainesOuvert";
const CLE_PERIODE = "argos.statsPeriode";
const CLE_DOMAINE = "argos.statsDomaine";

export async function afficherStatistiques(
  zone: HTMLElement,
  actions: { ouvrirDossier: (id: string) => void; estAJour: () => boolean },
): Promise<void> {
  const periodeRetenue = localStorage.getItem(CLE_PERIODE);
  const periode: PeriodeStatistiques = periodeRetenue === "4s" || periodeRetenue === "annee" ? periodeRetenue : "12s";
  // Premier affichage : « Calcul… » ; changement de période ou de domaine : l'ancien contenu reste jusque-là.
  if (!zone.querySelector(".choix-stats")) zone.replaceChildren(el("h1", "", "Statistiques"), el("p", "vide", "Calcul…"));
  const s = await envoyer<Statistiques>({ type: "statistiques", periode, domaineId: localStorage.getItem(CLE_DOMAINE) ?? "" });
  if (!actions.estAJour()) return;
  const redessiner = () => void afficherStatistiques(zone, actions);
  const l = libelles(s);
  const enPeriode = s.periode === "annee" ? "depuis la rentrée" : `en ${s.tranches.length} semaines`;

  // Période et domaine : retenus ; toute la vue les suit.
  const choix = el("div", "choix-stats");
  const segments = el("div", "segments");
  segments.setAttribute("role", "group");
  segments.setAttribute("aria-label", "Période");
  for (const [id, libelle] of [["4s", "4 semaines"], ["12s", "12 semaines"], ["annee", "Depuis la rentrée"]] as const) {
    const b = el("button", id === s.periode ? "segment actif" : "segment", libelle);
    b.type = "button";
    b.setAttribute("aria-pressed", String(id === s.periode));
    b.addEventListener("click", () => {
      localStorage.setItem(CLE_PERIODE, id);
      redessiner();
    });
    segments.append(b);
  }
  choix.append(segments);
  if (s.tousDomaines.length > 1) {
    const puces = el("div", "cl-puces puces-domaines");
    puces.setAttribute("role", "group");
    puces.setAttribute("aria-label", "Domaine");
    const puce = (id: string, libelle: string, dom?: Domaine) => {
      const b = el("button", s.domaineId === id ? "filtre actif" : "filtre");
      b.type = "button";
      b.setAttribute("aria-pressed", String(s.domaineId === id));
      if (dom) b.append(marqueDomaine(dom));
      b.append(el("span", "", libelle));
      // Second clic sur le domaine choisi : tous les domaines.
      b.addEventListener("click", () => {
        localStorage.setItem(CLE_DOMAINE, id === s.domaineId ? "" : id);
        redessiner();
      });
      puces.append(b);
    };
    puce("", "Tous les domaines");
    for (const d of s.tousDomaines) puce(d.id, d.nom, d);
    choix.append(puces);
  }

  const ensemble = el("div", "tuiles-stats");
  ensemble.append(
    tuile(nombre(s.dossiers.actif + s.dossiers.veille), "dossiers ouverts", `${s.dossiers.actif} actifs · ${s.dossiers.veille} en veille · ${s.dossiers.clos} clos · ${s.dossiers.archive} archivés`),
    tuile(nombre(s.conversationsSuivies), "conversations suivies", `${s.conversations.a_traiter} à traiter · ${s.conversations.en_attente} en attente · ${s.conversations.pour_info} pour info · ${s.conversations.fait} faites`),
    tuile(nombre(s.taches.aFaire), "tâches à faire", `${s.taches.enRetard} en retard · ${s.taches.faites} faites ${enPeriode}`),
    tuile(nombre(s.echeances.faites), `échéances faites ${enPeriode}`, `${s.echeances.aVenir} à venir dans les ${s.echeances.delai} jours · ${s.echeances.depassees} dépassée${s.echeances.depassees > 1 ? "s" : ""}`),
    ...(s.deplacements ? [tuile(`${nombre(s.deplacements.km)} km`, `parcourus ${enPeriode}`, `${s.deplacements.nombre} déplacement${s.deplacements.nombre > 1 ? "s" : ""}`)] : []),
    tuile(nombre(s.rendezVous), "rendez-vous rattachés"),
    // L'annuaire est commun à tous les domaines.
    ...(s.domaineId ? [] : [tuile(nombre(s.contacts), "personnes dans l'annuaire")]),
  );

  // Par domaine : repliée par défaut ; l'état choisi est retenu. Inutile pour un seul domaine.
  const table = el("table", "table-stats");
  const th = el("tr");
  for (const [t, c] of [["Domaine", ""], ["Dossiers", "nombre"], ["À traiter", "nombre"], ["En attente", "nombre"], ["Tâches", "nombre"]] as const) th.append(el("th", c, t));
  const thead = el("thead");
  thead.append(th);
  const tbody = el("tbody");
  for (const d of s.domaines) {
    const tr = el("tr");
    const nom = el("th");
    nom.append(marqueDomaine(d.domaine, 12), document.createTextNode(` ${d.domaine.nom}`));
    tr.append(nom, el("td", "nombre", nombre(d.dossiers)), el("td", "nombre", nombre(d.aTraiter)), el("td", "nombre", nombre(d.enAttente)), el("td", "nombre", nombre(d.taches)));
    tbody.append(tr);
  }
  table.append(thead, tbody);
  const parDomaine = el("details", "repli stats-domaines");
  parDomaine.open = localStorage.getItem(CLE_DOMAINES_OUVERT) === "1";
  parDomaine.addEventListener("toggle", () => localStorage.setItem(CLE_DOMAINES_OUVERT, parDomaine.open ? "1" : "0"));
  const resume = el("summary");
  resume.append(el("h2", "", `Par domaine (${s.domaines.length})`));
  parDomaine.append(resume, table);

  // Activité : un graphique par mesure (même échelle de temps), chiffres en tableau.
  const graphes = el("div", "graphes-semaines");
  graphes.append(
    barres(s, "Conversations classées", (t) => t.classees),
    barres(s, "Conversations passées à Fait", (t) => t.faites),
    barres(s, "Tâches faites", (t) => t.tachesFaites),
    barres(s, "Échéances faites", (t) => t.echeancesFaites),
    ...(s.deplacements ? [barres(s, "Kilomètres parcourus", (t) => t.km, " km")] : []),
  );
  const chiffres = el("details", "aide-options");
  chiffres.append(el("summary", "", "Voir les chiffres"));
  const tc = el("table", "table-stats");
  const tch = el("tr");
  const colonnes = [l.colonne, "Classées", "Passées à Fait", "Tâches faites", "Échéances faites", ...(s.deplacements ? ["Déplacements", "Km"] : [])];
  for (const t of colonnes) tch.append(el("th", t === l.colonne ? "" : "nombre", t));
  const tcb = el("tbody");
  for (const t of [...s.tranches].reverse()) {
    const tr = el("tr");
    tr.append(el("th", "", l.ligne(t)));
    for (const n of [t.classees, t.faites, t.tachesFaites, t.echeancesFaites, ...(s.deplacements ? [t.deplacements, t.km] : [])]) tr.append(el("td", "nombre", nombre(n)));
    tcb.append(tr);
  }
  const tchead = el("thead");
  tchead.append(tch);
  tc.append(tchead, tcb);
  chiffres.append(tc);
  const noteActivite = el(
    "p",
    "aide",
    "Classées : d'après le journal des classements" +
      (s.debut < s.journalDepuis ? `, qui ne remonte qu'au ${jourMois(s.journalDepuis)} (90 jours)` : " (90 jours)") +
      ". Passées à Fait : seulement les conversations encore à Fait, à la date de leur passage (un retour à un autre état efface la trace). " +
      "Échéances faites : au jour où « Faite » a été cliqué (la dernière de chaque champ)." +
      (s.deplacements ? " Kilomètres : à la date du déplacement, dossiers archivés compris." : ""),
  );

  // Classement automatique.
  const c = s.classement;
  const classes = c.aLaMain + c.parRegle;
  const suivies = c.suggestions.reduce((a, x) => a + x.acceptees, 0);
  const proposees = c.suggestions.reduce((a, x) => a + x.proposees, 0);
  const tuilesClassement = el("div", "tuiles-stats");
  tuilesClassement.append(
    tuile(nombre(classes), `classements ${enPeriode}`, `${c.aLaMain} à la main · ${c.parRegle} par une règle`),
    tuile(proposees ? `${Math.round((suivies / proposees) * 100)} %` : "—", "suggestions suivies", `${suivies} sur ${proposees} proposées`),
    tuile(nombre(c.corrections), "corrections", "rattachement retiré ou déplacé dans les 7 jours"),
    tuile(nombre(c.regles.actives), "règles actives", `${c.regles.automatiques} automatiques · ${c.regles.enPause} en pause · ${c.regles.total} en tout`),
  );
  const parSorte = el("ul", "stats-sortes");
  for (const x of c.suggestions.filter((x) => x.proposees)) {
    const nom = SORTES_SUGGESTION.find((y) => y.id === x.sorte)?.libelle ?? x.sorte;
    parSorte.append(el("li", "", `${nom} : ${x.acceptees} suivies sur ${x.proposees}${x.refusees ? `, ${x.refusees} refusées` : ""}`));
  }

  // Délais.
  const d = s.delais;
  const jours = (n: number | null) => (n === null ? "—" : `${n.toFixed(1).replace(".", ",")} j`);
  const tuilesDelais = el("div", "tuiles-stats");
  tuilesDelais.append(
    tuile(jours(d.reponseMediane), "délai de réponse médian", d.echantillon ? `moyenne ${jours(d.reponseMoyenne)} · ${d.echantillon} réponses reçues ${enPeriode}` : `pas de réponse mesurée ${enPeriode}`),
  );
  const attentes = el("ul", "stats-attentes");
  for (const a of d.attentes) {
    const li = el("li");
    const b = el("button", "lien", a.dossier);
    b.type = "button";
    b.prepend(marqueDomaine(a.domaine, 12));
    b.addEventListener("click", () => actions.ouvrirDossier(a.dossierId));
    const depuis = Math.floor((Date.now() - new Date(a.depuis).getTime()) / 86400000);
    li.append(el("strong", "", `${depuis} j`), document.createTextNode(` — ${a.sujet || "(sans objet)"} — `), b);
    attentes.append(li);
  }

  const titreActivite = s.periode === "annee" ? "Activité — depuis la rentrée, par mois" : `Activité — ${s.tranches.length} dernières semaines`;
  zone.replaceChildren(
    el("h1", "", "Statistiques"),
    el("p", "aide", "Calculées sur cet ordinateur, à partir des données d'Argos ; rien n'est envoyé. Les états (dossiers, conversations, tâches à faire) sont ceux d'aujourd'hui ; le reste porte sur la période choisie."),
    choix,
    ensemble,
    ...(s.domaineId ? [] : [parDomaine]),
    el("h2", "", titreActivite),
    graphes,
    noteActivite,
    chiffres,
    el("h2", "", "Classement"),
    tuilesClassement,
    ...(parSorte.childElementCount ? [parSorte] : []),
    el("h2", "", "Délais"),
    tuilesDelais,
    el("p", "aide", "Délai entre le passage « En attente » et la réponse reçue, mesuré par le suivi automatique (depuis la version 1.1)."),
    ...(d.attentes.length ? [el("h3", "", "Les plus longues attentes en cours"), attentes] : []),
  );
}
