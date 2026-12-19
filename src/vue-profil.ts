// Mon profil : identité, rôles (fonction, lieu, résidence administrative, domaines couverts, principal)
// et lieu de résidence personnelle (sur cet ordinateur seulement). Carte d'Options (onglet Profil et comptes)
// et étape des premiers pas. Stockage : background.ts (réglage `profil`, réglage local `deplacementDomicile`).
// Sert aux déplacements (départ par défaut selon le domaine du dossier).

import { envoyer, type CompteArgos, type DomainesEtDossiers } from "./messages";
import { ignDisponible, saisieLieu } from "./vue-deplacements";
import type { AdresseIgn, LieuxDeplacement, LigneDeplacement } from "./deplacements";
import { confirmer } from "./ui";
import { toast } from "./toast";
import { avecSuggestions } from "./suggestions";
import { marqueDomaine } from "./icones-domaines";
import type { Contact, LieuDeplacement, Profil, RoleProfil } from "./types";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

const nouvelId = () => (crypto.randomUUID ? crypto.randomUUID() : `r${Date.now()}${Math.random().toString(36).slice(2)}`);
const profilVide = (): Profil => ({ prenom: "", nom: "", roles: [] });

function champ(libelle: string, controle: HTMLElement): HTMLElement {
  const d = el("div", "ligne-reglage ligne-profil");
  d.append(el("span", "libelle-lieu", libelle), controle);
  return d;
}

function texte(valeur: string, placeholder: string, surChangement: (v: string) => void): HTMLInputElement {
  const i = Object.assign(el("input"), { value: valeur, placeholder, autocomplete: "off" });
  i.addEventListener("change", () => surChangement(i.value));
  return i;
}

/** Fonctions déjà saisies dans l'Annuaire (mêmes libellés partout). Lues une fois par page. */
let fonctionsAnnuaire: Promise<string[]> | null = null;
function lireFonctions(): Promise<string[]> {
  fonctionsAnnuaire ??= envoyer<Contact[]>({ type: "listerContacts" })
    .then((cs) => [...new Set(cs.flatMap((c) => c.roles.map((r) => r.fonction.trim())).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")))
    .catch(() => []);
  return fonctionsAnnuaire;
}

/** Saisie d'une fonction, avec les fonctions de l'Annuaire en suggestions. */
function saisieFonction(valeur: string, surChangement: (v: string) => void): HTMLElement {
  let liste: string[] = [];
  void lireFonctions().then((l) => (liste = l));
  const i = texte(valeur, "Ex. : IA-IPR de mathématiques, chargé de mission", surChangement);
  return avecSuggestions(i, () => liste);
}

/**
 * Résidence personnelle : adresse (facultative) + commune. Position : centre de la commune, ou l'adresse
 * localisée par l'IGN si l'utilisateur le demande (« Localiser l'adresse (IGN) » : l'adresse part chez l'IGN).
 */
function saisieDomicile(initial: LieuDeplacement | undefined, surChangement: (l: LieuDeplacement | null) => void): HTMLElement[] {
  const adresse = Object.assign(el("input"), { value: "", placeholder: "Adresse (facultative)", autocomplete: "off" });
  const commune = saisieLieu(undefined, { placeholder: "Commune", etablissements: false });
  if (initial) {
    const virgule = initial.libelle.lastIndexOf(", ");
    adresse.value = virgule > 0 ? initial.libelle.slice(0, virgule) : "";
    commune.input.value = virgule > 0 ? initial.libelle.slice(virgule + 2) : initial.libelle;
  }
  let pos: { lat: number; lon: number; ign?: boolean } | undefined =
    initial?.lat != null && initial.lon != null ? { lat: initial.lat, lon: initial.lon, ...(initial.ign ? { ign: true } : {}) } : undefined;
  const info = el("span", "aide");
  const localiser = el("button", "lien petit", "Localiser l'adresse (IGN)");
  localiser.type = "button";
  localiser.title = "Envoie l'adresse et la commune tapées au géocodage de l'IGN (data.geopf.fr) ; sinon, seul le centre de la commune sert";
  localiser.hidden = true;
  const choix = el("ul", "choix-ign");
  choix.hidden = true;
  let ign = false;
  void ignDisponible().then((v) => {
    ign = v;
    majInfo();
  });
  const majInfo = () => {
    info.textContent = pos ? (pos.ign ? "Position : adresse localisée par l'IGN." : "Position : centre de la commune.") : commune.input.value.trim() ? "Commune sans position : choisissez-la dans la liste." : "";
    localiser.hidden = !ign || !adresse.value.trim() || !!pos?.ign;
  };
  const envoyerLieu = () => {
    const c = commune.input.value.trim();
    const libelle = [adresse.value.trim(), c].filter(Boolean).join(", ");
    majInfo();
    if (!libelle) return surChangement(null);
    surChangement({ libelle, ...(pos ? { lat: pos.lat, lon: pos.lon, ...(pos.ign ? { ign: true } : {}) } : {}) });
  };
  commune.input.addEventListener("change", () => {
    const c = commune.lire();
    pos = c?.lat != null && c.lon != null ? { lat: c.lat, lon: c.lon } : pos && !pos.ign ? pos : undefined;
    envoyerLieu();
  });
  adresse.addEventListener("change", () => {
    // Adresse changée : la position localisée ne vaut plus ; centre de la commune si on l'a.
    if (pos?.ign) {
      const c = commune.lire();
      pos = c?.lat != null && c.lon != null ? { lat: c.lat, lon: c.lon } : undefined;
    }
    envoyerLieu();
  });
  localiser.addEventListener("click", async () => {
    localiser.disabled = true;
    choix.replaceChildren(el("li", "aide", "Recherche à l'IGN…"));
    choix.hidden = false;
    try {
      const adresses = await envoyer<AdresseIgn[]>({ type: "geocoderIgn", q: `${adresse.value}, ${commune.input.value}` });
      choix.replaceChildren();
      if (!adresses.length) choix.append(el("li", "aide", "Aucune adresse trouvée : vérifiez la rue et la commune."));
      for (const a of adresses) {
        const b = el("button", "lien", a.libelle);
        b.type = "button";
        b.addEventListener("click", () => {
          pos = { lat: a.lat, lon: a.lon, ign: true };
          choix.hidden = true;
          envoyerLieu();
        });
        const li = el("li");
        li.append(b);
        choix.append(li);
      }
    } catch (e) {
      choix.replaceChildren(el("li", "conv-erreur", e instanceof Error ? e.message : String(e)));
    } finally {
      localiser.disabled = false;
    }
  });
  const ligneInfo = el("div", "ligne-profil info-domicile");
  ligneInfo.append(el("span", "libelle-lieu"), info, localiser, choix);
  majInfo();
  return [champ("Adresse", adresse), champ("Commune", commune.element), ligneInfo];
}

// ---------------------------------------------------------------------------
// Carte « Mon profil » d'Options
// ---------------------------------------------------------------------------

export function installerOptionsProfil(): void {
  const zone = document.getElementById("zone-profil");
  if (!zone) return;
  const statut = el("span", "statut");
  statut.setAttribute("aria-live", "polite");
  void Promise.all([
    envoyer<Profil | null>({ type: "profil" }),
    envoyer<LieuxDeplacement>({ type: "lieuxDeplacement" }),
    envoyer<DomainesEtDossiers>({ type: "listerDomainesEtDossiers" }),
    envoyer<CompteArgos[]>({ type: "listerComptes" }).catch(() => [] as CompteArgos[]),
  ]).then(([lu, lieux, donnees, comptes]) => {
    const profil = lu ?? profilVide();
    let minuterie = 0;
    const enregistrer = () => {
      clearTimeout(minuterie);
      minuterie = window.setTimeout(async () => {
        try {
          const p = await envoyer<Profil>({ type: "modifierProfil", profil });
          // Principal recalculé par l'arrière-plan ; repris par id (un rôle encore vide n'est pas enregistré, il reste affiché).
          for (const r of p.roles) {
            const local = profil.roles.find((x) => x.id === r.id);
            if (local) local.principal = r.principal;
          }
          statut.textContent = "Enregistré";
        } catch (e) {
          statut.textContent = e instanceof Error ? e.message : "Erreur d'enregistrement : voir la console";
          console.error(e);
        }
      }, 300);
    };

    // Identité
    const identite = el("div", "bloc-profil");
    identite.append(
      el("h4", "", "Identité"),
      champ("Prénom", texte(profil.prenom, "Prénom", (v) => ((profil.prenom = v), enregistrer()))),
      champ("Nom", texte(profil.nom, "Nom", (v) => ((profil.nom = v), enregistrer()))),
      champ("Téléphone", texte(profil.telephone ?? "", "Téléphone (facultatif)", (v) => ((profil.telephone = v), enregistrer()))),
    );
    const adresses = [...new Set(comptes.flatMap((c) => c.adresses))];
    if (adresses.length) identite.append(champ("Adresses", el("span", "aide", `${adresses.join(", ")} (identités de Thunderbird)`)));

    // Rôles
    const roles = el("div", "bloc-profil");
    const liste = el("div", "roles-profil");
    const domaines = donnees.domaines;
    const dessinerRoles = () => {
      liste.replaceChildren(...profil.roles.map((r) => blocRole(r)));
      if (!profil.roles.length) liste.append(el("p", "aide", "Aucun rôle. Ajoutez au moins votre fonction principale : sa résidence administrative sert de point de départ aux déplacements."));
    };
    const blocRole = (r: RoleProfil): HTMLElement => {
      const bloc = el("fieldset", "role-profil");
      const tete = el("div", "role-profil-tete");
      const principal = Object.assign(el("input"), { type: "radio", name: "role-principal", checked: r.principal });
      principal.addEventListener("change", () => {
        profil.roles.forEach((x) => (x.principal = x === r));
        enregistrer();
      });
      const lPrincipal = el("label", "case");
      lPrincipal.append(principal, document.createTextNode(" Rôle principal"));
      lPrincipal.title = "Utilisé pour les domaines qu'aucun rôle ne couvre";
      const retirer = Object.assign(el("button", "lien petit", "Retirer"), { type: "button" });
      retirer.addEventListener("click", async () => {
        // Déplacements qui partent de sa résidence (ceux sans rôle suivent le principal).
        const lignes = await envoyer<LigneDeplacement[]>({ type: "listerDeplacements" }).catch(() => [] as LigneDeplacement[]);
        const touches = lignes.filter(({ deplacement: { depart } }) => depart.type === "rectorat" && (depart.roleId === r.id || (r.principal && !depart.roleId))).length;
        const nom = r.fonction.trim() || "sans fonction";
        const autres = profil.roles.filter((x) => x !== r);
        const relais = r.principal ? autres[0] : autres.find((x) => x.principal);
        if (touches) {
          const suite = relais ? `ils partiront de celle du rôle « ${relais.fonction.trim() || "sans fonction"} »${r.principal ? ", qui devient principal" : " (principal)"}` : "ils n'auront plus de résidence administrative (à corriger dans chacun)";
          const ok = await confirmer(`${touches} déplacement${touches > 1 ? "s partent" : " part"} de la résidence administrative de ce rôle : ${suite}. Les km enregistrés ne changent pas.`, { titre: `Retirer le rôle « ${nom} »`, ok: "Retirer" });
          if (!ok) return;
        }
        const avant = profil.roles.map((x) => ({ ...x, domaines: [...x.domaines] }));
        profil.roles = autres;
        if (r.principal && profil.roles[0]) profil.roles[0].principal = true;
        dessinerRoles();
        enregistrer();
        toast({
          message: `Rôle « ${nom} » retiré.`,
          icone: "coche",
          annulerLocal: () => {
            profil.roles = avant;
            dessinerRoles();
            enregistrer();
          },
        });
      });
      tete.append(lPrincipal, el("span", "espace"), retirer);
      const lieu = saisieLieu(r.lieu, {
        placeholder: "Établissement de l'annuaire, commune ou adresse",
        etablissements: true,
        surChangement: () => {
          r.lieu = lieu.lire();
          enregistrer();
        },
      });
      // Résidence administrative : le lieu du rôle, sauf si elle est ailleurs.
      const autreResidence = Object.assign(el("input"), { type: "checkbox", checked: !!r.residence });
      const lAutre = el("label", "case");
      lAutre.append(autreResidence, document.createTextNode(" Résidence administrative ailleurs que le lieu du rôle"));
      const residence = saisieLieu(r.residence, {
        placeholder: "Résidence administrative",
        etablissements: true,
        surChangement: () => {
          r.residence = residence.lire();
          enregistrer();
        },
      });
      const ligneResidence = champ("Résidence", residence.element);
      ligneResidence.hidden = !r.residence;
      autreResidence.addEventListener("change", () => {
        ligneResidence.hidden = !autreResidence.checked;
        if (!autreResidence.checked) {
          delete r.residence;
          enregistrer();
        } else residence.input.focus();
      });
      // Domaines couverts
      const couverts = el("div", "domaines-role");
      for (const d of domaines) {
        const c = Object.assign(el("input"), { type: "checkbox", checked: r.domaines.includes(d.id) });
        c.addEventListener("change", () => {
          r.domaines = c.checked ? [...r.domaines, d.id] : r.domaines.filter((x) => x !== d.id);
          // Un domaine n'est couvert que par un rôle.
          if (c.checked) for (const x of profil.roles) if (x !== r) x.domaines = x.domaines.filter((id) => id !== d.id);
          if (c.checked) dessinerRoles();
          enregistrer();
        });
        const l = el("label", "case");
        l.append(c, document.createTextNode(" "), marqueDomaine(d, 12), document.createTextNode(` ${d.nom}`));
        couverts.append(l);
      }
      bloc.append(
        tete,
        champ("Fonction", saisieFonction(r.fonction, (v) => ((r.fonction = v), enregistrer()))),
        champ("Lieu", lieu.element),
        lAutre,
        ligneResidence,
        ...(domaines.length ? [champ("Domaines", couverts)] : []),
      );
      return bloc;
    };
    const ajouter = Object.assign(el("button", "secondaire petit", "+ Ajouter un rôle"), { type: "button" });
    ajouter.addEventListener("click", () => {
      profil.roles.push({ id: nouvelId(), fonction: "", domaines: [], principal: !profil.roles.length });
      dessinerRoles();
      liste.querySelector<HTMLInputElement>(".role-profil:last-child input:not([type])")?.focus();
    });
    roles.append(
      el("h4", "", "Rôles"),
      el("p", "aide-options", "Chaque rôle a sa résidence administrative : un déplacement noté dans un dossier part de celle du rôle qui couvre son domaine, sinon de celle du rôle principal."),
      liste,
      ajouter,
    );
    dessinerRoles();

    // Résidence personnelle
    const domicile = el("div", "bloc-profil");
    domicile.append(
      el("h4", "", "Lieu de résidence personnelle"),
      ...saisieDomicile(lieux.domicile, async (l) => {
        try {
          await envoyer({ type: "modifierLieuxDeplacement", domicile: l });
          statut.textContent = "Enregistré";
        } catch (e) {
          statut.textContent = e instanceof Error ? e.message : "Erreur d'enregistrement : voir la console";
          console.error(e);
        }
      }),
      el("p", "aide-options", "Gardé sur cet ordinateur seulement, hors des sauvegardes exportées. Pour estimer les km, le centre de la commune sert ; l'adresse ne part chez l'IGN que si vous cliquez « Localiser l'adresse (IGN) » (Options → Données → Itinéraires)."),
    );
    zone.replaceChildren(identite, roles, domicile, statut);
  }, (e) => {
    zone.replaceChildren(el("p", "conv-erreur", "Lecture impossible : voir la console."));
    console.error(e);
  });
}

// ---------------------------------------------------------------------------
// Premiers pas : étape « Mon profil » (rien n'est enregistré avant le dernier bouton)
// ---------------------------------------------------------------------------

export interface BrouillonProfil {
  prenom: string;
  nom: string;
  fonction: string;
  lieu?: LieuDeplacement;
  domicile?: LieuDeplacement | null;
  /** Lu une fois (profil déjà rempli : on le complète). */
  charge?: boolean;
}

export async function etapeProfilAccueil(b: BrouillonProfil): Promise<HTMLElement[]> {
  if (!b.charge) {
    const [p, lieux] = await Promise.all([envoyer<Profil | null>({ type: "profil" }), envoyer<LieuxDeplacement>({ type: "lieuxDeplacement" })]);
    const principal = p?.roles.find((r) => r.principal);
    Object.assign(b, { prenom: p?.prenom ?? "", nom: p?.nom ?? "", fonction: principal?.fonction ?? "", lieu: principal?.lieu, domicile: lieux.domicile, charge: true });
  }
  const lieu = saisieLieu(b.lieu, {
    placeholder: "Établissement de l'annuaire, commune ou adresse",
    etablissements: true,
    surChangement: () => (b.lieu = lieu.lire()),
  });
  const form = el("div", "accueil-profil");
  form.append(
    champ("Prénom", texte(b.prenom, "Prénom", (v) => (b.prenom = v))),
    champ("Nom", texte(b.nom, "Nom", (v) => (b.nom = v))),
    champ("Fonction", saisieFonction(b.fonction, (v) => (b.fonction = v))),
    champ("Lieu", lieu.element),
    el("h3", "", "Lieu de résidence personnelle"),
    ...saisieDomicile(b.domicile ?? undefined, (l) => (b.domicile = l)),
  );
  return [
    el("h1", "", "Mon profil"),
    el(
      "p",
      "chapeau",
      "Facultatif. Votre fonction et son lieu (votre résidence administrative) et votre commune servent de points de départ aux déplacements. Vous pourrez ajouter d'autres rôles et les relier à vos domaines dans Options → Mon profil.",
    ),
    form,
    el("p", "aide", "Tout reste sur cet ordinateur. Le lieu de résidence personnelle n'est pas dans les sauvegardes exportées."),
  ];
}

/** Dernier bouton des premiers pas : complète le profil (rôle principal) et la résidence personnelle. */
export async function enregistrerProfilAccueil(b: BrouillonProfil): Promise<void> {
  if (!b.charge) return;
  const p = (await envoyer<Profil | null>({ type: "profil" })) ?? profilVide();
  p.prenom = b.prenom;
  p.nom = b.nom;
  if (b.fonction.trim() || b.lieu) {
    const principal = p.roles.find((r) => r.principal);
    if (principal) Object.assign(principal, { fonction: b.fonction, lieu: b.lieu });
    else p.roles.unshift({ id: nouvelId(), fonction: b.fonction, ...(b.lieu ? { lieu: b.lieu } : {}), domaines: [], principal: true });
  }
  await envoyer({ type: "modifierProfil", profil: p });
  if (b.domicile !== undefined) await envoyer({ type: "modifierLieuxDeplacement", domicile: b.domicile });
}
