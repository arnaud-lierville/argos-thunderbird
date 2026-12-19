// Messageries web (Zulip…) côté pages : carte « Messageries web » d'Options (onglet Profil et comptes),
// icônes de l'arbre. L'ouverture passe par l'arrière-plan (onglet de Thunderbird ou espace).

import { envoyer } from "./messages";
import { ICONES_MESSAGERIES, ICONE_MESSAGERIE_DEFAUT, verifierAdresseMessagerie, type Messagerie } from "./messageries";

const SVG = "http://www.w3.org/2000/svg";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", txt = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt) e.textContent = txt;
  return e;
}

/** Icône d'une messagerie, à la couleur du texte. */
export function iconeMessagerie(cle: string, taille = 16): SVGSVGElement {
  const { traces } = ICONES_MESSAGERIES[cle] ?? ICONES_MESSAGERIES[ICONE_MESSAGERIE_DEFAUT];
  const svg = document.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({
    width: String(taille),
    height: String(taille),
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    class: "icone",
  }))
    svg.setAttribute(k, v);
  for (const [balise, attrs] of traces) {
    const t = document.createElementNS(SVG, balise);
    for (const [k, v] of Object.entries(attrs)) t.setAttribute(k, v);
    svg.append(t);
  }
  return svg;
}

/**
 * Carte « Messageries web » : une ligne par messagerie (nom, adresse https, icône, bouton dans la
 * barre des espaces), enregistrée à chaque changement valide. `apres` reçoit la liste enregistrée
 * (entrées de l'arbre).
 */
export function installerOptionsMessageries(apres: (liste: Messagerie[]) => void): void {
  const zone = document.getElementById("zone-messageries");
  if (!zone) return;
  let liste: Messagerie[] = [];
  const statut = el("p", "aide-options");
  statut.setAttribute("aria-live", "polite");
  const lignes = el("div", "messageries-liste");
  const ajouter = el("button", "secondaire petit", "+ Ajouter une messagerie");
  ajouter.type = "button";
  zone.replaceChildren(lignes, ajouter, statut);

  const complete = (m: Messagerie) => !!m.nom.trim() && !!m.url.trim() && !("erreur" in verifierAdresseMessagerie(m.url));
  let minuterie: number | undefined;
  const enregistrer = (immediat = false) => {
    window.clearTimeout(minuterie);
    const faire = async () => {
      // Une ligne incomplète n'est pas encore enregistrée (les autres le sont).
      const pretes = liste.filter(complete);
      try {
        const res = await envoyer<Messagerie[]>({ type: "enregistrerMessageries", liste: pretes });
        statut.textContent = pretes.length < liste.length ? "Les lignes incomplètes (nom ou adresse https) ne sont pas encore enregistrées." : "Enregistré.";
        apres(res);
      } catch (e) {
        statut.textContent = e instanceof Error ? e.message : String(e);
      }
    };
    if (immediat) void faire();
    else minuterie = window.setTimeout(() => void faire(), 600);
  };

  const dessiner = () => {
    lignes.replaceChildren(
      ...liste.map((m, i) => {
        const ligne = el("div", "messagerie-ligne");
        const nom = el("input");
        nom.type = "text";
        nom.value = m.nom;
        nom.placeholder = "Nom (ex. Zulip)";
        nom.setAttribute("aria-label", "Nom de la messagerie");
        nom.addEventListener("input", () => {
          m.nom = nom.value;
          enregistrer();
        });
        const url = el("input");
        url.type = "url";
        url.value = m.url;
        url.placeholder = "https://…";
        url.setAttribute("aria-label", `Adresse de ${m.nom || "la messagerie"}`);
        const erreur = el("span", "erreur-champ");
        url.addEventListener("input", () => {
          m.url = url.value;
          const v = url.value.trim() ? verifierAdresseMessagerie(url.value) : { url: "" };
          erreur.textContent = "erreur" in v ? v.erreur : "";
          enregistrer();
        });
        url.addEventListener("change", () => {
          const v = verifierAdresseMessagerie(url.value);
          if ("url" in v && url.value.trim()) url.value = m.url = v.url;
        });
        const icones = el("div", "palette palette-icones");
        icones.setAttribute("role", "radiogroup");
        icones.setAttribute("aria-label", "Icône");
        for (const [cle, { libelle }] of Object.entries(ICONES_MESSAGERIES)) {
          const lab = el("label", "nuance nuance-icone");
          lab.title = libelle;
          const radio = el("input");
          radio.type = "radio";
          radio.name = `icone-messagerie-${i}`;
          radio.checked = (m.icone || ICONE_MESSAGERIE_DEFAUT) === cle;
          radio.setAttribute("aria-label", libelle);
          radio.addEventListener("change", () => {
            m.icone = cle;
            enregistrer(true);
          });
          const carre = el("span", "nuance-carre");
          carre.append(iconeMessagerie(cle, 18));
          lab.append(radio, carre);
          icones.append(lab);
        }
        const barre = el("input");
        barre.type = "checkbox";
        barre.checked = m.barre;
        barre.addEventListener("change", () => {
          m.barre = barre.checked;
          enregistrer(true);
        });
        const labBarre = el("label", "case");
        labBarre.append(barre, " Bouton dans la barre des espaces");
        labBarre.title = "Bouton à gauche de la fenêtre de Thunderbird. Le décocher ferme l'onglet de la messagerie.";
        const ouvrir = el("button", "secondaire petit", "Ouvrir");
        ouvrir.type = "button";
        ouvrir.addEventListener("click", () => {
          if (!complete(m)) return void (statut.textContent = "Complétez d'abord le nom et l'adresse https.");
          void envoyer({ type: "ouvrirMessagerie", id: m.id }).catch((e) => (statut.textContent = String(e)));
        });
        const retirer = el("button", "lien", "Retirer");
        retirer.type = "button";
        retirer.title = "Retirer cette messagerie (son bouton et son onglet sont fermés)";
        retirer.addEventListener("click", () => {
          liste.splice(i, 1);
          dessiner();
          enregistrer(true);
        });
        const haut = el("div", "messagerie-haut");
        haut.append(nom, url, erreur);
        const bas = el("div", "messagerie-bas");
        bas.append(icones, labBarre, ouvrir, retirer);
        ligne.append(haut, bas);
        return ligne;
      }),
    );
    if (!liste.length) lignes.append(el("p", "vide", "Aucune messagerie."));
  };

  ajouter.addEventListener("click", () => {
    // Identifiant donné tout de suite : il nomme le bouton de la barre des espaces.
    liste.push({ id: crypto.randomUUID().replace(/-/g, ""), nom: liste.length ? "" : "Zulip", url: "", icone: ICONE_MESSAGERIE_DEFAUT, barre: true });
    dessiner();
    lignes.querySelector<HTMLInputElement>(".messagerie-ligne:last-child input[type=url]")?.focus();
  });

  void envoyer<Messagerie[]>({ type: "messageries" }).then((l) => {
    liste = l.map((m) => ({ ...m }));
    dessiner();
  });
}
