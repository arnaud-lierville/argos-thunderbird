// Vue « Depuis Thunderbird » de l'onglet (1.7) : choisir des dossiers de Thunderbird, voir où Argos
// propose de ranger leurs fils (dossier existant, nouveau, ou « à attribuer plus tard »), puis les
// rattacher. Les associations restent (suivi continu) ; la carte d'Options les liste.
// Calculs dans dossiers-thunderbird.ts, lecture de Thunderbird dans background.ts.

import { envoyer, type Avis, type DomainesEtDossiers } from "./messages";
import type { AnalyseTb, BilanImportTb, CibleTb, ChoixTb, CompteTb, CorrespondanceAffichee, LigneAnalyseTb } from "./dossiers-thunderbird";
import { JOURS_FAIT_IMPORT, MOIS_IMPORT_DEFAUT } from "./dossiers-thunderbird";
import { messageErreur } from "./retours";
import { toast } from "./toast";
import { confirmer } from "./ui";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

function bouton(cls: string, txt: string): HTMLButtonElement {
  const b = el("button", cls, txt);
  b.type = "button";
  return b;
}

const pluriel = (n: number, mot: string, pl = `${mot}s`) => `${n.toLocaleString("fr-FR")} ${n > 1 ? pl : mot}`;

function garderEveille(): () => void {
  const garde = setInterval(() => void envoyer({ type: "garderEveille" }).catch(() => {}), 10_000);
  return () => clearInterval(garde);
}

/** « AAAA-MM-JJ » local, `mois` mois en arrière. */
function ilYa(mois: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - mois);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// État de la vue, gardé d'un affichage à l'autre (retour sur l'onglet, autre vue puis retour).
let comptes: CompteTb[] | null = null;
const coches = new Set<string>();
let depuis = ilYa(MOIS_IMPORT_DEFAUT);
let analyse: AnalyseTb | null = null;
/** Par dossier Thunderbird : coché, cible, nom d'un nouveau dossier. */
const choix = new Map<string, { coche: boolean; cible: CibleTb }>();
let occupe = false;

/** Ligne d'avancement de l'analyse ou de l'import en cours (mise à jour par les avis). */
let ligneProgression: HTMLElement | null = null;
messenger.runtime.onMessage.addListener((m: Avis) => {
  if (m?.type === "avis:progressionTb" && ligneProgression?.isConnected) {
    const quoi = m.etape === "analyse" ? "Lecture des mails" : "Rattachement des fils";
    ligneProgression.textContent = m.total ? `${quoi} : ${m.fait.toLocaleString("fr-FR")} / ${pluriel(m.total, "mail")}…` : `${quoi}…`;
  }
  return undefined;
});

export interface ActionsVueTb {
  donnees: () => DomainesEtDossiers;
  /** Après un import : relire les dossiers, redessiner l'arbre et la vue. */
  apres: () => Promise<void>;
  ouvrirOptions: () => void;
  estAJour: () => boolean;
}

export async function afficherDossiersTb(contenu: HTMLElement, a: ActionsVueTb): Promise<void> {
  if (analyse) return dessinerApercu(contenu, a);
  if (!comptes) {
    contenu.replaceChildren(el("h1", "", "Depuis vos dossiers Thunderbird"), el("p", "vide", "Lecture des dossiers de Thunderbird…"));
    try {
      comptes = await envoyer<CompteTb[]>({ type: "arborescenceTb" });
    } catch (e) {
      contenu.append(messageErreur("Les dossiers de Thunderbird n'ont pas pu être lus.", e));
      return;
    }
    if (!a.estAJour()) return;
  }
  dessinerChoix(contenu, a);
}

/** Étape 1 : l'arborescence des comptes, à cocher, et la période. */
function dessinerChoix(contenu: HTMLElement, a: ActionsVueTb): void {
  const nomDossier = new Map(a.donnees().dossiers.map((d) => [d.id, d.nom]));
  for (const dom of a.donnees().domaines) if (dom.dossierGeneralId) nomDossier.set(dom.dossierGeneralId, `${dom.nom} (à attribuer plus tard)`);

  const elements: HTMLElement[] = [
    el("h1", "", "Depuis vos dossiers Thunderbird"),
    el(
      "p",
      "aide",
      "Cochez les dossiers où vous rangez déjà vos mails (à la main ou par des filtres). Argos propose pour chacun un dossier d'Argos, existant ou nouveau, " +
        "puis y rattache leurs fils. Ensuite, chaque mail rangé dans ces dossiers rejoint son dossier d'Argos. Les mails ne sont jamais déplacés ni modifiés.",
    ),
  ];
  const analyser = bouton("primaire", "");
  const majBouton = () => {
    analyser.textContent = coches.size ? `Voir les propositions (${pluriel(coches.size, "dossier")})` : "Voir les propositions";
    analyser.disabled = !coches.size || occupe;
  };

  if (!comptes?.length) elements.push(el("p", "vide", "Aucun dossier de rangement trouvé dans Thunderbird."));
  for (const c of comptes ?? []) {
    const bloc = el("details", "tb-compte");
    bloc.open = true;
    bloc.append(el("summary", "", c.nom));
    const ul = el("ul", "tb-arbre");
    const cases: HTMLInputElement[] = [];
    c.noeuds.forEach((n, i) => {
      const li = el("li", "tb-noeud");
      li.style.setProperty("--prof", String(n.profondeur));
      if (!n.choisissable) {
        li.append(el("span", "tb-nom aide", `${n.nom} (vue dans À classer)`));
        ul.append(li);
        return;
      }
      const lab = el("label", "case");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = coches.has(n.cle);
      cases[i] = cb;
      lab.append(cb, el("span", "tb-nom", n.nom));
      li.append(lab);
      if (n.associeA) li.append(el("span", "tb-associe", `→ ${nomDossier.get(n.associeA) ?? "dossier supprimé"}`));
      cb.addEventListener("change", () => {
        // Les sous-dossiers suivent leur parent.
        for (let j = i; j < c.noeuds.length; j++) {
          if (j > i && c.noeuds[j].profondeur <= n.profondeur) break;
          if (!c.noeuds[j].choisissable) continue;
          if (cb.checked) coches.add(c.noeuds[j].cle);
          else coches.delete(c.noeuds[j].cle);
          if (cases[j]) cases[j].checked = cb.checked;
        }
        majBouton();
      });
      ul.append(li);
    });
    bloc.append(ul);
    elements.push(bloc);
  }

  const date = el("input");
  date.type = "date";
  date.value = depuis;
  date.max = ilYa(0);
  date.addEventListener("change", () => (depuis = date.value || ilYa(MOIS_IMPORT_DEFAUT)));
  const periode = el("label", "ligne-reglage");
  periode.append(el("span", "", "Mails depuis le"), date);
  const statut = el("p", "statut");
  statut.setAttribute("aria-live", "polite");
  ligneProgression = statut;

  analyser.addEventListener("click", async () => {
    occupe = true;
    majBouton();
    statut.textContent = "Lecture des mails…";
    const arreter = garderEveille();
    try {
      const res = await envoyer<AnalyseTb>({ type: "analyserDossiersTb", cles: [...coches], depuis });
      analyse = res;
      choix.clear();
      for (const l of res.lignes) choix.set(l.dossier.cle, { coche: l.proposition.force !== "aucune" && l.proposition.cible.type !== "ignorer", cible: l.proposition.cible });
      occupe = false;
      if (a.estAJour()) dessinerApercu(contenu, a);
    } catch (e) {
      occupe = false;
      statut.replaceChildren(messageErreur("Les dossiers n'ont pas pu être lus.", e));
      majBouton();
    } finally {
      arreter();
    }
  });
  majBouton();
  const options = bouton("lien", "Associations déjà gardées (Options)");
  options.addEventListener("click", a.ouvrirOptions);
  const bas = el("div", "boutons-bas");
  bas.append(analyser, options);
  elements.push(periode, statut, bas);
  contenu.replaceChildren(...elements);
}

/** Valeur d'une cible dans la liste déroulante. */
function valeurCible(c: CibleTb): string {
  if (c.type === "dossier") return `dossier:${c.dossierId}`;
  if (c.type === "general") return `general:${c.domaineId}`;
  if (c.type === "nouveau") return c.domaineId ? `nouveau:${c.domaineId}` : "";
  return "ignorer";
}

/** Étape 2 : une ligne par dossier Thunderbird, avec la proposition, modifiable. */
function dessinerApercu(contenu: HTMLElement, a: ActionsVueTb): void {
  const res = analyse!;
  const { domaines, dossiers } = a.donnees();
  const generaux = new Set(domaines.map((d) => d.dossierGeneralId));
  const elements: HTMLElement[] = [
    el("h1", "", "Depuis vos dossiers Thunderbird"),
    el(
      "p",
      "aide",
      `Rien n'est encore enregistré. Mails depuis le ${new Date(`${res.depuis}T00:00`).toLocaleDateString("fr-FR", { dateStyle: "long" })}. ` +
        `Un fil dont le dernier mail a plus de ${JOURS_FAIT_IMPORT} jours sera « Fait » ; les plus récents « À traiter » (ou « En attente » si vous avez écrit le dernier). ` +
        "Une copie automatique est faite juste avant.",
    ),
  ];
  const total = el("p", "statut");
  const classer = bouton("primaire", "Rattacher");
  const majTotal = () => {
    const lignes = res.lignes.filter((l) => choix.get(l.dossier.cle)?.coche);
    const fils = lignes.reduce((n, l) => n + l.fils - l.dejaSuivis, 0);
    classer.textContent = lignes.length ? `Rattacher (${pluriel(lignes.length, "dossier")})` : "Rattacher";
    classer.disabled = !lignes.length || occupe;
    total.textContent = lignes.length ? `${pluriel(fils, "fil")} à rattacher, plus les nouveaux mails des fils déjà suivis.` : "Cochez au moins un dossier.";
  };

  const ul = el("ul", "apercu-lignes tb-apercu");
  for (const l of res.lignes) ul.append(ligneApercu(l, domaines, dossiers.filter((d) => !generaux.has(d.id) && d.etat !== "archive"), majTotal));
  elements.push(ul);

  const statut = el("p", "statut");
  statut.setAttribute("aria-live", "polite");
  ligneProgression = statut;
  const retour = bouton("secondaire", "← Choisir d'autres dossiers");
  retour.addEventListener("click", () => {
    analyse = null;
    dessinerChoix(contenu, a);
  });
  classer.addEventListener("click", async () => {
    const lignes: ChoixTb[] = [];
    for (const l of res.lignes) {
      const c = choix.get(l.dossier.cle);
      if (!c?.coche || c.cible.type === "ignorer") continue;
      if (c.cible.type === "nouveau" && (!c.cible.domaineId || !c.cible.nom.trim())) {
        statut.textContent = `« ${l.dossier.nom} » : choisissez un domaine et un nom pour le nouveau dossier.`;
        return;
      }
      lignes.push({ cle: l.dossier.cle, cible: c.cible });
    }
    const fils = res.lignes.filter((l) => choix.get(l.dossier.cle)?.coche).reduce((n, l) => n + l.fils, 0);
    if (fils > 200 && !(await confirmer(`${pluriel(fils, "fil")} vont être rattachés : cela peut prendre quelques minutes. Continuer ?`, { titre: "Rattacher", ok: "Rattacher" }))) return;
    occupe = true;
    majTotal();
    retour.disabled = true;
    statut.textContent = "Rattachement des fils…";
    const arreter = garderEveille();
    try {
      const b = await envoyer<BilanImportTb>({ type: "importerDossiersTb", choix: lignes, depuis: res.depuis });
      analyse = null;
      comptes = null; // les associations ont changé
      coches.clear();
      occupe = false;
      await a.apres();
      toast({
        message:
          `${pluriel(b.conversations, "fil rattaché", "fils rattachés")}` +
          (b.faites ? ` (dont ${b.faites} en « Fait »)` : "") +
          (b.dossiersCrees ? `, ${pluriel(b.dossiersCrees, "dossier créé", "dossiers créés")}` : "") +
          (b.erreurs ? `, ${pluriel(b.erreurs, "erreur")} (voir la console)` : "") +
          `. ${pluriel(b.correspondances, "dossier Thunderbird reste associé", "dossiers Thunderbird restent associés")}.`,
        icone: "coche",
        annulations: [b.annulation],
        apresAnnulation: a.apres,
      });
    } catch (e) {
      occupe = false;
      retour.disabled = false;
      majTotal();
      statut.replaceChildren(messageErreur("Le rattachement n'a pas pu se faire.", e));
    } finally {
      arreter();
    }
  });
  const bas = el("div", "boutons-bas");
  bas.append(classer, retour);
  elements.push(total, statut, bas);
  majTotal();
  contenu.replaceChildren(...elements);
}

function ligneApercu(
  l: LigneAnalyseTb,
  domaines: DomainesEtDossiers["domaines"],
  dossiers: DomainesEtDossiers["dossiers"],
  majTotal: () => void,
): HTMLLIElement {
  const c = choix.get(l.dossier.cle)!;
  const li = el("li", "apercu-ligne tb-ligne");
  const lab = el("label", "case");
  const cb = el("input");
  cb.type = "checkbox";
  cb.checked = c.coche;
  lab.append(cb, el("strong", "", [...l.dossier.ancetres, l.dossier.nom].join(" / ")));
  const chiffres = [
    pluriel(l.mails, "mail"),
    pluriel(l.fils, "fil"),
    ...(l.dejaSuivis ? [`dont ${l.dejaSuivis} déjà suivi${l.dejaSuivis > 1 ? "s" : ""}`] : []),
    ...(l.anciens ? [`${l.anciens} en « Fait »`] : []),
  ].join(" · ");
  li.append(lab, el("span", "aide", ` ${chiffres}`));
  if (l.erreur) li.append(el("p", "aide conv-erreur", `Lecture impossible : ${l.erreur}`));

  const select = el("select");
  select.setAttribute("aria-label", `Dossier d'Argos pour ${l.dossier.nom}`);
  const vide = el("option", "", "Choisir un dossier…");
  vide.value = "";
  select.append(vide);
  for (const dom of domaines) {
    const g = el("optgroup");
    g.label = dom.nom;
    const opt = (v: string, t: string) => {
      const o = el("option", "", t);
      o.value = v;
      g.append(o);
    };
    opt(`nouveau:${dom.id}`, `＋ Nouveau dossier dans ${dom.nom}`);
    opt(`general:${dom.id}`, `${dom.nom} : à attribuer plus tard`);
    for (const d of dossiers.filter((x) => x.domaineId === dom.id).sort((x, y) => x.nom.localeCompare(y.nom, "fr"))) {
      opt(`dossier:${d.id}`, d.etat === "clos" ? `${d.nom} (clos)` : d.nom);
    }
    select.append(g);
  }
  const ignorer = el("option", "", "Ne pas rattacher");
  ignorer.value = "ignorer";
  select.append(ignorer);
  select.value = valeurCible(c.cible);

  const nom = el("input");
  nom.type = "text";
  nom.setAttribute("aria-label", "Nom du nouveau dossier");
  nom.value = c.cible.type === "nouveau" ? c.cible.nom : l.dossier.nom;
  const raison = el("span", `tb-raison ${l.proposition.force}`);
  const majRaison = () => {
    const meme = valeurCible(c.cible) === valeurCible(l.proposition.cible);
    raison.textContent = meme && l.proposition.force !== "aucune" ? `${l.proposition.force === "sure" ? "Sûr" : "À vérifier"} : ${l.proposition.raison}` : "";
    nom.hidden = c.cible.type !== "nouveau";
  };

  select.addEventListener("change", () => {
    const [type, id] = select.value.split(":");
    const uai = l.proposition.cible.type === "nouveau" ? l.proposition.cible.uai : undefined;
    c.cible =
      type === "dossier" ? { type: "dossier", dossierId: id }
      : type === "general" ? { type: "general", domaineId: id }
      : type === "nouveau" ? { type: "nouveau", domaineId: id, nom: nom.value.trim() || l.dossier.nom, ...(uai ? { uai } : {}) }
      : type === "ignorer" ? { type: "ignorer" }
      : { type: "nouveau", domaineId: "", nom: nom.value };
    c.coche = type !== "ignorer" && !!select.value;
    cb.checked = c.coche;
    majRaison();
    majTotal();
  });
  nom.addEventListener("input", () => {
    if (c.cible.type === "nouveau") c.cible = { ...c.cible, nom: nom.value };
  });
  cb.addEventListener("change", () => {
    c.coche = cb.checked;
    majTotal();
  });
  const ligne = el("div", "tb-cible");
  ligne.append(el("span", "", "→"), select, nom, raison);
  li.append(ligne);
  majRaison();
  return li;
}

// ---------------------------------------------------------------------------
// Options → Dossiers Thunderbird : les associations gardées
// ---------------------------------------------------------------------------

export function installerOptionsDossiersTb(ouvrirVue: () => void): void {
  const zone = document.getElementById("zone-dossiers-tb");
  if (!zone) return;
  const ouvrir = bouton("secondaire", "Associer des dossiers Thunderbird…");
  ouvrir.addEventListener("click", ouvrirVue);
  const liste = el("ul", "tb-associations");
  const statut = el("p", "statut");
  statut.setAttribute("aria-live", "polite");

  const dessiner = (l: CorrespondanceAffichee[]) => {
    if (!l.length) {
      liste.replaceChildren(el("li", "aide", "Aucun dossier Thunderbird associé pour l'instant."));
      return;
    }
    liste.replaceChildren(
      ...l.map((c) => {
        const li = el("li", c.arret ? "arret" : "");
        const texte = el("span", "tb-association");
        texte.append(el("strong", "", c.chemin.replace(/^\//, "").split("/").join(" / ")), document.createTextNode(` → ${c.dossierNom || "?"}`));
        if (c.domaineNom && !c.dossierNom.startsWith(c.domaineNom)) texte.append(el("span", "aide", ` (${c.domaineNom})`));
        li.append(texte);
        if (c.arret) li.append(el("span", "aide", ` · ${c.arret}`));
        const pause = bouton("lien petit", c.pause ? "Reprendre" : "Mettre en pause");
        pause.addEventListener("click", () => void modifier(c.id, { pause: !c.pause }, c.pause ? "Reprise : les mails rangés à partir de maintenant seront rattachés." : "En pause."));
        const retirer = bouton("lien petit", "Retirer");
        retirer.title = "Les fils déjà rattachés restent dans leur dossier d'Argos";
        retirer.addEventListener("click", () => void modifier(c.id, { supprimer: true }, "Association retirée : les fils déjà rattachés restent."));
        li.append(" ", pause, " ", retirer);
        return li;
      }),
    );
  };
  const modifier = async (id: string, m: { pause?: boolean; supprimer?: boolean }, message: string) => {
    try {
      dessiner(await envoyer<CorrespondanceAffichee[]>({ type: "modifierCorrespondanceTb", id, ...m }));
      statut.textContent = message;
    } catch (e) {
      statut.replaceChildren(messageErreur("L'association n'a pas pu être modifiée.", e));
    }
  };
  zone.replaceChildren(liste, statut, ouvrir);
  void envoyer<CorrespondanceAffichee[]>({ type: "listerCorrespondancesTb" }).then(dessiner, (e) =>
    zone.replaceChildren(messageErreur("Les associations n'ont pas pu être lues.", e)),
  );
}
