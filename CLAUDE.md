# Argos — extension Thunderbird de suivi de dossiers

Contexte pour Claude. La spec complète est dans le doc Claude « Argos — spécification de l'extension Thunderbird », et la maquette des écrans dans « Argos — maquette de l'extension Thunderbird ». Ce fichier en reprend l'essentiel.

## But

Rattacher les conversations de la messagerie académique à des **dossiers** et voir ce qui reste à traiter. Les mails ne sont jamais déplacés ni modifiés : l'extension les relie aux dossiers et y renvoie d'un clic. Tout reste local (IndexedDB dans Thunderbird) ; aucun envoi vers un service externe.

**Seule exception** (décidée le 29/11/2026), en lecture de données publiques, sans rien envoyer de l'utilisateur :
- téléchargement de l'**Annuaire de l'éducation** (data.education.gouv.fr, jeu `fr-en-annuaire-education`, Licence Ouverte), filtré sur l'académie d'Orléans-Tours ; la recherche se fait en local ;
- **fonds de carte** OpenFreeMap (style Positron, données © OpenStreetMap) : les tuiles chargées révèlent la zone affichée et l'adresse IP, rien d'autre.
- **mises à jour** (décidé le 30/11/2026) : Thunderbird lit chaque jour `updates.json` sur GitHub (`raw.githubusercontent.com`, dépôt public) et télécharge le `.xpi` depuis les Releases ; « Vérifier maintenant » (Options) lit le même fichier. La requête révèle l'adresse IP et la version de Thunderbird, aucune donnée d'Argos.

## Concepts

- **Domaine** (RPDM2, Labomaths, PPCR) → contient des **dossiers**. Chaque domaine définit ses **champs propres** (voir `src/seed.ts`).
  - RPDM2 : un dossier = un collège ou une équipe accompagnée.
  - Labomaths : un dossier = un laboratoire.
  - PPCR : un dossier = un rendez-vous de carrière.
- **Conversation** : un fil de mails, reconstitué à partir de `Message-ID`, `In-Reply-To`, `References`. On rattache toujours la conversation entière ; un mail peut en être détaché (V1, à faire).
- **Rattachement** : conversation ↔ dossier, avec un état : À traiter, En attente, Pour info, Fait. Une conversation peut être dans plusieurs dossiers. **Toujours un dossier** : pas de rattachement à un domaine seul (décision du 29/11/2026). Chaque domaine a un dossier **Général** (`Domaine.dossierGeneralId`, créé par `assurerDossierGeneral`) qui reçoit les conversations du domaine pas encore attribuées à un dossier. Il n'est **jamais affiché comme un dossier** : ni dans l'arbre, ni sous le nom « Général » (popup, bandeau, Aujourd'hui montrent le nom du domaine ; la popup le propose comme « à attribuer plus tard »). Cliquer sur le domaine ouvre sa page : description (`Domaine.description`, saisie aussi dans le formulaire du domaine), conversations à attribuer (« Attribuer… »), liste des dossiers. Général ne se modifie pas et ne se supprime qu'avec son domaine. « Déplacer… » fait passer une conversation d'un dossier à un autre du même domaine.
- **Champs propres** (types : Texte, Texte long, Date, Liste, Liste à choix multiples, Oui / non, Lien, Établissement, Personne, Liste de personnes (JSON `[{email, role}]`, rôles suggérés dans `options`) ; valeurs toujours en chaîne, voir `ChampPropre` dans types.ts) : fixés à la création du domaine. Un champ date peut être marqué **échéance** (`ChampPropre.echeance`, modifiable à tout moment) : le dossier non clos remonte dans Aujourd'hui de N jours avant à N jours après la date (réglage `delaiEcheanceJours`, 7 par défaut). Ensuite on peut en ajouter, les renommer, les réordonner ; pas en retirer ni changer leur type (vérifié dans `modifierDomaine`). Les anciens champs retirés avant cette règle restent masqués (`ChampPropre.masque`), valeurs conservées.
- **Champs masqués d'un dossier** (04/12/2026) : `Dossier.champsMasques` (identifiants), choisi à la création (« × ») ou dans la fiche (« Champs… »). Affichage de ce dossier seulement : valeur gardée, domaine et autres dossiers inchangés (la règle « pas de retrait » tient). Une échéance masquée ne remonte plus ; un établissement masqué sert toujours (carte, suggestions). À ne pas confondre avec `ChampPropre.masque`.
- **Suppressions** (les mails ne sont jamais touchés) : supprimer un dossier fait passer ses conversations dans le Général du domaine (champs et notes perdus) ; supprimer un domaine supprime ses dossiers et leurs rattachements, et une conversation qui n'est plus dans aucun dossier n'est plus suivie (confirmation : retaper le nom du domaine). Depuis le 01/12/2026, aucun domaine n'est créé au premier lancement : l'onglet s'ouvre sur l'**accueil** (`runtime.onInstalled` « install » ; vue `accueil` tant qu'aucun domaine n'existe ; « Revoir les premiers pas » dans Options (requête `ouvrirPremiersPas`) ; essai sans rien enregistrer : `dossiers.html?accueil=1`). RPDM2, Labomaths et PPCR sont des modèles (`modeles.ts`). Le réglage `initialise` reste posé au premier lancement.
- **États d'un dossier** : actif, en veille, clos, **archivé** (`archive`, 04/12/2026) : hors de l'arbre, du tableau et de la carte du domaine, des suggestions, d'Aujourd'hui, de l'annuaire et de la fiche d'établissement ; ses conversations ne sont plus suivies (`suivreMail` les ignore si elles ne sont que dans des dossiers archivés, et « À classer » ne les compte plus comme suivies : une relance y apparaît). Retrouvé par la recherche et la section « Archives » de la page du domaine ; « Désarchiver » rend l'état d'avant (`Dossier.etatAvantArchive`, actif par défaut).
- **Annuaire** (29/11/2026) : une fiche par adresse e-mail (`Contact`, store `contacts`, base v3), **globale** (valable dans tous les dossiers) : nom, prénom, téléphone, et **plusieurs rôles** (fonction + lieu). Les adresses sont collectées dans les mails suivis (`collecterContacts`, appelé par `creerOuCompleterConversation`) : expéditeur, À, Cc — jamais Cci. Exclus : les identités de l'utilisateur, les adresses automatiques (`NE_PAS_REPONDRE`) ; **diffusion large** (en-têtes `List-*` / `Precedence: bulk`, ou plus de 15 destinataires, réglable) : seul l'expéditeur est gardé. Les conversations antérieures sont collectées à la première consultation (`completerContacts`, via `contactsVus`). Le lien personne ↔ dossier est **déduit** des conversations (jamais saisi) ; une adresse peut être retirée d'un dossier (`Dossier.adressesRetirees`) ou ignorée partout (`Contact.ignore`). Visible : section « Interlocuteurs » de la fiche, entrée « Annuaire » de l'arbre (recherche, filtre par domaine, export CSV / vCard), fiche d'une personne, expéditeur dans le bandeau. Carnet d'adresses Thunderbird (permission `addressBooks` en écriture) : plus tard.
- **Établissements** (29/11/2026) : annuaire des établissements de l'académie d'Orléans-Tours, **second degré et services** (Collège, Lycée, EREA, Service Administratif, CIO : ~678). Store `etablissements` (base v4, clé = UAI), **hors sauvegardes** (retéléchargé : au premier lancement puis tous les 30 jours, ou bouton « Mettre à jour »). Les sections (SEGPA, SEP, SGT) sont gardées mais masquées par défaut. Ponts : (a) une adresse `ce.<UAI>@ac-orleans-tours.fr` est reconnue comme l'établissement (bandeau, fiche du contact) ; (b) un rôle peut désigner un établissement (`Role.uai`) ; (c) type de champ propre « Établissement » (valeur = UAI). Exception à la règle des champs : un champ **texte** existant peut devenir « Établissement » (conversion unique, `convertirEnEtablissement` : valeurs reconnues sans ambiguïté → UAI, les autres restent « à revoir »). Depuis le 01/12/2026, un champ nommé « Établissement » est **toujours** de ce type (migration vers le format 2, et forcé par `validerDomaine`) ; les valeurs encore en texte sont reconnues par `reconnaitreEtablissements` au démarrage, après chaque téléchargement de la liste, après un import ou une restauration.
- **Carte** : MapLibre GL JS **5.24.1** (4.7.1 jusqu'à la RC7, quittée pour la faille GHSA-jrc7-96c5-q579), variante CSP + worker local (`src/carte.ts`, chargé à la demande) ; points regroupés en pastilles numérotées selon le zoom (cluster natif) ; positions identiques écartées en cercle. Sans WebGL, la page reste utilisable (message à la place de la carte).
- **À classer** (02/12/2026, 1.0.0-rc.7) : vue de l'arbre (sous Aujourd'hui, compteur) listant les mails des boîtes de réception et des Envoyés (`folders.query({ specialUse })`, tous comptes) des N derniers jours (réglage `joursAClasser`, 14 par défaut, 60 au plus), et pas avant la date de début si elle est plus récente (réglage `debutAClasser`, AAAA-MM-JJ à 0 h, vide par défaut ; « Classer à partir du » dans la vue ou Options) qui ne sont dans aucune conversation suivie. Relus à chaque demande (`aClasser` dans background.ts), rien n'est stocké des mails. Regroupés en fils par leurs références (`getFull`, en-têtes gardés en mémoire pour la session). Diffusions (listes, plus de destinataires que le seuil, adresses automatiques) repliées à part. Suggestions de dossiers (`suggerer`) : adresse `ce.<UAI>` ou rôle dans un établissement désigné par un champ Établissement, personne présente dans les conversations d'un dossier. « Classer » (`classer`) = rattacher chaque mail, du plus ancien au plus récent. État par défaut : « En attente » si j'ai écrit le dernier mail, sinon « À traiter ». « Écarter » : Message-ID gardés dans le réglage `ecartes` (oubliés après 90 jours). Un fil revient si un nouveau mail y arrive. Un mail dont les références mènent à une conversation suivie (arrivé Thunderbird fermé) est rattrapé par `suivreMail`. Aucune permission en plus.
- **Documents** (02/12/2026, 1.0.0-rc.7) : section de la fiche (pas sur la page du domaine, décidé le 02/12/2026) listant les pièces jointes des mails des conversations du dossier (`documentsDuDossier` : `messages.listAttachments`, mémorisé par mail pour la session ; rien n'est stocké). Doublons (nom + taille) regroupés sur le plus ancien. Masqués par défaut : images avec `contentId` ou `contentDisposition: inline` (TB 128 / 135), `.ics`, `.vcf`, `winmail.dat`. Ouverture : `messages.openAttachment(id, partName, tabId de l'onglet)`, comportement natif de Thunderbird ; miniatures des images par `getAttachmentFile` côté page. Pas de tri (décidé le 02/12/2026). Fiche : sections pliables (`sectionRepliable`, état dans `localStorage`), ordre Notes, Conversations, Interlocuteurs (ex-« Protagonistes »), Documents, Liens.
- **Liens** (02/12/2026, 1.0.0-rc.7) : section de la fiche (pas sur la page du domaine) listant les liens http(s) du texte propre des mails du dossier (`liensDuDossier` : `listInlineTextParts`, HTML parcouru avec `DOMParser` jusqu'au premier bloc cité, sinon texte brut via `separerCitation` ; mémorisé par mail pour la session). Une adresse regroupée ; Outlook Safe Links décodés ; désinscriptions ignorées. Signature = même expéditeur dans au moins 3 mails du dossier (`SEUIL_SIGNATURE`) : masqué par défaut. Catégories par domaine (`CATEGORIES_LIENS`). Ouverture par `ouvrirDansNavigateur`. Pas de favicon (ce serait contacter chaque site).
- **Comptes** (03/12/2026) : `listerComptes` (`accounts.list`, hors dossiers locaux / RSS / news) + réglage `comptes` (clé = adresse de la première identité, **jamais** l'id Thunderbird `account1`, propre à chaque ordinateur → `suivi`, `nom` court, `couleur` ; défauts : suivi, « Académie » / « Université » d'après l'adresse, palette). Un compte non suivi est exclu d'« À classer » seulement ; les conversations rattachées restent suivies sur tous les comptes. `Conversation.comptes` (clés) rempli par `creerOuCompleterConversation`, relevé une fois pour les anciennes (`assurerComptes`). Pastille de compte (avec plusieurs comptes) : dans « À classer », dans le fil, et sur une ligne de conversation seulement si le compte diffère du compte de référence (compte habituel du domaine, sinon compte par défaut de Thunderbird). Filtre par compte partagé par Aujourd'hui et À classer (`localStorage`). `Domaine.compteHabituel` : double le score des dossiers du domaine dans les suggestions et, à défaut, propose le domaine « à attribuer plus tard ».
- **Recherche** (04/12/2026) : vue `recherche` dès 2 caractères (l'arbre filtre toujours) ; `rechercher` dans background.ts : mots sans accents, tous présents. Données d'Argos toujours ; documents, liens et texte propre des mails (`textesLus`) seulement depuis les caches de la session, ou après « Chercher aussi dans… » (`complet` : relit les mails de tous les dossiers). Le corps complet des mails n'est pas cherché au-delà du texte propre (citations exclues).
- **Relance** : une conversation « En attente » sans réponse depuis 7 jours (réglable) remonte dans la vue Aujourd'hui.
- **Suivi automatique** (`suivreMail` dans background.ts) : un mail reçu dans une conversation suivie la repasse « À traiter », quel que soit son état. Un mail envoyé par l'utilisateur (repéré dans les dossiers Envoyés via `folders.onFolderInfoChanged`, ou un mail reçu dont l'auteur est une de ses identités) passe « À traiter » et « Pour info » en « En attente » ; « Fait » ne bouge pas. Un état choisi après la date du mail est respecté (rejouer un mail ne change rien). Pas de permission `compose`.

## Décisions

- Comptes (03/12/2026, remplace « messagerie académique seule ») : tous les comptes de messagerie de Thunderbird (ex. académie + université). Voir **Comptes** dans Concepts.
- Manifest V3, Thunderbird 128 ESR minimum. Doit fonctionner sur Mac et Windows (rien de spécifique à un OS).
- IA (Albert, l'IA de l'État) : reportée en V3. Prévoir une interface « assistant » interchangeable, rien de plus pour l'instant.

## Architecture

| Fichier | Rôle |
| --- | --- |
| `public/manifest.json` | Permissions et points d'entrée |
| `src/background.ts` | Seul accès au stockage ; espace « Dossiers », menu clic droit, enregistrement du bandeau, suivi des réponses (`onNewMailReceived`), traitement des requêtes |
| `src/db.ts` | Petite couche IndexedDB (stores : domaines, dossiers, conversations, rattachements) |
| `src/messages.ts` | Protocole de messages pages ↔ arrière-plan |
| `src/banner.ts` | Bandeau injecté en haut du mail affiché (build IIFE séparé) |
| `popup.html` + `src/popup.ts` | Rattachement : recherche clavier, choix de l'état, création de dossier |
| `dossiers.html` + `src/dossiers.ts` | Onglet « Mes dossiers » : arbre domaines → dossiers, fiche |
| `src/vue-options.ts` | Vue Options de l'onglet (gabarit `<template id="tpl-options">` dans dossiers.html) : sommaire à la place de l'arbre, quatre groupes colorés (Démarrage, Suivi des mails, Annuaire, Données ; couleurs `--g` par `data-groupe`, violet = `--violet` de themes.css), cartes avec icône (`data-icone`) ; réglages, premiers pas, sauvegarde, mises à jour |
| `options.html` + `src/options.ts` | Entrée « Options » du gestionnaire des modules (`options_ui`) : renvoie à la vue Options de l'onglet (requête `ouvrirOptions`) puis se ferme (`tabs.getCurrent` + `tabs.remove`) |
| `src/carte.ts` | Carte MapLibre (fond OpenFreeMap, regroupement des points), importée dynamiquement |
| `src/editeur-markdown.ts` | Éditeur des textes libres (notes, description du domaine, champs « Texte long ») : aperçu / saisie, barre d'outils, cases à cocher cliquables, liens par `definirOuvertureLiens` |
| `src/rendu-markdown.ts` | Rendu Markdown (markdown-it, MIT, `html: false`, `breaks: true`) + LaTeX (KaTeX, MIT ; règles `$…$` / `$$…$$` maison, « $ » collé à la formule) ; images jamais chargées ; importé à la demande. Polices KaTeX : woff2 seulement (plugin dans vite.config.ts) |
| `src/domaine-rapide.ts` | Création rapide d'un domaine pendant un classement (« Classer… », popup, clic droit) |
| `src/suggestions.ts` | Liste de suggestions sous une saisie (`avecSuggestions`), à la place de `<datalist>` (non stylable dans Thunderbird) |
| `src/modeles.ts` | Modèles de domaine proposés à la création (« Partir de ») : pré-remplissent le formulaire, sans lien gardé |
| `src/sauvegarde.ts` | Export / import JSON côté page (téléchargement, confirmation, sauvegarde avant import) |
| `src/themes.css` | Les quatre apparences (native, DSFR, moderne, croquis) en variables CSS, plus quelques règles propres à chacune ; polices incluses |
| `src/croquis.ts` | Apparence « Croquis » : annotations `rough-notation` (import dynamique) sur les éléments marqués `data-croquis`, reposées par `poserCroquis` ; coche de « Fait » |
| `src/apparence.ts` + `public/apparence-init.js` | Applique l'apparence (`data-theme` sur `<html>`) : avant l'affichage depuis `localStorage`, puis recalée sur le réglage `apparence` |
| `src/icones.ts` | Icônes SVG (tracés Lucide, ISC) : `icone(nom, taille)` |
| `src/migrations.ts` | Format des données (`SCHEMA_DONNEES`) et migrations, communes au démarrage et à l'import |
| `scripts/publier.mjs` + `updates.json` | Publication d'une version : `.xpi` + entrée dans `updates.json` (lu par Thunderbird via `update_url`) |

Règles :
- Une seule page Argos (décidé le 02/12/2026) : toute nouvelle page est une **vue de l'onglet « Mes dossiers »** (comme Options), jamais un autre onglet. Restent à part : la popup de rattachement, la petite fenêtre du clic droit, le bandeau du mail, et la page de renvoi `options.html`.
- Lien d'un champ : ouvert par `windows.openDefaultBrowser` (MV3, sans permission). Les pages ne touchent jamais IndexedDB directement : elles passent par `envoyer()` (messages.ts) et `traiter()` (background.ts).
- Les mails sont repérés par leur `headerMessageId` (stable quand un mail est déplacé), jamais par leur `id` numérique Thunderbird, qui n'est valable que pendant la session.
- Les API de liste renvoient un tableau en MV2 et un objet `{ messages, id }` en MV3 : passer par `enTableau()`.
- Permissions : `accountsRead`, `messagesRead`, `scripting`, `menus`, rien d'autre. Le bandeau (`scripting.messageDisplay`) n'exige que `scripting` + `messagesRead` ; `accountsRead` est exigée par `messages.onNewMailReceived`. Aucune permission d'écriture (`messagesModify*`, `messagesUpdate`, `messagesMove`, `messagesDelete`, `compose*`) : l'extension ne modifie, ne déplace, ne supprime ni n'envoie aucun mail. Pas de `storage` (IndexedDB n'en a pas besoin) ni de `tabs` (seul `tab.id` est lu).
- Apparence (30/11/2026) : quatre thèmes au choix dans Options (« Native Thunderbird » par défaut, « Inspirée du DSFR », « Application moderne », « Croquis »). Aucune couleur, police ou taille en dur dans `styles.css` : tout passe par les variables de `themes.css`. Mode sombre (système) pour l'apparence native seulement. Le bandeau reprend les couleurs du thème (polices du système). DSFR : sans la police Marianne ni le bloc-marque (réservés aux sites de l'État). Polices incluses : Inter et Source Sans 3 (OFL 1.1, `@fontsource-variable`, sous-ensemble latin). Icônes : Lucide (ISC), pas d'emoji. **Croquis** (03/12/2026) : variables de « moderne » sauf les couleurs (rabattues ; celles des domaines sont adoucies par `filter`, données inchangées), clair seulement, Caveat (OFL 1.1, `@fontsource-variable/caveat`, sous-ensemble latin) pour les titres de domaines, « Aujourd'hui », « À classer » et les compteurs ; `rough-notation` **0.5.1 figée** (MIT ; graine fixée par son champ privé `_seed`). Traits : dossier sélectionné souligné (arbre), « à traiter » entouré (tableau du domaine), échéance d'aujourd'hui à 3 jours surlignée, coche quand une conversation passe à Fait. Ils sont reposés à la fin d'`afficherArbre` et d'`afficherContenu`, retirés au changement de thème (`MutationObserver`), sans animation avec `prefers-reduced-motion`. Cadres des champs, boutons et cartes : `border-image` (`src/cadres/*.svg`, produits par `scripts/cadres-croquis.mjs`, graine fixe, couleurs fixées dans le script) ; un raccourci `border` plus spécifique l'annulerait. Le parent d'un élément annoté doit être positionné. Le bandeau prend les couleurs de Native.
- Mises à jour et données (30/11/2026) :
  - l'id `argos@arnaud.local` ne doit **jamais** changer : la base IndexedDB y est liée (un autre id = base vide). Désinstaller efface aussi la base : toujours mettre à jour par-dessus.
  - Changement de **structure** (store, index) : `DB_VERSION` + `onupgradeneeded` dans `db.ts`. Réorganisation du **contenu** : une migration dans `migrations.ts` (`SCHEMA_DONNEES` + 1), appliquée au démarrage (`migrerSiBesoin`, après une copie, remplacement atomique) et à l'import d'une sauvegarde ancienne (le champ `version` d'une sauvegarde = son format). Ne jamais lire des données sans passer par là.
  - Copies automatiques (store `instantanes`, base v5, 5 gardées, hors sauvegardes) : avant une mise à jour (`runtime.onUpdateAvailable`), une migration, un import, une restauration. Options : télécharger ou restaurer une copie.
  - `onUpdateAvailable` a un écouteur, donc Thunderbird n'installe la nouvelle version qu'au prochain démarrage (ou au déchargement de l'arrière-plan) ; « Installer maintenant » appelle `runtime.reload()`. `runtime.requestUpdateCheck` n'existe pas dans Thunderbird : « Vérifier maintenant » lit `updates.json` et renvoie au gestionnaire des modules.
  - Les requêtes des pages et le suivi des mails attendent `donneesPretes` (migration + préparation) dans background.ts.
  - Vérifié dans Thunderbird le 30/11/2026 (0.99.3 → 0.99.4 depuis GitHub) : copie prise par l'ancienne version, données intactes. « Rechercher des mises à jour » (gestionnaire des modules) installe tout de suite, sans attendre le redémarrage. Une page Options ouverte pendant la mise à jour reste affichée : elle le signale et propose de se recharger.
- `messenger` est typé `any` (`src/env.d.ts`) : ajouter des types au fil de l'eau.

## Versions

Numéros selon SemVer, `MAJEUR.MINEUR.CORRECTIF` :
- **correctif** (1.0.1) : corrections seules, rien de nouveau ;
- **mineur** (1.1.0) : nouvelles fonctions, compatibles (les données sont migrées sans perte) ;
- **majeur** (2.0.0) : rupture (ex. une sauvegarde exportée ne peut plus être relue par l'ancienne version, une fonction retirée).

Versions candidates (RC) : `X.Y.Z-rc.N` dans package.json et le CHANGELOG. Le `version` du manifest n'accepte que 1 à 4 nombres séparés par des points (pas de « -rc.1 ») et doit **augmenter** à chaque publication (Thunderbird compare les nombres). Équivalent manifest d'une RC : la version précédente suivie de `.99.N`, qui reste en dessous de la version finale :

| package.json / CHANGELOG | manifest | tag Git / Release |
| --- | --- | --- |
| `1.0.0-rc.N` | `0.99.N` (déjà publiées) | `v0.99.N` (pre-release) |
| `1.0.0` | `1.0.0` | `v1.0.0` |
| `1.0.1` | `1.0.1` | `v1.0.1` |
| `1.1.0-rc.N` | `1.0.99.N` | `v1.0.99.N` (pre-release) |
| `2.0.0-rc.N` | `1.99.99.N` | `v1.99.99.N` (pre-release) |

Le tag et le nom du `.xpi` suivent toujours le manifest (c'est lui que `updates.json` référence). Un correctif n'a pas besoin de RC. Une RC sert à tester avant de diffuser : tous les Thunderbird qui ont Argos la reçoivent (pas de canal « bêta » séparé).

**CHANGELOG.md** (Keep a Changelog, en français) : chaque changement visible va dans `[Non publié]` au moment où il est commité (rubriques Ajouté, Modifié, Corrigé, Retiré, Données, Confidentialité). À la publication, `[Non publié]` devient `[<version package.json>] — <date> (manifest <version>)` ; `npm run publier` refuse de publier sans cette section et affiche les notes à coller dans la Release.

Publier (depuis la RC3, la première avec `update_url`) :
1. CHANGELOG + version (manifest + package.json), commiter, fusionner ;
2. `npm run publier` (construit `argos-<version>.xpi`, met à jour `updates.json`) ;
3. pousser le code ;
4. Release GitHub `v<version manifest>` avec le `.xpi`, notes du CHANGELOG, « pre-release » pour une RC, **Publish** (pas brouillon) ;
5. seulement ensuite : commiter et pousser `updates.json` (sinon Thunderbird trouve l'annonce avant le fichier : 404, il réessaie le lendemain). Ne pas reconstruire le `.xpi` entre 2 et 4 (empreinte dans `updates.json`).

## Commandes

```
npm install
npm run build      # → dist/ (à charger dans Thunderbird)
npm run watch      # rebuild à chaque modification (le bandeau n'est pas inclus : relancer npm run build)
npm run typecheck
npm run xpi        # → argos.xpi
npm run publier    # → argos-<version>.xpi + updates.json (voir Versions)
```

Tester : Thunderbird → Outils → Outils de développement → Déboguer les modules → Charger un module temporaire → `dist/manifest.json`. Après chaque build, cliquer « Recharger ». Les erreurs de l'arrière-plan sont dans « Examiner » ; celles des pages dans leur propre console.

## Avancement

Le squelette fonctionne de bout en bout pour : création des domaines au premier lancement, espace « Dossiers », bandeau, popup de rattachement, création de dossier, suivi des réponses.

Fait et vérifié dans Thunderbird (29/11/2026) : vue Aujourd'hui (à traiter + relances au-delà du délai), fil des conversations dans la fiche, changement d'état en un clic, ouverture du dernier mail d'une conversation (`messages.query({ headerMessageId })` puis `messageDisplay.open`). Fiche éditable (champs propres, notes, état du dossier, enregistrement automatique) et formulaire « Nouveau dossier ». Bandeau : état modifiable, lien vers la fiche, « + Autre dossier » (ouvre la popup), rafraîchi après un rattachement. Retrait d'un rattachement (« × », bandeau et onglet). Vue d'ensemble d'un domaine (ses dossiers, à traiter / en attente). Dossier « Général » par domaine, « Déplacer… » ; les anciens rattachements au domaine seul sont repris dans « Général » au démarrage (`migrerRattachementsAuDomaineSeul`, seed.ts). Suivi automatique des réponses reçues et des envois (voir Concepts). Domaines : création, modification (règle des champs), page du domaine (présentation, à attribuer, dossiers), suppression d'un dossier et d'un domaine. Export / import JSON (menu « ⋯ », sauvegarde automatique avant import, remplacement atomique). Création d'un dossier depuis son domaine (arbre, page du domaine, recherche). Page Options (délai de relance réglable, sauvegarde), affichée par le bouton « Options » de l'onglet (tests détaillés à faire en production). Fil dépliable des mails d'une conversation (`filDeConversation`), avec aperçu du texte. Clic droit sur la liste des mails : rattacher toute la sélection (petite fenêtre `popup.html?selection=1`, `rattacherPlusieurs`).

Pièges rencontrés :
- **Base effacée (03/12/2026)** : « Retirer » le module temporaire de débogage, puis installer le `.xpi` par-dessus, dans le profil principal = désinstallation ; Thunderbird a effacé la base d'Argos (copies automatiques comprises, elles sont dans la même base) et la nouvelle installation a reçu un autre identifiant interne (base vide). Règles : déboguer **uniquement** dans le profil `argos-test` ; dans le profil principal, mettre à jour par la mise à jour automatique (ou « Rechercher des mises à jour »), jamais en désinstallant. D'où le rappel de sauvegarde (réglages `rappelSauvegardeJours`, `derniereSauvegarde`, `rappelSauvegardeReporte`).
- `References` gonflé par le webmail académique (Messenger Express) : il y ajoute, semble-t-il, un Message-ID par brouillon enregistré (environ un par minute de rédaction). Un fil de 5 mails peut citer une quarantaine d'identifiants jamais envoyés. Ne pas en déduire des « mails manquants » ; on les garde dans `Conversation.messageIds` (une réponse peut citer un brouillon).
- Relever les mails : aucune API MV3 ne déclenche le « Relever » de Thunderbird (vérifié le 02/12/2026). L'arrière-plan prévient l'onglet après chaque suivi (`avis:mailsArrives`) ; l'onglet se met à jour (`rafraichirVue`, fiche : conversations seules) ; « Actualiser » vide aussi les caches de session (`viderCaches`).
- Bandeau ↔ pages : le bandeau parle à l'arrière-plan par `runtime.sendMessage` ; pour le prévenir d'un changement, utiliser `tabs.sendMessage(tabId, …)` (types `Avis` dans messages.ts). Les pages qui écoutent `runtime.onMessage` doivent renvoyer `undefined` pour tout ce qui ne les concerne pas, sinon elles répondent à la place de l'arrière-plan.
- Bandeau : `confirm()` et `alert()` ne marchent pas dans le document du mail (Thunderbird les bloque, sans erreur). Confirmer dans le bandeau lui-même.
- `spaces.create` : le nom n'accepte que lettres, chiffres et `_` (un tiret fait échouer la création). `spaces.open` prend l'id numérique de l'espace (le retrouver avec `spaces.query({ name, isSelfOwned: true })`), pas son nom.

Reste à faire pour la V1 :
8. Vérifier le comportement sur Windows (par l'utilisateur, une fois la version candidate (RC) prête).

V2 : règles de suggestion, pièces jointes regroupées, étiquettes Thunderbird en option, archivage d'un dossier clos.
- Étiquettes (décidé le 29/11/2026 : plus tard) : seul moyen de marquer la liste des mails (aucune API de colonne). Par domaine seulement (pas par dossier), option désactivée par défaut, permissions `messagesTags` + `messagesUpdate` demandées à l'activation (`optional_permissions`, à vérifier). C'est une exception à la règle « aucune permission d'écriture » : à acter dans Règles au moment de la faire. Points : étiqueter chaque mail du fil (et les réponses), retirer à « × » / « Déplacer », étiquettes IMAP probablement synchronisées sur le serveur, laissées sur les mails si on désinstalle.
À faire si le besoin se confirme en production (décidé le 29/11/2026) : **détacher un mail de sa conversation**. Cas visé : quelqu'un répond à un vieux mail pour parler d'autre chose ; le mail rejoint l'ancienne conversation (références), apparaît dans le mauvais dossier et en change l'état. Difficultés : retrouver la conversation par le parent le plus proche (In-Reply-To, puis References de la fin vers le début) au lieu du plus ancien, et mémoriser les Message-ID détachés pour que les réponses suivantes ne les ramènent pas dans l'ancienne conversation. En attendant : « × » puis rattachement manuel.

Plus tard (décidé le 30/11/2026) : **accorder Argos et le thème de Thunderbird**. Sens recommandé : l'apparence Native suit le thème actif (`theme.getCurrent()` + `theme.onUpdated`, sans permission d'après la doc MV3 : à vérifier à l'essai ; couleurs `frame`, `toolbar*`, `sidebar*`, `popup*`, `tab_line`, `properties.color_scheme`) ; thème « Système » : pas de couleurs, garder Native + `prefers-color-scheme`. Sens inverse déconseillé : `theme.update()` exige la permission `theme` et remplace le thème de l'utilisateur ; à la rigueur des thèmes statiques assortis, publiés à part (un thème statique ne peut contenir aucune logique).

Plus tard (demandé le 29/11/2026) : **synchroniser les données Argos entre deux Thunderbird sur deux machines**. Aujourd'hui : export / import manuel (remplace tout). Pistes à étudier, en respectant « aucun envoi vers un service externe » :
- un dossier caché « Argos » sur le serveur IMAP académique (qui détient déjà les mails), contenant un mail technique avec le JSON ; demande des permissions d'écriture (création de dossier, import de message) : exception à acter ;
- un fichier dans un dossier déjà synchronisé (Nextcloud, apps.education.fr…) : l'extension ne peut pas écrire un fichier arbitraire sans passer par l'utilisateur (téléchargement / sélection de fichier) ;
- `storage.sync` n'est pas synchronisé par Thunderbird : à écarter.
Dans tous les cas il faut une **fusion** (les deux machines modifient), pas un remplacement : horodater chaque objet (`modifieLe`) et garder le plus récent, gérer les suppressions. Les mails sont repérés par `Message-ID`, donc les conversations se retrouvent d'une machine à l'autre.

Plus tard, à préciser (demandé le 02/12/2026) : **page de présentation d'Argos** (pour le dépôt GitHub, dans le module, et une page web avec le téléchargement des versions).

V3 : Albert (résumés, actions, suggestions), avec domaines exclus (PPCR notamment).

## Style

Code et commentaires en français pour le métier (noms des concepts), interface en français. TypeScript strict, pas de framework pour l'instant ; React seulement si l'onglet le justifie.
