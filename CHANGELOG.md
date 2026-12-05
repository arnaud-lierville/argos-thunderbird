# Journal des modifications

Toutes les évolutions notables d'Argos, de la plus récente à la plus ancienne.

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) ; numéros de version selon [SemVer](https://semver.org/lang/fr/) (voir « Versions » dans CLAUDE.md). Chaque titre donne la version (celle de `package.json`), sa date et, entre parenthèses, la version vue par Thunderbird (manifest) quand elle diffère.

Rubriques : **Ajouté**, **Modifié**, **Corrigé**, **Retiré**, **Données** (format, migrations : ce qui touche vos données), **Confidentialité** (ce qui sort de l'ordinateur, permissions).

## [Non publié]

### En bref
- [ciseaux] **Détacher un mail** : une réponse hors sujet quitte sa conversation d'un clic.
- [etincelles] **Argos apprend** : il propose des règles d'après vos classements et met en pause celles qui se trompent.
- [drapeau] **Classer depuis le mail** : le bandeau propose le dossier probable, la fenêtre montre aussi vos dossiers récents.
- [palette] **Icônes de domaine** : 28 au choix, à la place de la pastille de couleur.
- [liste] **Arbre filtré** : dossiers actifs, en veille ou tous.
- [actualiser] **Annuler** : un message confirme chaque action sur une conversation, avec « Annuler ».
- [cadeau] **Quoi de neuf** : cet écran, après chaque mise à jour.

### Ajouté
- Bandeau du mail : sur un mail qui n'est dans aucun dossier, « Classer dans … ? » propose le ou les dossiers probables (mêmes suggestions et règles qu'« À classer » ; pleine : sûre, pointillés : probable). Un clic ouvre la fenêtre de rattachement avec ce dossier choisi : rien n'est rattaché sans validation.
- Fenêtre de rattachement : avant toute recherche, les suggestions pour ce mail, puis les 5 dossiers où vous avez classé ou changé un état en dernier, puis tous les dossiers. Entrée ne valide d'office qu'une suggestion sûre (ou le dossier choisi dans le bandeau).
- Icône de domaine, facultative : 28 icônes au choix dans le formulaire du domaine (les modèles en proposent une). Elle remplace la pastille de couleur devant le nom du domaine (arbre, popup, bandeau, Aujourd'hui, À classer, en-têtes).
- Arbre : filtre des dossiers par état (Actifs, + en veille, Tous), gardé d'une session à l'autre ; sans effet pendant une recherche.
- Règles intégrées (Options → Règles) : les suggestions qu'Argos fait de lui-même (adresse d'un établissement, rôle dans un établissement, personne déjà dans un dossier, compte habituel du domaine) et le repli des diffusions, chacune avec un interrupteur.
- Règles proposées : quand 3 conversations du même expéditeur (ou de la même liste de diffusion) ont été classées à la main dans le même dossier, jamais ailleurs ni corrigées, « À classer » propose d'en faire une règle (« Créer la règle », « Ajuster… », « Pas maintenant » : 30 jours, « Jamais »).
- Montée en confiance : une règle « Proposer » suivie 5 fois sans refus ni correction peut passer en « Classer automatiquement » (proposé dans « À classer » ; c'est vous qui décidez).
- Mise en pause : une règle « Classer automatiquement » dont 2 conversations ont été déplacées ou retirées dans les 7 jours après leur classement se met en pause ; Aujourd'hui le signale (« Revoir la règle… »). Sortir une conversation du dossier « à attribuer plus tard » n'est pas une erreur.
- Bilan (Options → Règles) : pour chaque règle, classements, suggestions suivies, corrections, dernière utilisation, « inutilisée depuis 90 jours » ; pour chaque sorte de suggestion, affichées, suivies, refusées.
- Fenêtre de rattachement : « Toujours classer ainsi… » après un rattachement ouvre une règle pré-remplie dans l'onglet Argos.
- Toasts : après un changement d'état, un retrait (×), un déplacement, un classement ou un détachement, un message en bas à droite de l'onglet dit ce qui vient d'être fait, avec « Annuler » (tant que rien d'autre n'a touché ces conversations). Un détachement fait depuis le bandeau s'y annonce de même.
- « Quoi de neuf » : après une mise à jour, l'onglet Argos s'ouvre une fois sur les nouveautés des versions installées depuis la précédente, en quelques cartes, avec des confettis (sauf si le système demande moins d'animations) et une phrase sur vos données (intactes ou converties, copie faite avant). Tout le détail reste dépliable. Notes intégrées à l'extension : rien n'est téléchargé. À revoir dans Options → Version et mises à jour.
- Détacher un mail de sa conversation, quand quelqu'un a répondu à un vieux mail pour parler d'autre chose : « Détacher ce mail… » dans le bandeau, ou les ciseaux d'un mail dans le fil de la fiche. Les réponses que ce mail a reçues partent avec lui (la confirmation les liste). Ensuite, « Détacher et classer ailleurs… » ou « Détacher (à classer plus tard) » : ils restent dans « À classer », en tête et marqués « Détaché », même anciens ou rangés hors de la boîte de réception, jusqu'à ce qu'ils soient classés ou écartés. Les réponses à venir ne rejoignent plus l'ancienne conversation ; si ces mails en avaient changé l'état, elle reprend celui d'avant (pour les mails arrivés après cette mise à jour), sauf s'il a été choisi à la main depuis. Les mails ne sont pas modifiés.

### Modifié
- Arbre : les dossiers clos sont affichés par défaut (filtre « Tous ») ; « Actifs » ou « + en veille » les masquent.
- Toute modification de règle (création, modification, ordre, suppression, règle intégrée, suggestion écartée ou rétablie, pause, passage en automatique) recalcule aussitôt « À classer » et les suggestions des bandeaux affichés.
- Conversations : un mail rejoint la conversation de son parent le plus proche (le mail auquel il répond), et non plus la première conversation que citent ses références.

### Données
- Domaine : nouveau champ facultatif `icone`. Format inchangé (2) ; une sauvegarde relue par une version antérieure ignore l'icône.
- Nouveaux réglages : `journalClassement` (90 jours : conversation, dossier, règle ou suggestions affichées, adresse de l'expéditeur, List-Id ; jamais l'objet ni le contenu des mails), `propositionsRegles`, `reglesIntegrees`. Règle : champs facultatifs `modifieLe`, `pauseAuto`, `promotionRefusee`, `promotionReporteeLe`. Format inchangé (2).
- Nouveau réglage `detachesAClasser` (mails détachés pas encore classés). Conversation : champ facultatif `detaches` (mails détachés) ; rattachement : `suiviAuto` (les 10 derniers changements d'état faits à l'arrivée d'un mail). Format inchangé (2) ; une version antérieure les ignore (elle laisserait une réponse rejoindre l'ancienne conversation).

## [1.0.0] — 2026-12-05

Première version stable : celle de la 1.0.0-rc.10, vérifiée sur Mac et sous Windows, avec deux corrections. Format des données inchangé (2).

### En bref
- [coche] **Version stable** : vérifiée sur Mac et sous Windows.
- [drapeau] **Suggestions plus justes** : votre compte principal ne propose plus un domaine pour chaque mail.

### Corrigé
- Suggestions : « à attribuer plus tard » d'après le compte habituel n'est plus proposé que pour un compte réservé à un domaine : ni le compte par défaut de Thunderbird (il reçoit de tout), ni un compte habituel de plusieurs domaines (chaque mail les proposait tous). Ces domaines gardent la priorité quand une personne ou un établissement les suggère.
- À classer : un nom de suggestion trop long débordait sur le bord de sa pastille ; il se termine maintenant par « … » (nom complet dans l'infobulle).

## [1.0.0-rc.10] — 2026-12-04 (manifest 0.99.10)

Règles de classement, suggestions plus sûres et corrigeables, site de présentation, licence EUPL 1.2. Format des données inchangé (2).

### Ajouté
- Site de présentation (installation, nouveautés, vos données), dont le visiteur choisit l'apparence parmi celles d'Argos. Lien « Site d'Argos » dans Options → Version et mises à jour ; adresse du site dans le gestionnaire des modules.
- Licence : Argos est un logiciel libre sous EUPL 1.2. Les licences des composants inclus (polices, icônes, bibliothèques) sont jointes à l'extension.
- Règles de classement (Options → Suivi des mails → Règles) : conditions (expéditeur ou domaine d'adresse, destinataire, objet, compte, liste de diffusion) et un dossier, avec un état. « Proposer » met le dossier en tête des suggestions d'« À classer » ; « Classer automatiquement » rattache la conversation dès l'arrivée du mail (ou au prochain calcul d'« À classer » pour un mail arrivé Thunderbird fermé), et Aujourd'hui liste ce qui a été classé ainsi dans la journée. La première règle qui correspond l'emporte ; une règle dont le dossier est supprimé ou archivé se met en pause.
- À classer : « Toujours classer ainsi… » après un classement, pour créer une règle pré-remplie.
- À classer : corriger une suggestion avec son « × » : « Pas pour ce fil », « Ne plus proposer ce dossier d'après … » (réversible dans Options → Règles → Suggestions écartées), ou « Retirer … de ce dossier ».

### Modifié
- À classer : moins de suggestions douteuses. Une personne ne suffit plus si elle n'apparaît que dans un mail du dossier et seulement en copie. Suggestion sûre (règle, établissement, rôle, personne très présente) : pleine ; probable : au trait. Entrée ne classe d'office que sur une suggestion sûre.

### Données
- Nouveaux réglages : `regles`, `journalRegles` (7 jours) et `suggestionsEcartees`. Format inchangé (2).

## [1.0.0-rc.9] — 2026-12-04 (manifest 0.99.9)

Apparence « Croquis », recherche étendue, archivage, domaine créé pendant le classement, champs masqués. Format des données inchangé (2).

### Ajouté
- Archiver un dossier (« Archiver… » dans la fiche) : il quitte l'arbre, le tableau et la carte du domaine, les suggestions, Aujourd'hui et l'annuaire, et ses conversations ne sont plus suivies (une relance arrive dans « À classer »). Rien n'est effacé ; la recherche et la section « Archives » de la page du domaine le retrouvent, « Désarchiver » lui rend son état d'avant (actif, en veille ou clos).
- Recherche étendue : dès 2 caractères, une vue « Recherche » regroupe dossiers (nom, champs, notes), domaines, conversations (objet, participants), personnes, établissements, documents et liens, mots surlignés. Sans tenir compte des accents ; tous les mots doivent être présents. Documents, liens et texte des mails : ceux déjà lus pendant la session, ou tous avec « Chercher aussi dans… ». Clavier : ↓ vers les résultats, Entrée, Échap.
- Classement : créer un domaine sans quitter la fenêtre (« Classer… », popup du mail, clic droit) : nom, champs repris d'un modèle ou d'un domaine, premier dossier facultatif.
- Dossier : masquer des champs du domaine, à la création (« × ») ou dans la fiche (« Champs… »). Les valeurs sont gardées, les autres dossiers ne changent pas ; une échéance masquée ne remonte plus dans Aujourd'hui.
- Quatrième apparence, « Croquis » : l'application moderne avec quelques touches dessinées à la main (titres de domaines manuscrits, cadres des champs, boutons et cartes tracés à la main, dossier sélectionné souligné, « à traiter » entouré, échéance proche surlignée, coche tracée quand une conversation passe à Fait). Sans animation si le système le demande ; clair seulement. Police Caveat (SIL OFL 1.1) et `rough-notation` (MIT), incluses dans l'extension.

### Corrigé
- Arbre : les dossiers à l'état « actif » ne paraissent plus tous sélectionnés.
- Aujourd'hui : plus de barre vide quand il n'y a rien à classer. Notes : la barre d'outils ne s'affiche qu'en saisie.

### Données
- Champ facultatif `Dossier.champsMasques`, un nouvel état de dossier, « archive », et `Dossier.etatAvantArchive`. Format inchangé (2). Une version antérieure qui lirait une sauvegarde montrerait un dossier archivé comme un dossier ordinaire.

## [1.0.0-rc.8] — 2026-12-03 (manifest 0.99.8)

Plusieurs comptes, rappel de sauvegarde et passe de fiabilité. Format des données inchangé (2).

### Ajouté
- Plusieurs comptes de messagerie (ex. académie et université) :
  - Options, nouvelle carte « Comptes » : pour chaque compte de Thunderbird, suivi dans « À classer », nom court et couleur. Les conversations déjà rattachées restent suivies sur tous les comptes.
  - Pastille du compte dans « À classer », dans le fil d'une conversation, et sur une conversation quand elle n'est pas sur le compte habituel.
  - Filtre par compte dans Aujourd'hui et À classer.
  - Domaine : « Compte habituel » (formulaire du domaine). Ses dossiers passent devant dans les suggestions d'« À classer » pour les mails de ce compte.
- Rappel de sauvegarde dans Aujourd'hui quand aucune sauvegarde n'a été exportée depuis 14 jours (ou jamais) : « Exporter maintenant » ou « Plus tard » (3 jours). Désinstaller Argos efface ses données, copies automatiques comprises : seul un fichier exporté permet de les retrouver.
- Options, Sauvegarde : date de la dernière sauvegarde, et délai du rappel (0 : jamais).

### Corrigé
- Liens d'un dossier : la partie après « # » est gardée (liens CryptPad, visio…), ainsi qu'une parenthèse finale.
- Mail reçu puis réponse envoyée pendant que Thunderbird était fermé (ou lus ensemble) : la conversation passe bien « En attente ». L'état suivi automatiquement est daté du mail, et la relance aussi.
- À classer : deux lectures simultanées ne se doublent plus ; un classement en erreur laisse le fil dans la liste ; Ctrl+C sur un fil n'ouvre plus « Classer… » ; les replis restent ouverts.
- Un mail ouvert pour lecture n'est plus refermé par la mise à jour automatique de l'onglet.
- Notes : « 5$ » et « 10 $, » restent du texte, même à plusieurs sur une ligne.
- Options : une valeur remplacée par une valeur invalide n'est plus enregistrée en quittant la vue.

### Confidentialité
- Carte : MapLibre GL JS passe de 4.7.1 à 5.24.1 (faille de sécurité corrigée, GHSA-jrc7-96c5-q579).

### Données
- Nouveaux réglages : `rappelSauvegardeJours`, `derniereSauvegarde`, `rappelSauvegardeReporte` et `comptes`. Champs facultatifs `Domaine.compteHabituel` et `Conversation.comptes` (relevé une fois pour les conversations existantes). Format inchangé (2).

## [1.0.0-rc.7] — 2026-12-03 (manifest 0.99.7)

Mails à classer, documents et liens des dossiers, notes en Markdown + LaTeX, options dans l'onglet. Format des données inchangé (2).

### Ajouté
- Vue « À classer » (arbre, sous Aujourd'hui, avec un compteur) : les mails des boîtes de réception et des dossiers Envoyés des 14 derniers jours qui ne sont dans aucun dossier, regroupés en fils. Pour chaque fil :
  - jusqu'à trois dossiers proposés, classés d'un clic. Ils sont déduits de l'adresse d'un établissement, d'un rôle dans un établissement ou d'une personne déjà présente dans un dossier ;
  - « Classer… » pour choisir le dossier (ou « à attribuer plus tard ») et l'état ;
  - « Écarter » : le fil ne revient que si un nouveau mail y arrive ;
  - lecture des mails sur place, ouverture dans Thunderbird.
- « À classer » : sélection de plusieurs fils, raccourcis clavier (↑↓, Entrée, C, E, Espace). Les diffusions et envois automatiques sont repliés à part, avec la règle rappelée en tête et la raison sur chaque fil (« Liste de diffusion », « Automatique », « 42 destinataires »).
- Aujourd'hui : rappel du nombre de conversations à classer, avec un lien vers la vue.
- Options : période relue par « À classer » (14 jours par défaut, de 1 à 60).
- « À classer » : date de début (« Classer à partir du … »), dans la vue ou dans Options. Les fils antérieurs ne sont plus proposés, même dans la période ; elle se change ou se retire à tout moment.
- Fiche d'un dossier : section « Documents », les pièces jointes des mails de ses conversations, en tuiles (miniature pour les images) ou en liste. Elle a des filtres par type (PDF, images, textes, tableurs, présentations, archives). Les exemplaires identiques (même nom, même taille) sont regroupés (« ×3 »). Les images des signatures, les invitations et les cartes de visite sont masquées par défaut. Un clic ouvre le document comme le fait Thunderbird ; « Voir le mail » ouvre le mail d'origine.
- Fiche d'un dossier : section « Liens », les liens internet du texte des mails de ses conversations, sans les messages cités. Ils ont des filtres par catégorie (visio, documents partagés, formulaires, autres). Une même adresse est regroupée (« ×3 »). Le vrai lien des liens « protégés » d'Outlook est affiché. Les liens de désinscription sont ignorés. Les liens de signature (envoyés par la même personne dans au moins 3 mails du dossier) sont masqués par défaut. Un clic ouvre le lien dans le navigateur ; « Voir le mail » ouvre le mail d'origine.
- Notes d'un dossier, description d'un domaine et champs « Texte long » en Markdown avec formules LaTeX (`$x^2$`, `$$ … $$`, rendues par KaTeX).
  - Le texte s'affiche mis en forme ; « Modifier » ou un double-clic ouvre la saisie, avec une barre d'outils (gras, italique, titre, listes, choses à faire, lien, formule, formule centrée, code), Ctrl+B et Ctrl+I, et un mémo « Aide Markdown ». « Terminé » ou Échap revient à l'affichage.
  - Les cases « - [ ] » se cochent directement dans l'affichage. Les liens s'ouvrent dans le navigateur.
  - Pas de HTML brut et pas d'image chargée : une image devient un lien.
- Bouton « Actualiser » dans la barre de l'onglet : relit tout de suite ce que Thunderbird a reçu (Aujourd'hui, À classer, fiche, documents, liens). Relever de nouveaux mails reste le bouton « Relever » de Thunderbird : aucune API ne permet à une extension de le déclencher.

### Modifié
- Les options s'affichent dans l'onglet « Mes dossiers », sans ouvrir d'autre onglet : le bouton « Options » change de vue, le sommaire des options remplace l'arbre (« ← Retour aux dossiers »). L'entrée « Options » du gestionnaire des modules y renvoie.
- Options réorganisées : sommaire (l'entrée de la section affichée est surlignée), réglages regroupés en quatre familles colorées (Démarrage, Suivi des mails, Annuaire, Données), cartes avec icône ; une seule colonne dans une fenêtre étroite.
- Le bouton « Présentation » quitte la barre de l'onglet : il devient « Revoir les premiers pas », dans Options (section Démarrage).
- Un mail d'une conversation suivie arrivé pendant que Thunderbird était fermé est rattrapé (état mis à jour comme à sa réception) quand la vue « À classer » est calculée.
- L'onglet « Mes dossiers » se met à jour seul à l'arrivée d'un mail ou après un envoi : Aujourd'hui, À classer (et son compteur), page du domaine, conversations de la fiche affichée. Rien n'est perdu (fils dépliés, cases cochées, défilement) ; pendant une saisie ou une fenêtre ouverte, la mise à jour attend.
- Fiche d'un dossier : sections pliables, dans l'ordre Notes (pliée par défaut, début des notes visible), Conversations (dépliée), Interlocuteurs, Documents et Liens (pliées). L'état de chaque section est retenu. Interlocuteurs, Documents et Liens ne relisent les mails qu'à l'ouverture.
- « Protagonistes » devient « Interlocuteurs » (fiche, Options).

### Données
- Format inchangé (2). Trois nouveaux réglages, inclus dans les sauvegardes : `joursAClasser`, `debutAClasser` et `ecartes` (Message-ID écartés, oubliés après 90 jours). Rien n'est stocké des mails eux-mêmes ; notes et descriptions restent du texte (le Markdown en est une simple lecture).

## [1.0.0-rc.6] — 2026-12-01 (manifest 0.99.6)

Accueil d'une installation neuve. Une installation existante ne voit que le bouton « Présentation » et l'encadré « Pour commencer » ; format des données inchangé (2).

### Ajouté
- Accueil d'une installation neuve, dans l'onglet « Mes dossiers » : présentation d'Argos et de la confidentialité de vos données, choix de l'apparence avec essai en direct et aperçu, choix des domaines (modèles cochés tels quels, domaines personnalisés ajoutés à la liste), puis récapitulatif (modifier, retirer). Rien n'est enregistré avant le dernier bouton, « Créer N domaines et terminer ». Bouton « Présentation » pour y revenir. Adresse d'essai `dossiers.html?accueil=1` (rien n'est enregistré).
- Page d'un domaine encore vide : encadré « Pour commencer » (comment y rattacher des mails).

### Modifié
- Plus aucun domaine n'est créé au premier lancement. RPDM2 et PPCR deviennent des modèles (« Partir de »), comme Labomaths.

## [1.0.0-rc.5] — 2026-12-01 (manifest 0.99.5)

Champs des domaines : nouveaux types, échéances, modèles de domaine. Les données passent au format 2 (copie automatique avant).

### Ajouté
- Nouveaux types de champ : Texte long, Liste à choix multiples, Oui / non, Lien (ouvert dans le navigateur), Personne (une adresse de l'annuaire, avec lien vers sa fiche).
- Type de champ « Liste de personnes » : des participants (personne de l'annuaire + rôle libre, avec des rôles suggérés propres au champ).
- Champ date « échéance » : le dossier remonte dans la vue Aujourd'hui (nouvelle section « Échéances ») de 7 jours avant la date à 7 jours après ; délai réglable dans Options. L'option se coche ou se décoche à tout moment.
- Nouveau domaine, « Partir de » : onze modèles (Accompagnement d'établissement, Labomaths, Rendez-vous individuel, Inspection individuelle, Stagiaires, Mes formations, Groupe de travail, Examens et concours, Événement, RMD, Inspé) ou les champs d'un domaine existant. Nom, description et champs sont pré-remplis et restent modifiables ; certains champs sont proposés décochés.
- Formulaire du domaine : chaque nouveau champ a une case pour le créer ou non, et un bouton pour le dupliquer (« Personne (2) »…).

### Modifié
- Options : la section « Version et mises à jour » se rafraîchit quand on revient sur l'onglet, et signale une mise à jour installée depuis l'ouverture de la page.
- Un champ « Établissement » désigne toujours un établissement de l'annuaire : les champs texte de ce nom passent en type Établissement, y compris ceux des domaines créés au premier lancement (RPDM2, Labomaths, PPCR).
- Les valeurs « à revoir » d'un champ Établissement sont reconnues automatiquement dès que possible (démarrage, mise à jour de la liste des établissements, import).
- Un nouveau champ nommé « Établissement » est toujours créé de type Établissement, même si « Texte » est choisi.
- Page du domaine : « Présentation » devient « Description ». La description se saisit aussi dans le formulaire du domaine (création et modification).
- Formulaire du domaine : une ligne fixe « Notes » rappelle que chaque dossier a ses notes, sans champ à créer.
- Les saisies avec suggestions (Établissement, Personne, participants et rôles, fonction et lieu d'un rôle) ont un chevron et une liste de suggestions aux couleurs du thème, filtrée à la frappe (sans tenir compte des accents), au clavier comme à la souris. Elle remplace la petite liste native de Thunderbird.
- Fiche du dossier : chaque champ a une largeur adaptée à son contenu (date et liste courtes, personne et lien moyens, établissement large). La saisie Rôle des participants prend la largeur de la plus longue suggestion. La liste de suggestions s'élargit pour montrer les libellés longs.
- Fiche d'une personne ou d'un établissement ouverte depuis un dossier (ou une autre page) : le bouton « ← » ramène à cette page (« ← Nom du dossier ») au lieu de la liste.

### Données
- Format des données 2 : migration des champs texte « Établissement » (copie automatique avant). Une sauvegarde au format 2 ne peut pas être relue par la RC4 ou une version antérieure.

## [1.0.0-rc.4] — 2026-11-30 (manifest 0.99.4)

Version de test de la mise à jour automatique (0.99.3 → 0.99.4), sans autre changement.

## [1.0.0-rc.3] — 2026-11-30 (manifest 0.99.3)

Première version qui se met à jour seule. Elle s'installe encore à la main, par-dessus la RC2.

### Ajouté
- Mises à jour automatiques : Thunderbird vérifie chaque jour la liste des versions publiées sur GitHub et installe la nouvelle.
- Options, section « Version et mises à jour » : version installée, « Vérifier maintenant », « Installer maintenant » quand une version attend.
- Copies automatiques des données (les cinq dernières) avant une mise à jour, une migration, un import ou une restauration ; chacune peut être téléchargée ou restaurée depuis Options.

### Modifié
- Apparence moderne : couleur d'accent vert sapin à la place du violet.

### Données
- Base locale en version 5 (store des copies automatiques).
- Numéro de format des données et migrations : appliquées au démarrage d'une nouvelle version et à l'import d'une sauvegarde ancienne. Une sauvegarde venant d'une version plus récente d'Argos est refusée.

### Confidentialité
- Nouvelle connexion : la liste des versions (`updates.json`) et le fichier de la mise à jour sont lus sur GitHub. Cela révèle l'adresse IP et la version de Thunderbird, aucune donnée d'Argos. Aucune nouvelle permission.

## [1.0.0-rc.2] — 2026-11-30 (manifest 0.99.2)

### Ajouté
- Annuaire des personnes : une fiche par adresse, collectée dans les mails suivis (expéditeur, À, Cc), rôles, protagonistes de chaque dossier, recherche, export CSV et vCard.
- Annuaire des établissements de l'académie d'Orléans-Tours (second degré et services), reconnaissance des adresses `ce.<UAI>`, champ propre de type « Établissement ».
- Carte des établissements.
- Fils de conversation en arbre (qui répond à qui).
- Lecture complète d'un mail dans l'onglet, sans l'ouvrir ailleurs : en-têtes, texte, message cité repliable, pièces jointes.
- Renommer un dossier.
- Trois apparences au choix dans Options : Native Thunderbird (avec mode sombre), inspirée du DSFR, moderne. Icônes SVG à la place des caractères spéciaux.

### Retiré
- Le message « N mails cités dans le fil ne sont pas dans votre messagerie » : il s'agissait des brouillons enregistrés par le webmail, pas de mails perdus.

### Confidentialité
- Connexions en lecture de données publiques : Annuaire de l'éducation (data.education.gouv.fr) et fonds de carte OpenFreeMap.

## [1.0.0-rc.1] — 2026-11-29 (manifest 0.99.1)

Première version candidate.

### Ajouté
- Domaines (RPDM2, Labomaths, PPCR) et dossiers, avec champs propres à chaque domaine ; dossier « Général » par domaine pour les conversations à attribuer.
- Rattachement d'une conversation entière à un ou plusieurs dossiers, avec un état (À traiter, En attente, Pour info, Fait) : bouton et raccourci Ctrl+Maj+D, clic droit sur une sélection de mails.
- Bandeau en haut de chaque mail : dossiers, état modifiable, lien vers la fiche.
- Onglet « Dossiers » : vue Aujourd'hui (à traiter, relances), arbre des domaines et dossiers, fiche éditable, fil des mails, déplacement et retrait de conversations, suppression de dossiers et de domaines.
- Suivi automatique : un mail reçu repasse la conversation « À traiter », un envoi la passe « En attente ».
- Options : délai de relance, export et import de toutes les données (JSON).
