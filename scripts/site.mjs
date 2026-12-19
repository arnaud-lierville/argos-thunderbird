// Page de présentation d'Argos (dossier docs/, servi par GitHub Pages une fois activé) :
// accueil, installer, nouveautés, confidentialité. Aucune ressource extérieure, aucune mesure
// d'audience. Les apparences d'Argos (themes.css) s'appliquent au site, au choix du visiteur.
//   npm run site        (lancé aussi par npm run publier : version et lien de téléchargement)
// Ne publie rien : les fichiers sont seulement écrits dans docs/.

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import MarkdownIt from "markdown-it";

const DEPOT = "https://github.com/arnaud-lierville/argos-thunderbird";
const md = new MarkdownIt({ html: false, linkify: true });

// Dernière version publiée : premier titre de version du CHANGELOG présent dans updates.json.
const journal = readFileSync("CHANGELOG.md", "utf8");
const updates = JSON.parse(readFileSync("updates.json", "utf8"));
const publiees = Object.values(updates.addons)[0].updates;
const titres = [...journal.matchAll(/^## \[([^\]]+)\] — (\d{4}-\d{2}-\d{2})(?: \(manifest ([\d.]+)\))?/gm)];
const derniere = titres
  .map((m) => ({ version: m[1], date: m[2], manifest: m[3] ?? m[1] }))
  .find((v) => publiees.some((u) => u.version === v.manifest));
if (!derniere) throw new Error("Aucune version du CHANGELOG n'est dans updates.json.");
const lien = publiees.find((u) => u.version === derniere.manifest).update_link;
const dateFr = (iso) => new Date(`${iso}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

// Thèmes : themes.css d'Argos, avec ses polices et cadres copiés à côté.
mkdirSync("docs/polices", { recursive: true });
let themes = readFileSync("src/themes.css", "utf8");
themes = themes.replace(/url\("\.\.\/node_modules\/@fontsource-variable\/[^/]+\/files\/([^"]+)"\)/g, (_, fichier) => {
  const source = [...readFileSync("src/themes.css", "utf8").matchAll(/url\("\.\.\/(node_modules\/[^"]+)"\)/g)].map((m) => m[1]).find((s) => s.endsWith(fichier));
  cpSync(source, `docs/polices/${fichier}`);
  return `url("polices/${fichier}")`;
});
writeFileSync("docs/themes.css", themes);
cpSync("src/cadres", "docs/cadres", { recursive: true });
// Favicon : l'icône d'Argos (celle du module dans Thunderbird).
cpSync("public/icons/argos.svg", "docs/favicon.svg");

const PAGES = [
  ["index.html", "Présentation"],
  ["installer.html", "Installer"],
  ["nouveautes.html", "Nouveautés"],
  ["confidentialite.html", "Vos données"],
];
const APPARENCES = [
  ["native", "Native"],
  ["dsfr", "DSFR"],
  ["moderne", "Moderne"],
  ["croquis", "Croquis"],
];

function gabarit(fichier, titre, corps) {
  const nav = PAGES.map(([f, t]) => `<a href="${f}"${f === fichier ? ' aria-current="page"' : ""}>${t}</a>`).join("");
  const choix = APPARENCES.map(([id, t]) => `<button type="button" data-apparence="${id}">${t}</button>`).join("");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titre === "Présentation" ? "Argos — suivi de dossiers dans Thunderbird" : `${titre} — Argos`}</title>
<meta name="description" content="Argos : extension Thunderbird pour rattacher ses conversations à des dossiers et voir ce qui reste à traiter. Tout reste sur votre ordinateur.">
<script>try{var a=localStorage.getItem("argos.site.apparence");if(a)document.documentElement.dataset.theme=a}catch(e){}</script>
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="themes.css">
<link rel="stylesheet" href="site.css">
</head>
<body>
<header class="entete">
  <a class="marque" href="index.html">Argos</a>
  <nav aria-label="Pages">${nav}</nav>
  <div class="apparences" role="group" aria-label="Apparence de la page">${choix}</div>
</header>
<main>
${corps}
</main>
<footer>
  <p>Argos est un logiciel libre, sous licence <a href="${DEPOT}/blob/main/LICENSE">EUPL 1.2</a>. Code source et versions : <a href="${DEPOT}">dépôt GitHub</a>. Aucune mesure d'audience sur ce site.</p>
</footer>
<script src="site.js"></script>
</body>
</html>
`;
}

const telecharger = `<p class="telecharger"><a class="bouton" href="${lien}">Télécharger Argos ${derniere.version}</a>
<span>${dateFr(derniere.date)} · Thunderbird 128 ou plus · Mac et Windows</span></p>`;

const capture = (vue, legende) => `<figure class="capture"><img src="captures/native/${vue}.png" data-vue="${vue}" alt="${legende}" loading="lazy" width="1200" height="760"><figcaption>${legende}</figcaption></figure>`;

const accueil = `
<section class="intro">
  <h1>Vos dossiers, à partir de vos mails</h1>
  <p class="chapeau">Argos est une extension pour Thunderbird. Elle rattache les conversations de votre messagerie académique à des <strong>dossiers</strong> (un collège accompagné, un laboratoire, un rendez-vous de carrière…) et montre chaque jour <strong>ce qui reste à traiter</strong>.</p>
  ${telecharger}
  <p class="note">Les mails ne sont jamais déplacés ni modifiés. Toutes les données restent dans Thunderbird, sur votre ordinateur.</p>
</section>
${capture("aujourdhui", "Aujourd'hui : ce qui est à traiter, les échéances proches et les relances")}
<section class="atouts">
  <article><h2>Rattacher en un geste</h2><p>Sur un mail, « Rattacher à un dossier » : la conversation entière rejoint le dossier, avec un état (À traiter, En attente, Pour info, Fait). Les réponses suivantes suivent toutes seules ; une réponse hors sujet se détache d'un clic. Sur un mail hors dossier, le bandeau propose déjà le dossier probable.</p></article>
  <article><h2>Voir ce qui reste</h2><p>La vue Aujourd'hui rassemble ce qui attend une action, les dates qui approchent et les mails restés sans réponse depuis une semaine.</p></article>
  <article><h2>Classer ce qui arrive</h2><p>« À classer » montre les mails récents qui ne sont dans aucun dossier, avec les dossiers probables ; ceux dont le dossier est sûr se rangent d'un clic. Des règles peuvent les classer d'office ; Argos en propose d'après vos classements et met en pause celles qui se trompent.</p></article>
  <article><h2>Reprendre vos dossiers Thunderbird</h2><p>Vous rangez déjà vos mails dans des dossiers Thunderbird ? Argos propose pour chacun un dossier (existant ou nouveau) et y rattache leurs fils en une fois. Ensuite, chaque mail rangé là, à la main ou par un filtre, rejoint son dossier d'Argos. Les mails ne bougent pas.</p></article>
  <article><h2>Tout le dossier au même endroit</h2><p>Champs propres au domaine (établissement, dates, personnes), notes en Markdown avec formules, interlocuteurs, pièces jointes et liens trouvés dans les mails, rendez-vous de l'agenda.</p></article>
  <article><h2>Les tâches avec</h2><p>Chaque dossier a sa liste de tâches, avec une échéance si besoin : elles remontent dans Aujourd'hui et se placent dans le calendrier. Une tâche peut naître d'un mail ou d'un rendez-vous, et partir vers Google Agenda en un clic.</p></article>
  <article><h2>Vos déplacements</h2><p>Dans les domaines qui en comportent, notez chaque déplacement : un parcours en plusieurs étapes depuis votre lieu de résidence personnelle ou la résidence administrative de votre rôle (Mon profil), les km (par la route avec l'IGN si vous l'acceptez, sinon estimés sans connexion ; toujours corrigeables), l'ordre de mission et le remboursement des frais, depuis la fiche du dossier ou directement dans la vue Déplacements. Une synthèse par année scolaire, par domaine et pour tous, en tableau ou sur une carte ; les km par la route avec l'IGN si vous l'activez ; Aujourd'hui rappelle les OM à demander et les frais à saisir.</p></article>
  <article><h2>Vos chiffres</h2><p>Les statistiques montrent vos dossiers par état, l'activité des douze dernières semaines, la part des suggestions suivies et vos délais de réponse. Calculées sur l'ordinateur, comme tout le reste.</p></article>
  <article><h2>Le point par Albert</h2><p>Si vous l'activez, Albert, l'IA de l'État, rédige le rapport d'activité d'un dossier : en bref, chronologie, ce qui est en cours, prochaines étapes. Les rapports restent dans la fiche, datés. Vous voyez avant ce qui part, sans aucune adresse e-mail ; certains domaines peuvent être exclus.</p></article>
  <article><h2>Vos agendas à côté</h2><p>Si vous le souhaitez, vos agendas Google s'affichent en lecture seule, par mois, semaine ou jour, et dans Aujourd'hui. Un rendez-vous se rattache à un dossier ; Argos propose le bon d'après les invités.</p></article>
</section>
${capture("a-classer", "À classer : les mails récents hors dossiers, avec des suggestions")}
${capture("dossier", "La fiche d'un dossier : champs, notes, conversations, documents")}
${capture("domaine", "La page d'un domaine : ses dossiers et ce qui reste à traiter")}
${capture("deplacements", "Les déplacements : km de l'année scolaire, ordres de mission et frais à saisir")}
<section class="pour-qui">
  <h2>Un problème, une idée ?</h2>
  <p>Dans Argos : <strong>Options → Un problème, une idée ?</strong> Avec un compte GitHub, un ticket s'ouvre pré-rempli (<a href="https://github.com/arnaud-lierville/argos-thunderbird/issues">tickets</a>) ; sinon, écrivez à <a href="mailto:argos.feedback@proton.me">argos.feedback@proton.me</a> en joignant le diagnostic proposé par Argos.</p>
</section>
<section class="pour-qui">
  <h2>Pour qui ?</h2>
  <p>Pour les personnels de l'académie d'Orléans-Tours qui suivent beaucoup de dossiers par mail : accompagnement d'établissements (RPDM2), laboratoires de mathématiques, rendez-vous de carrière (PPCR), formations, groupes de travail… Des modèles de domaines sont proposés au premier lancement. L'annuaire des établissements de l'académie est intégré.</p>
</section>`;

const installer = `
<h1>Installer et mettre à jour</h1>
${telecharger}
<ol class="etapes">
  <li><strong>Télécharger</strong> le fichier <code>.xpi</code> ci-dessus. Votre navigateur peut demander de confirmer : c'est le fichier de l'extension.</li>
  <li>Dans Thunderbird : menu <strong>Outils → Modules complémentaires et thèmes</strong>.</li>
  <li>Roue dentée → <strong>Installer un module depuis un fichier…</strong>, puis choisir le fichier téléchargé. Accepter les autorisations demandées.</li>
  <li>Un bouton <strong>Dossiers</strong> apparaît dans la barre de gauche de Thunderbird. Au premier lancement, l'accueil présente Argos et propose des domaines prêts à l'emploi.</li>
</ol>
<h2>Mises à jour</h2>
<p>Thunderbird vérifie chaque jour s'il existe une nouvelle version et l'installe au démarrage suivant ; Argos s'ouvre alors sur « Quoi de neuf », qui présente les changements. Pour ne pas attendre : <strong>Modules complémentaires et thèmes → roue dentée → Rechercher des mises à jour</strong>. Avant chaque mise à jour, Argos fait une copie de ses données.</p>
<h2>Sauvegarder vos données</h2>
<p class="avertissement"><strong>Désinstaller Argos efface ses données</strong> (pas les mails). Pour mettre à jour, ne désinstallez jamais : laissez faire la mise à jour automatique.</p>
<p>Exportez une sauvegarde de temps en temps : Argos → <strong>Options → Sauvegarde → Exporter les données</strong>. Le fichier sert aussi à passer d'un ordinateur à l'autre (Importer une sauvegarde : un aperçu montre d'abord ce qui changerait). Argos vous le rappelle au bout de 14 jours sans sauvegarde.</p>
<h2>Autorisations demandées</h2>
<ul>
  <li><strong>Lire vos comptes et vos mails</strong> : pour reconstituer les conversations et les suivre. Rien n'est écrit, déplacé ni supprimé dans votre messagerie.</li>
  <li><strong>Afficher un bandeau sur le mail ouvert</strong> et <strong>un menu au clic droit</strong>.</li>
</ul>`;

const nouveautes = `
<h1>Nouveautés</h1>
<p>Les versions « rc » sont des versions de test, diffusées avant la version finale correspondante.</p>
<div class="journal">${md.render(journal.replace(/^- \[[a-zA-Z]+\] /gm, "- ").replace(/^# .*\n/, "").replace(/^Toutes les évolutions[\s\S]*?(?=^## \[)/m, "").replace(/^## \[Non publié\]\s*(?=^## )/m, ""))}</div>`;

const confidentialite = `
<h1>Vos données</h1>
<p class="chapeau">Argos garde tout dans Thunderbird, sur votre ordinateur. Il ne copie pas vos mails et n'envoie rien de ce que vous faites, sauf si vous activez l'assistant Albert et lui demandez un rapport, ou si vous acceptez les itinéraires de l'IGN pour vos déplacements.</p>
<h2>Ce qui reste sur votre ordinateur</h2>
<ul>
  <li>Les domaines, dossiers, notes, rattachements et l'annuaire des interlocuteurs : dans une base locale de Thunderbird.</li>
  <li>Les mails ne sont jamais déplacés, modifiés ni copiés : Argos garde seulement leur identifiant pour les retrouver.</li>
  <li>Les sauvegardes sont des fichiers que vous enregistrez où vous voulez.</li>
  <li><strong>Sauvegarde par mail</strong>, seulement quand vous la demandez (Options → Sauvegarde → « M'envoyer la sauvegarde par mail… ») : Argos prépare un mail à votre compte par défaut de Thunderbird, avec toutes vos données Argos en pièce jointe (comme l'export : sans les adresses d'agendas, la clé d'Albert ni votre résidence personnelle). C'est vous qui l'envoyez ; il reste dans votre boîte mail tant que vous ne le supprimez pas. Les données sont chiffrées par une phrase de passe (AES-GCM 256, PBKDF2) : sans elle, personne ne peut lire le fichier, pas même le fournisseur de la messagerie. Vous la tapez à chaque fois, ou Argos la retient sur cet ordinateur si vous cochez la case (en clair dans votre profil Thunderbird, jamais dans une sauvegarde ; Options l'affiche ou l'oublie). En clair restent l'objet du mail et un en-tête technique (date, nom et identifiant aléatoire de l'ordinateur). Sur votre autre ordinateur, Argos repère ce mail et propose de restaurer ; rien ne change sans votre clic. Aucune autorisation supplémentaire.</li>
  <li><strong>Réglages de cet ordinateur</strong> (Options → Sauvegarde) : un fichier chiffré par la même phrase de passe, enregistré sur votre ordinateur, avec ce que la sauvegarde ne contient pas (adresses secrètes des agendas, clé d'Albert, lieu de résidence personnelle, itinéraires IGN, messageries web). Si une phrase est retenue, il est aussi téléchargé avant chaque mise à jour, avec la sauvegarde.</li>
  <li>Mon profil (nom, rôles, résidences administratives) est sur votre ordinateur, comme le reste. L'adresse de votre lieu de résidence personnelle (point de départ des déplacements) n'est même pas dans les sauvegardes exportées. Les km sont estimés sur votre ordinateur, sans aucune connexion.</li>
</ul>
<h2>Les seules connexions</h2>
<p>Quelques exceptions. Toutes sont en lecture seule, sauf l'assistant Albert et les itinéraires de l'IGN, désactivés tant que vous ne les acceptez pas :</p>
<ul>
  <li><strong>Annuaire de l'éducation</strong> (data.education.gouv.fr, Licence Ouverte) : la liste des établissements de l'académie, téléchargée au premier lancement puis tous les 30 jours. La recherche se fait sur votre ordinateur.</li>
  <li><strong>Fonds de carte</strong> (OpenFreeMap, données © OpenStreetMap) : quand une carte s'affiche, les tuiles chargées révèlent la zone affichée et votre adresse IP.</li>
  <li><strong>Mises à jour</strong> : Thunderbird consulte chaque jour la liste des versions sur GitHub et télécharge la nouvelle version. La requête révèle votre adresse IP et votre version de Thunderbird.</li>
  <li><strong>Agendas Google</strong>, seulement si vous en ajoutez (Options → Agendas) : Argos lit chaque agenda depuis calendar.google.com, au plus toutes les 30 minutes, par son adresse iCal (secrète ou publique). Lecture seule : Argos n'a aucun identifiant Google et ne peut rien y modifier. Google voit votre adresse IP et l'heure de lecture. L'adresse secrète reste sur votre ordinateur, hors des sauvegardes exportées ; l'autorisation de lire calendar.google.com est demandée au premier agenda et rendue quand vous supprimez le dernier.</li>
  <li><strong>« Signaler un problème » ou « Proposer une idée »</strong> (Options), seulement quand vous cliquez : Argos ouvre dans votre navigateur la page de création d'un ticket sur GitHub, pré-remplie avec un court diagnostic que vous voyez avant (versions d'Argos et de Thunderbird, système, apparence, nombre de domaines et de dossiers ; jamais de mails, de noms ni d'adresses). C'est vous qui publiez, avec votre compte GitHub ; le ticket est public. Par mail, vous copiez ce même diagnostic vous-même.</li>
  <li><strong>Assistant Albert</strong>, seulement si vous l'activez (Options → Assistant) et seulement quand vous cliquez « Envoyer à Albert » : Argos envoie à Albert, l'IA de l'État (albert.api.etalab.gouv.fr, DINUM), le texte que vous voyez juste avant dans l'aperçu : champs, tâches, rendez-vous et conversations du dossier ; le texte des mails (sans les citations) et les notes seulement si vous cochez leur case ; jamais les rapports déjà faits. Les rapports reçus sont gardés dans la fiche du dossier, sur votre ordinateur. Les adresses e-mail sont retirées ; les noms et les rôles connus restent. Les domaines exclus (PPCR d'office) ne sont jamais envoyés. La clé d'API reste sur votre ordinateur, hors des sauvegardes ; Options garde la liste de ce qui est parti (date, objet, taille, jamais le texte). L'autorisation de joindre Albert est demandée à l'activation et rendue à la désactivation.</li>
  <li><strong>Ouvrir le dossier des sauvegardes</strong> (Options → Sauvegarde) : au premier clic, Thunderbird demande l'autorisation « Téléchargements », qui permet à Argos de retrouver le fichier de sauvegarde qu'il vient d'enregistrer et de l'afficher dans le Finder ou l'Explorateur. Aucune connexion ; Argos ne lit pas vos autres téléchargements. La case « Avant chaque mise à jour d'Argos, télécharger une sauvegarde » demande la même autorisation : dès qu'une nouvelle version est annoncée, Argos enregistre d'office un fichier « argos-avant-mise-a-jour-… » dans le dossier des téléchargements, sur votre ordinateur.</li>
  <li><strong>Itinéraires de l'IGN</strong>, seulement si vous les acceptez (question posée à votre premier déplacement, modifiable dans Options → Données → Itinéraires (IGN)). Ensuite, à chaque saisie ou modification d'un déplacement, Argos envoie automatiquement au service public de l'IGN (Géoplateforme, data.geopf.fr) les coordonnées des points de son parcours (dont votre lieu de résidence), sans aucun nom, dossier ni objet, et reçoit les km et le tracé ; « Calculer par la route… » fait de même, à votre clic, pour les déplacements déjà saisis ; « Localiser (IGN) » envoie le texte de l'adresse que vous avez tapée (y compris, si vous le demandez dans Mon profil, celle de votre résidence personnelle) et propose des adresses. La requête révèle aussi votre adresse IP ; l'IGN (éditeur de la Géoplateforme) ne publie rien sur la conservation de ces requêtes. L'autorisation de joindre data.geopf.fr est demandée à l'activation et rendue à la désactivation. Sans l'IGN, les km sont estimés sur votre ordinateur.</li>
  <li><strong>Messageries web</strong> (Zulip…), seulement celles que vous ajoutez (Options → Profil et comptes → Messageries web) : à votre clic, ou au clic sur leur bouton de la barre des espaces, Thunderbird ouvre un onglet qui charge le site de la messagerie, comme le ferait un navigateur (votre session y est gardée dans votre profil Thunderbird). Argos ne lui envoie rien et ne lit pas cet onglet ; un lien vers un autre site s'ouvre dans votre navigateur habituel. Aucune autorisation supplémentaire.</li>
  <li><strong>« Ajouter à Google Agenda »</strong> sur une tâche, seulement quand vous cliquez : Argos ouvre dans votre navigateur la page de création d'événement de Google, pré-remplie avec le texte de la tâche, sa date et le nom du dossier ; c'est vous qui enregistrez, avec le compte Google connecté dans le navigateur. Argos n'écrit rien chez Google et ne met rien à jour ensuite. L'export en fichier <code>.ics</code>, lui, reste sur votre ordinateur.</li>
</ul>
<h2>Ce site</h2>
<p>Ce site ne dépose aucun cookie et ne mesure pas l'audience. Le choix d'apparence est gardé dans votre navigateur. Il est hébergé par GitHub Pages, qui peut conserver des journaux techniques (adresse IP).</p>`;

for (const [fichier, titre] of PAGES) {
  const corps = { "index.html": accueil, "installer.html": installer, "nouveautes.html": nouveautes, "confidentialite.html": confidentialite }[fichier];
  writeFileSync(`docs/${fichier}`, gabarit(fichier, titre, corps));
}
if (!existsSync("docs/.nojekyll")) writeFileSync("docs/.nojekyll", "");
console.log(`Site écrit dans docs/ (version ${derniere.version}, ${lien}).`);
