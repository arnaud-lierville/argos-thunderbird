# Journal des modifications

Toutes les évolutions notables d'Argos, de la plus récente à la plus ancienne.

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) ; numéros de version selon [SemVer](https://semver.org/lang/fr/) (voir « Versions » dans CLAUDE.md). Chaque titre donne la version (celle de `package.json`), sa date et, entre parenthèses, la version vue par Thunderbird (manifest) quand elle diffère.

Rubriques : **Ajouté**, **Modifié**, **Corrigé**, **Retiré**, **Données** (format, migrations : ce qui touche vos données), **Confidentialité** (ce qui sort de l'ordinateur, permissions).

## [Non publié]

## [1.6.0-rc.13] — 2026-12-19 (manifest 1.5.99.13)

### En bref
- [voiture] **Nouveau déplacement depuis la vue Déplacements** : choisissez le dossier dans la fenêtre, ou « sans dossier précis » pour une réunion.
- [dossier] **Page du domaine plus nette** : la section « À attribuer » disparaît quand il n'y a rien à attribuer.

### Ajouté
- **Nouveau déplacement depuis la vue Déplacements** (et la synthèse de la page d'un domaine) : « + Nouveau déplacement » ouvre la fenêtre habituelle avec une ligne « Pour le dossier » (obligatoire). Le choix se fait dans la fenêtre « Classer… », limitée aux domaines qui activent les déplacements, avec « sans dossier précis » pour une réunion ou une formation ; le domaine filtré ou celui de la page est choisi d'office, et l'établissement de la première étape propose son dossier. Le toast dit où le déplacement est rangé et propose « Ouvrir ».

### Modifié
- **Page du domaine** : la section « À attribuer à un dossier » n'apparaît plus quand il n'y a rien à attribuer.

## [1.6.0-rc.12] — 2026-12-19 (manifest 1.5.99.12)

### En bref
- [coche] **Échéance « Faite »** : validez une visite ou un rendez-vous à tout moment ; Argos propose ensuite la date suivante ou de clore le dossier.
- [statistiques] **Statistiques à la carte** : 4 semaines, 12 semaines ou depuis la rentrée, pour tous les domaines ou un seul.
- [voiture] **Kilomètres dans les statistiques** : déplacements et km parcourus sur la période.
- [horloge] **Tuiles plus justes** : un dossier n'est plus en alerte le jour même de son échéance, ni après « Faite ».

### Ajouté
- **Statistiques : période, domaine, déplacements, échéances** : période au choix (4 semaines, 12 semaines, depuis la rentrée par mois) et domaine en puces, retenus ; toute la vue les suit (états d'aujourd'hui, activité, classement et délais sur la période). Nouvelles tuiles et graphiques : kilomètres parcourus (et nombre de déplacements), échéances faites (avec celles à venir et dépassées). La section « Par domaine » est repliée par défaut.
- **Échéance « Faite »** : une échéance (date du rendez-vous PPCR, prochaine visite…) se valide à tout moment, avant, le jour même ou après, dans Aujourd'hui ou sous le champ dans la fiche (« Faite le … », « Annuler »). Elle n'est plus rappelée ; une nouvelle date dans le champ l'est de nouveau. Ensuite, selon le champ (réglage « Une fois faite » du domaine), Argos demande la date suivante (visites, séances) ou propose de clore le dossier (rendez-vous unique) ; jamais imposé. Les modèles sont réglés d'office.

### Retiré
- **« Vu »** sur les échéances dépassées, remplacé par « Faite ». Les échéances déjà marquées « Vu » comptent comme faites.

### Corrigé
- **Tuile d'un dossier et échéances** : elle ne passe plus en alerte le jour même (seulement à partir du lendemain, comme « dépassée » dans Aujourd'hui), plus après « Vu » ni au-delà de 30 jours, et plus pour un dossier clos. Les tâches en retard l'alertent toujours.

## [1.6.0-rc.11] — 2026-12-19 (manifest 1.5.99.11)

### En bref
- [liste] **Filtrer pour classer** : « À classer », les conversations à attribuer et celles d'un dossier se filtrent par texte, période, état ou compte.
- [dossier] **Classer… plus malin** : la fenêtre cherche aussi dans les champs (établissement, commune, personne) et propose d'abord les dossiers suggérés et récents.
- [tuiles] **Tous les dossiers** : barre plus compacte, domaines en puces, filtre dans les champs.
- [reglages] **Options sur toute la largeur**, sans trou entre les cartes, et un onglet pour « Un problème, une idée ? ».
- [bulle] **Messages moins gênants** : ils s'affichent en bas de la colonne de gauche et se ferment avec Échap.

### Ajouté
- **Filtres des listes de classement** : « À attribuer » (page du domaine), conversations d'un dossier et « À classer » ont une barre de filtres (à partir de 4 éléments) : texte (objet, noms et adresses, sans accents), période du dernier mail (7 jours, 30 jours, 3 mois), état et compte (conversations), dernier mail reçu ou écrit par moi et non lus (À classer, « Plus de filtres »), ordre (récents ou anciens d'abord). « 12 sur 40 » et « Effacer les filtres » ; dans À classer, la barre est en tête de la section ouverte (un seul filtre pour toute la vue, les tuiles disent « filtré ») ; avec un filtre, « Tout classer » devient « Classer les N fils affichés » et la sélection ne garde que les fils visibles. Les filtres durent le temps de l'onglet.
- **Fenêtre « Attribuer… », « Déplacer… », « Classer… »** : la recherche porte aussi sur les champs des dossiers (établissement et sa commune, personnes, textes ; la ligne dit quel champ correspond) ; sans recherche, « Suggérés pour ce fil » (même calcul qu'À classer, avec « sûre ») et « Récents » viennent en tête ; filtre par domaine et case « Inclure les dossiers clos » ; ↑ ↓ pour parcourir la liste.

### Modifié
- **Tous les dossiers** : barre revue. Le filtre cherche aussi dans les champs (établissement, commune, personnes, textes) ; état et ordre en listes compactes ; domaines en puces avec leur marque (un second clic revient à tous), au lieu d'une rangée de cases qui débordait avec beaucoup de domaines.
- **Toasts** (« Classé dans… », « Annuler ») : en bas de la colonne de l'arbre, pour ne plus couvrir les listes et les boutons (en bas à gauche dans Options, où l'arbre est masqué). Échap les ferme ; 5 secondes pour un simple constat, 8 quand il y a « Annuler » ou « Ouvrir » ; une fenêtre ouverte les fait attendre sa fermeture au lieu de les cacher.
- **Options sur toute la largeur** : les cartes se rangent en colonnes, chacune sous la précédente, sans trou entre elles ; autant de colonnes que la largeur le permet (trois au plus, jamais plus que de cartes : une carte seule prend toute la largeur ; une seule colonne sur un écran étroit).
- **« Un problème, une idée ? » a son onglet** dans Options. L'onglet « Apparence et aide » devient « Apparence et version » (Apparence, Premiers pas, Version et mises à jour).

## [1.6.0-rc.10] — 2026-12-19 (manifest 1.5.99.10)

### En bref
- [reglages] **Options en pleine page** : cinq onglets en haut, chacun avec son icône, à la place du menu à gauche.
- [personne] **Profil et comptes** : votre profil, vos comptes de messagerie et vos messageries web réunis.
- [palette] **Apparence et aide** : apparence, premiers pas, retours et version au même endroit.

### Modifié
- **Options réorganisées** : la vue prend toute la largeur (l'arbre est masqué), avec cinq onglets en haut, chacun avec son icône : **Profil et comptes** (Mon profil, Comptes, Messageries web), **Classement** (À classer, Dossiers Thunderbird, Règles, Diffusion large), **Rappels et agendas**, **Données** (Sauvegarde, Stockage, Assistant, Itinéraires IGN), **Apparence et aide** (Apparence, Premiers pas, Un problème, une idée ?, Version et mises à jour). L'onglet Annuaire disparaît : son seul réglage, la diffusion large, passe dans Classement. La barre d'onglets reste visible quand la page défile ; les flèches ← → passent d'un onglet à l'autre ; sur un écran étroit, seules les icônes restent. Un second clic sur « Options » ramène à la vue d'avant.

## [1.6.0-rc.9] — 2026-12-19 (manifest 1.5.99.9)

### En bref
- [info] **Aperçu avant un import** : avant de remplacer vos données, Argos montre ce qui apparaîtrait, disparaîtrait ou changerait.
- [drapeau] **Changements récents protégés** : un avertissement si des modifications faites ici depuis la date de la sauvegarde seraient perdues.
- [liste] **Détail à déplier** : les dossiers, tâches et classements concernés, nom par nom.

### Ajouté
- **Aperçu avant un import** (fichier ou sauvegarde reçue par mail) : la fenêtre de confirmation montre ce que le remplacement ferait apparaître, disparaître ou changer (domaines, dossiers, conversations, classements et leurs états, tâches, déplacements, annuaire, règles), avec le détail des noms à déplier. Elle prévient si des changements ont été faits ici après la date de la sauvegarde (ils seraient perdus), ou si les deux bases n'ont rien en commun. Rien n'est écrit tant que vous ne confirmez pas ; l'import reste un remplacement complet.

## [1.6.0-rc.8] — 2026-12-19 (manifest 1.5.99.8)

### En bref
- [boite] **Sauvegarde par mail** : envoyez-vous vos données Argos, chiffrées, pour les retrouver sur un autre ordinateur.
- [telecharger] **Restauration proposée** : l'autre ordinateur repère le mail à son arrivée et propose de restaurer, dans Aujourd'hui.
- [info] **Phrase de passe** : tapée à chaque fois, ou retenue sur cet ordinateur si vous le choisissez.
- [reglages] **Réglages de cet ordinateur** : agendas, Albert, résidence, IGN, messageries dans un fichier chiffré, pour les retrouver après une réinstallation.

### Ajouté
- **Sauvegarde par mail** (Options → Sauvegarde → « M'envoyer la sauvegarde par mail… ») : Argos prépare un mail adressé à votre compte par défaut de Thunderbird, avec toutes vos données Argos en pièce jointe (fichier `.argos`), compressées puis chiffrées par une phrase de passe. Vous vérifiez et envoyez vous-même. Perdue, la phrase rend la sauvegarde illisible.
- **Phrase de passe retenue** (case « Retenir la phrase de passe sur cet ordinateur », non cochée par défaut) : l'envoi se fait alors en un clic, et la restauration l'essaie d'abord. Options → Sauvegarde l'affiche (pour la noter ailleurs), la change ou l'oublie.
- **Réglages de cet ordinateur** (Options → Sauvegarde → « Exporter les réglages de cet ordinateur… ») : agendas (avec leurs adresses), clé et réglages d'Albert, lieu de résidence personnelle, itinéraires IGN, sauvegarde avant mise à jour, messageries web, dans un fichier chiffré par la phrase de passe. « Importer une sauvegarde… » le relit (vos dossiers ne sont pas touchés), puis propose de redonner les autorisations correspondantes (agendas Google, Albert, IGN, téléchargements). Si une phrase est retenue, ce fichier est aussi téléchargé avant chaque mise à jour, avec la sauvegarde.
- « Importer une sauvegarde… » accepte aussi la pièce jointe `.argos` d'un mail de sauvegarde enregistrée sur le disque.
- **Sauvegarde reçue** : sur un autre ordinateur, Argos repère ce mail à son arrivée (et au démarrage, pour les 30 derniers jours) et le propose dans Aujourd'hui (« Restaurer… » ou « Ignorer »). Options → Sauvegarde liste les sauvegardes reçues, avec « Chercher dans les mails » (90 jours). La restauration remplace toutes les données Argos de cet ordinateur, comme un import : une sauvegarde est téléchargée et une copie automatique est faite d'abord. L'accueil d'une installation neuve propose aussi « restaurer une sauvegarde reçue par mail… ».
- Les mails de sauvegarde ne sont jamais suivis, classés ni proposés (À classer, règles, suggestions, dossiers Thunderbird associés).

### Confidentialité
- Sauvegarde par mail : seulement à votre demande. Toutes les données Argos (comme l'export, donc sans les réglages propres à l'ordinateur : adresses d'agendas, clé d'Albert, résidence personnelle) partent dans un mail que vous envoyez vous-même à votre compte par défaut, et restent dans cette boîte mail tant que vous ne le supprimez pas. Elles sont chiffrées (AES-GCM 256, clé tirée de la phrase de passe par PBKDF2) : sans la phrase, le fichier est illisible, y compris pour le fournisseur de la messagerie. Seuls l'objet et un en-tête technique (`X-Argos-Sync` : date, nom et identifiant aléatoire de l'ordinateur, format, empreinte) sont en clair.
- Phrase de passe retenue (si vous cochez la case) : gardée en clair dans le profil Thunderbird de cet ordinateur, hors des sauvegardes et des réglages exportés. Quelqu'un qui a accès à votre session peut la lire (il peut déjà lire vos données Argos) ; votre fournisseur de messagerie, non.
- Réglages de cet ordinateur : fichier chiffré, enregistré sur votre ordinateur (aucune connexion). Il contient les adresses secrètes des agendas, la clé d'Albert et votre lieu de résidence personnelle ; ni la phrase de passe ni l'identifiant de l'ordinateur.
- Aucune autorisation supplémentaire : la fenêtre de rédaction de Thunderbird s'ouvre sans l'autorisation « compose », et la lecture du mail reçu utilise l'autorisation de lecture déjà accordée.

## [1.6.0-rc.7] — 2026-12-15 (manifest 1.5.99.7)

### En bref
- [bulle] **Messageries web** : consultez Zulip (ou une autre messagerie web) dans un onglet de Thunderbird.
- [plus] **Ouverture en un clic** : depuis l'arbre d'Argos, ou par un bouton dans la barre des espaces, à gauche.
- [palette] **Une icône au choix** par messagerie, claire ou foncée selon le thème.

### Ajouté
- **Messageries web** (Options → Démarrage) : consulter une messagerie web, par exemple Zulip, dans un onglet de Thunderbird. Elle s'ouvre depuis l'arbre d'Argos ou par un bouton dans la barre des espaces, à gauche de la fenêtre. Chaque messagerie a un nom, une adresse https et une icône à choisir. Le réglage reste sur cet ordinateur (hors sauvegardes). WhatsApp Web refuse Thunderbird.

### Confidentialité
- Messageries web : seulement celles que vous ajoutez. Leur onglet charge le site comme un navigateur, et la session est gardée dans le profil Thunderbird. Argos ne leur envoie rien et ne lit pas l'onglet. Aucune autorisation supplémentaire.

## [1.6.0-rc.6] — 2026-12-14 (manifest 1.5.99.6)

### En bref
- [fleche] **Fenêtres déplaçables** : saisissez une fenêtre par son titre pour voir ce qu'il y a dessous.
- [dossier] **Classements annoncés** : depuis un mail, le clic droit ou une règle automatique, avec « Ouvrir » et « Annuler ».
- [info] **Règles affichées** : chaque section d'Aujourd'hui et d'À classer dit ce qu'elle contient.
- [bulle] **Relances plus justes** : relancer par mail remet le compteur à zéro.
- [horloge] **Échéances dépassées gardées** jusqu'à « Vu » (30 jours au plus), et tâches de demain dans Aujourd'hui.
- [drapeau] **Suggestions plus prudentes** : deux dossiers possibles ou un interlocuteur présent partout, c'est à vous de choisir.

### Ajouté
- **Fenêtres déplaçables** : toutes les fenêtres de l'onglet (Classer…, Nouveau dossier, domaine, règle, déplacement, détail d'un rendez-vous, confirmations…) se déplacent en les saisissant par leur titre, pour voir ce qu'il y a dessous. Elles restent dans l'écran ; un double-clic sur le titre, ou une nouvelle ouverture, les remet au centre.
- **Règles des sections rappelées** : dans Aujourd'hui (Agenda, Tâches, Déplacements, À traiter, Échéances, Relances) et À classer (Prêts à classer, À décider, Détachés, Diffusions, Écartés), une ligne en tête de chaque section dit ce qui s'y trouve, avec la valeur du réglage et un lien « Changer » vers Options quand il y en a un. La même phrase s'affiche au survol de la tuile.
- **Classements annoncés** :
  - depuis la fenêtre de rattachement d'un mail : le bandeau du mail annonce « Classé dans … » avec **Ouvrir** et **Annuler** ;
  - par le clic droit sur plusieurs mails : la petite fenêtre reste quelques secondes avec **Ouvrir** et **Annuler** ;
  - classements automatiques (règle « classer », dossier Thunderbird associé) : un message dans l'onglet Argos s'il est ouvert, regroupé (« 3 conversations classées automatiquement : 2 dans …, 1 dans … »), sans remplacer un message qui propose « Annuler ».

### Modifié
- **Aujourd'hui, Relances** : relancer par mail une conversation déjà En attente remet le compteur à zéro. Avant, elle restait dans les relances alors qu'on venait de relancer.
- **Aujourd'hui, Échéances** : une échéance dépassée ne disparaît plus au bout du délai. Elle reste jusqu'à un clic sur **Vu**, annulable, ou jusqu'à la clôture du dossier, pendant 30 jours au plus. Si la date du champ change, elle revient.
- **À classer, suggestions plus prudentes** : un fil va dans « Prêts à classer » seulement si aucun autre dossier n'est aussi plausible. Sinon il passe dans « À décider », marqué « 2 dossiers possibles ». Une personne présente dans 4 dossiers ou plus (secrétariat, inspection…) ne suffit plus, à elle seule, à rendre un dossier sûr. Le bandeau et la fenêtre de rattachement suivent les mêmes règles.
- **À classer, diffusions** : une diffusion classée passe « Pour info » par défaut (au lieu d'« À traiter »).
- **Aujourd'hui, Tâches** : les tâches de demain s'affichent aussi, comme dans l'agenda. Le chiffre « Maintenant » compte seulement celles du jour et celles en retard.

### Données
- Dossier : nouveau champ facultatif `echeancesVues` (échéances marquées « Vu »), inclus dans les sauvegardes. Pas de migration.

### Corrigé
- **Dossiers Thunderbird** : après un rattachement qui crée des dossiers, leur nom s'affiche (au lieu de « dossier supprimé ») sans recharger l'onglet ; l'arbre les montre aussitôt. Même chose après « Annuler ».

## [1.6.0-rc.5] — 2026-12-12 (manifest 1.5.99.5)

### En bref
- [telecharger] **Sauvegarde avant chaque mise à jour** : dès qu'une nouvelle version est annoncée, Argos télécharge une sauvegarde complète dans vos téléchargements (Options → Sauvegarde).

### Ajouté
- **Sauvegarde avant chaque mise à jour** (Options → Sauvegarde, case cochée d'office dès que l'autorisation « Téléchargements » est accordée) : dès qu'une nouvelle version d'Argos est annoncée, une sauvegarde complète est téléchargée d'office (« argos-avant-mise-a-jour-<version>-<date>.json »), avant la copie automatique. Le fichier survit à une désinstallation, contrairement aux copies gardées dans la base.

### Confidentialité
- L'autorisation facultative « Téléchargements » sert aussi à cette sauvegarde automatique (fichier enregistré sur l'ordinateur, aucune connexion).

## [1.6.0-rc.4] — 2026-12-12 (manifest 1.5.99.4)

### En bref
- [droite] **Changer de domaine** : « Attribuer… » et « Déplacer… » proposent les dossiers de tous les domaines.
- [boite] **À classer** : une seule période, les N derniers jours ou depuis une date, annoncée en tête de la vue ; on reste dans la vue après un classement.
- [dossier] **Domaine ou dossier** : l'arbre les distingue mieux, montre les conversations à attribuer, et la fiche ramène au domaine d'un clic.
- [personnes] **Plusieurs référents** : un champ Personne peut devenir une liste de personnes ; les adresses d'établissement sortent des interlocuteurs.

### Ajouté
- Fiche d'un dossier : **fil d'Ariane** « Domaine › » en haut ; un clic (ou **Alt+↑**) ramène à la page du domaine.
- Arbre : sur la ligne d'un domaine, le nombre de **conversations à attribuer** (pas encore dans un dossier), même quand le domaine n'a aucun dossier.
- Toast après un classement ou un déplacement : bouton **« Ouvrir »** vers le dossier (ou le domaine).
- Un champ **Personne** peut devenir **Liste de personnes** (« Modifier le domaine ») : chaque personne déjà saisie est gardée, on peut en ajouter d'autres avec un rôle (plusieurs référents d'un labo…). Conversion définitive, demandée une fois.

### Modifié
- **« Attribuer… » / « Déplacer… »** proposent les dossiers de **tous les domaines** (celui de la conversation en tête), et « à attribuer plus tard » de chaque domaine : une conversation peut changer de domaine.
- **Période d'« À classer »** : une seule, au choix, « les N derniers jours » ou « depuis le … » (60 jours en arrière au plus), annoncée en tête de la vue (« Période : … · Changer ») et réglable aussi dans Options. Avant, les deux limites se cumulaient sans le dire.
- Créer un dossier pendant un classement (« Classer… », « Attribuer… ») **ne quitte plus la vue** : on reste dans « À classer » (ou la page en cours) ; le toast propose « Ouvrir ».
- Page du domaine : **« + Nouveau dossier » dans l'en-tête** (toujours à portée) ; en-tête sur un bandeau à la couleur du domaine ; ordre : à attribuer, dossiers, puis description. « À attribuer » s'ouvre d'office quand le domaine n'a encore aucun dossier.
- Arbre : un **domaine se distingue mieux d'un dossier** : ligne du domaine sur un fond léger à sa couleur ; ses dossiers en texte normal, avec une icône de dossier et un filet à sa couleur.
- Arbre : il reste à l'écran et défile seul ; un clic dans l'arbre affiche la vue **en haut de la page**, et le focus passe au contenu.
- Interlocuteurs d'un dossier : les **adresses d'établissement** (ce.UAI@…) ne sont plus mêlées aux personnes : une ligne « Établissement : … » au-dessus, avec un lien vers sa fiche.
- Modèle Labomaths : « Référents » est une Liste de personnes (plusieurs référents par labo).
- « Repartir de zéro » (Options → Données) : le texte précise ce que recouvrent les « conversations » effacées : le classement de vos mails (quel fil est dans quel dossier, avec son état) ; les mails eux-mêmes ne sont pas touchés.

### Données
- Champ Personne converti en Liste de personnes (à votre demande seulement) : chaque valeur (une adresse) devient une liste d'une personne, sans rôle. Rien d'autre ne change de format.

## [1.6.0-rc.3] — 2026-12-12 (manifest 1.5.99.3)

### En bref
- [reglages] **Options en onglets** : un groupe de réglages à la fois, et un mode simple qui ne montre que l'essentiel.
- [dossier] **Arbre plus court** : le travail du jour, l'annuaire et les établissements, vos derniers dossiers ouverts et une ligne par domaine.
- [tuiles] **Tout en tuiles** : Aujourd'hui, À classer et Tous les dossiers ; « Tout classer » range d'un clic les mails dont le dossier est sûr.
- [personne] **Mon profil** : votre identité, vos rôles et vos lieux de résidence, dès les premiers pas.
- [voiture] **Déplacements** : parcours, km, ordre de mission et frais, dans les dossiers qui en comportent, avec une synthèse par domaine et pour tous.

### Ajouté
- **« À classer » en tuiles** (bascule Tuiles / Liste, comme Aujourd'hui) : **Prêts à classer** (première suggestion sûre), **À décider** (suggestion probable ou aucune, en rouge s'il y a des non lus), **Détachés** (toujours à part, même avec une suggestion sûre), **Diffusions**, **Écartés**. La première fois, « Prêts à classer » est ouverte s'il y en a, sinon « À décider ». Cases à cocher, « Classer la sélection… », « Écarter la sélection » et clavier (↑↓, Entrée, C, E) agissent dans la section ouverte. Le filtre par compte s'applique aussi aux diffusions et aux écartés.
- « À classer » : **Tout classer** dans « Prêts à classer » : chaque fil dans son dossier proposé, avec l'état habituel (En attente si vous avez écrit le dernier mail, sinon À traiter) ; seulement les fils cochés s'il y en a. Un seul « Annuler » défait tout.
- « À classer » : **« Reprendre des dossiers Thunderbird… »** devient un bouton en haut de la vue (à côté de Tuiles / Liste), une fois l'encart des débuts fermé ou un dossier associé. Quand « À décider » compte au moins 5 fils, un rappel en tête de la section le propose aussi (« × » : plus de rappel pendant 30 jours).
- **Aujourd'hui en tuiles** (comme la fiche, bascule Tuiles / Liste) : une tuile par section (Agenda, Tâches, Déplacements, À traiter, Échéances, Relances) avec son résumé, en rouge si quelque chose attend ; un clic ouvre la section. En liste, « À traiter » et « Déplacements » sont repliées par défaut.
- Aujourd'hui : deux lignes de chiffres, « Maintenant » (à classer, à traiter, en attente, relances, tâches) et « Cette semaine » (classées, passées à Fait, tâches faites, déplacements et km) ; un clic mène à la section ou à la vue.
- **Déplacements**, dans les domaines qui les activent (« Modifier le domaine » : « Les dossiers de ce domaine comportent des déplacements » ; cochée d'office pour un nouveau domaine ; domaines existants inchangés) :
  - section « Déplacements » de la fiche : date (et retour si plusieurs jours), objet, parcours (départ du lieu de résidence personnelle, du lieu de résidence administrative ou d'un autre lieu ; étapes : établissements de l'annuaire, communes ou adresses ; retour au départ), km, ordre de mission (sans OM, **OM permanent**, à demander, demandé, validé, reçu, avec son numéro ; le n° d'OM permanent est repris pour le déplacement suivant) et frais (sans frais, à saisir, saisis, remboursé) ;
  - km estimés sans connexion (vol d'oiseau entre les étapes × 1,3), toujours corrigeables ; « ≈ » signale une estimation ;
  - un parcours qui passe par l'établissement d'un autre dossier apparaît aussi dans ce dossier (« Compter aussi pour ») ; ses km ne comptent qu'une fois ;
  - « + déplacement » sur un rendez-vous rattaché (date, objet et lieu pré-remplis) ;
  - synthèse sur la page du domaine et vue **Déplacements** (arbre, sous Agenda) : par année scolaire, km totaux, ce qui reste à faire, tableau, export CSV ;
  - Aujourd'hui : ordres de mission à demander (déplacement dans les 15 jours) et frais à saisir (déplacement passé), avec un bouton pour passer à l'étape suivante ;
  - la recherche trouve les déplacements (objet, lieux, n° d'OM, note) : elle mène au dossier ;
  - dossier archivé : ses déplacements restent dans les synthèses et les frais à saisir, mais plus dans les « OM à demander » ;
  - un domaine dont on décoche la case garde ses déplacements déjà notés, visibles et comptés ;
  - **carte des parcours** (synthèses : bascule Tableau / Carte) : un trait par déplacement à la couleur de son domaine, l'itinéraire de l'IGN s'il a été calculé, sinon des pointillés entre les étapes ; un clic ouvre le déplacement ; légende qui filtre par domaine et par genre de tracé (choix retenu) ;
  - **par la route (IGN)**, si vous l'activez (Options → Données → Itinéraires (IGN)) : proposé à la première saisie d'un déplacement ; une fois accepté, km et tracé calculés **automatiquement** par le service public de l'IGN dès que le parcours est complet, et recalculés s'il change (km saisis à la main d'un déplacement existant gardés) ; « (route) » les signale ; l'estimation à vol d'oiseau ne sert plus qu'en secours (IGN injoignable) ou sans IGN ; « Calculer par la route… » dans les synthèses rattrape les déplacements déjà saisis. « Localiser (IGN) » place une adresse libre (étape, départ, résidence personnelle dans Mon profil) ;
  - départ par défaut : la résidence administrative du rôle qui couvre le domaine du dossier (Mon profil), sinon celle du rôle principal.
- **Mon profil** (Options → Démarrage, et nouvelle étape des premiers pas, facultative) : prénom, nom, téléphone, vos adresses (identités de Thunderbird) ; vos **rôles** (fonction, lieu, résidence administrative si elle est ailleurs, domaines couverts, rôle principal) ; votre lieu de résidence personnelle (adresse et commune). Retirer un rôle dont partent des déplacements demande confirmation (ils partiront de la résidence du rôle principal) ; « Annuler » le remet. La page d'un domaine dit de quelle résidence partent ses déplacements. La fonction d'un rôle propose les fonctions déjà saisies dans l'Annuaire.
- Vue **Tous les dossiers** (première entrée du bloc « Dossiers » de l'arbre, avec « + Nouveau dossier ») : tous les dossiers de tous les domaines, en tuiles ou en tableau ; par nom (regroupés par domaine), « À traiter d'abord » ou « Activité récente » ; filtres par domaine, par état (le même que sur la page d'un domaine) et par nom. Les archivés restent sur la page de leur domaine.
- Options : bascule **Simple | Expert** en haut de la colonne. Le mode simple masque les règles intégrées, le bilan et les suggestions écartées des règles, le nom court et la couleur des comptes, l'onglet Annuaire (diffusion large), Stockage, « Repartir de zéro », les copies automatiques et l'assistant Albert ; leurs réglages restent appliqués. L'assistant n'est proposé qu'en mode expert, aussi dans la fiche (« Rapport… », « Nouveau rapport… ») ; les rapports déjà faits restent affichés. Simple pour une installation neuve, expert pour une installation existante. Un lien vers une carte réservée au mode expert (ex. « Gérer les règles ») l'affiche le temps de la visite, sans changer le choix.

### Modifié

- « Repartir de zéro » sans « Garder les réglages » : Argos repart comme à l'installation (Options en mode simple, encarts fermés et affichages choisis oubliés, sauf l'apparence). Avec les réglages : seuls les domaines dépliés, les dossiers récents et le domaine choisi dans Tous les dossiers sont oubliés.
- Page du domaine : la section « À attribuer à un dossier » se replie, repliée par défaut (le choix est retenu).
- Import depuis vos dossiers Thunderbird (et suivi des dossiers associés) : un fil récent dont tous les mails sont lus arrive en « Pour info » au lieu d'« À traiter » (lu et déjà rangé : vous l'avez vu). Un fil non lu reste « À traiter », « En attente » si vous avez écrit le dernier mail, « Fait » au-delà de 30 jours.
- « Un problème, une idée ? » (Options, fin de « Quoi de neuf ») : icône de bulle ; les étincelles restent à l'assistant Albert.
- Arbre de l'onglet : Aujourd'hui, À classer et Agenda en haut (avec une icône) ; « Répertoires » : Annuaire et Établissements ; « Dossiers » : « Tous les dossiers », les 5 derniers dossiers ouverts (« Récents », une ligne comme celle d'un domaine, repliable, ouverte par défaut), puis une ligne par domaine avec son nombre de dossiers (un clic ouvre la page du domaine ; le « + » de la ligne disparaît : « + Nouveau dossier » est sur la page du domaine et dans Tous les dossiers). Les entrées sont décalées sous leur titre. Chaque domaine se déplie d'un clic sur son chevron (▸) pour montrer ses dossiers actifs et en veille (15 au plus, puis « Tous les N dossiers → » ; les clos : « + N clos → ») ; repliés par défaut, le choix est retenu ; au clavier, → et ←. Replié, le dossier ouvert reste visible sous son domaine. Le filtre par état de l'arbre disparaît (il est dans Tous les dossiers et sur la page d'un domaine).
- Options : un onglet par groupe dans la colonne de gauche, avec les cartes de l'onglet ouvert en dessous ; le dernier onglet ouvert est retenu. « Suivi des mails » devient deux onglets : **Classement** (comptes, À classer, dossiers Thunderbird, règles) et **Rappels et agendas** (relances, échéances, agendas Google).
- Annuaire : retirer un rôle d'une personne (×) propose « Annuler ».

### Confidentialité
- Nouvelle connexion, désactivée par défaut : **itinéraires de l'IGN** (data.geopf.fr). Permission facultative `https://data.geopf.fr/*`, demandée à l'activation, rendue à la désactivation. Proposée une fois à la première saisie d'un déplacement. Une fois acceptée, la fenêtre d'un déplacement envoie automatiquement les coordonnées des points du parcours (ni noms, ni dossier, ni objet), à chaque parcours complet ou modifié ; « Calculer par la route… » (synthèses) fait de même pour les déplacements déjà saisis, à votre clic ; « Localiser (IGN) » envoie l'adresse tapée, à votre clic. La requête révèle l'adresse IP. Pas de journal.
- Mon profil et déplacements : l'adresse du lieu de résidence personnelle reste sur cet ordinateur, hors des sauvegardes exportées (comme l'adresse des agendas). Les km sont estimés sans connexion.

### Corrigé
- Tableaux de l'Annuaire, des interlocuteurs d'un dossier et des établissements : les titres des colonnes de texte (E-mail, Téléphone, Dossiers, Type…) étaient alignés à droite, décalés de leur contenu. Seules les colonnes de nombres sont alignées à droite, titre compris.

## [1.6.0-rc.2] — 2026-12-12 (manifest 1.5.99.2)

### En bref
- [archive] **Grist mis de côté** : l'import depuis LaboMath (Grist) est retiré pour l'instant ; vos dossiers restent.
- [personnes] **Suggestions d'après les fiches** : un mail d'une personne inscrite dans un dossier (coordonnateur d'un labo…) propose ce dossier.
- [liste] **Classer dans un grand domaine** : les domaines de plus de 10 dossiers tiennent sur une ligne dans la liste, à déplier ou à chercher.

### Ajouté
- Suggestions de classement (« À classer », bandeau, fenêtre de rattachement, rendez-vous) : une personne inscrite dans un champ « Personne » ou « Liste de personnes » d'un dossier (par exemple les coordonnateurs d'un laboratoire) le fait proposer : sûr si elle écrit ou si vous lui écrivez, probable si elle est seulement en copie. Même sans aucune conversation encore rattachée. Comptée dans les statistiques des suggestions (Options → Règles) ; désactivable avec « Personne déjà dans le dossier ».

### Modifié
- Fenêtre de rattachement (bandeau, clic droit) et « Classer… » : sans recherche, un domaine de plus de 10 dossiers tient sur une ligne (« Labomaths · 112 dossiers ▸ »), à déplier d'un clic ou d'Entrée, puis à replier de la même façon ; taper un nom cherche dans tous. Même chose dans le menu de destination de « Depuis vos dossiers Thunderbird » (le domaine de la destination choisie reste déplié).

### Retiré
- **Import depuis Grist** (LaboMath), arrivé en 1.6.0-rc.1 : carte « Applications Grist » d'Options, bouton « Ouvrir l'application Grist » de la fiche, séparateur « Importés de Grist » de l'arbre, filtre par origine de la page du domaine. Mis de côté pour une version ultérieure. Les dossiers et les fiches de l'annuaire déjà importés restent, comme des dossiers et des fiches ordinaires.

### Données
- Le réglage de l'import Grist (clé d'API comprise) est effacé au démarrage. Les dossiers et fiches importés gardent leur origine (`source`), sans usage. Pas de conversion.

### Confidentialité
- Plus aucune connexion à grist.numerique.gouv.fr ; la permission facultative d'accès à grist.numerique.gouv.fr est retirée, et la clé d'API Grist effacée de cet ordinateur.

## [1.6.0-rc.1] — 2026-12-11 (manifest 1.5.99.1)

### En bref
- [tableur] **Import depuis LaboMath (Grist)** : vos laboratoires deviennent des dossiers et leurs personnes rejoignent l'annuaire, en un clic, après un aperçu.
- [tuiles] **Dossiers en tuiles** : la page d'un domaine montre ses dossiers en tuiles, avec ce qui attend chacun.
- [liste] **Arbre plus lisible** : domaines repliables, une ligne par dossier.
- [dossier] **Depuis vos dossiers Thunderbird** : les mails que vous rangez déjà dans Thunderbird rejoignent vos dossiers d'Argos, en une fois puis au fil de l'eau.

### Ajouté
- Options → Données → **Applications Grist** : désactivé par défaut. Clé d'API Grist (gardée sur cet ordinateur, hors des sauvegardes), adresse du document LaboMath, domaine qui reçoit les laboratoires (Labomaths par défaut). « Lire Grist… » montre un **aperçu** à cocher : laboratoires à créer ou à mettre à jour (avec les changements, avant → après), personnes à ajouter à l'annuaire ou à compléter, lignes inchangées repliées. « Importer » fait d'abord une copie automatique.
- Un laboratoire devient un dossier nommé d'après son établissement, « Nom (Commune) » (ex. « Marguerite de Navarre (Bourges) ») : établissement, coordonnateur·trices, thématique, date de création, établissements associés, années et statuts des rapports (jamais leur contenu), lien vers le document Grist ; ces champs sont ajoutés au domaine s'ils manquent. État : Actif → actif, En projet → en veille, Inactif → clos (à la création ; ensuite proposé sans être coché). Une personne devient une fiche de l'annuaire (nom, prénom, fonction et établissement), complétée sans rien écraser.
- Page d'un domaine : les dossiers s'affichent **en tuiles** (par défaut), en **tableau** ou sur la **carte** (le choix est retenu). Une tuile : nom, état, établissement, deux champs remplis du domaine, conversations à traiter et en attente, prochaine échéance (en rouge si quelque chose attend), marque « Grist » pour un dossier importé. Filtres par état (Actifs, + en veille, Tous) et, si le domaine a des dossiers importés, par origine (Grist, Argos).
- Arbre : chaque domaine se **replie** (flèche devant son nom, choix retenu) ; replié, il montre son nombre de dossiers et seul le dossier ouvert reste visible. Un domaine de plus de 10 dossiers est replié tant que vous ne l'avez pas déplié. Une recherche déplie tout. Dans un domaine, les dossiers créés dans Argos viennent d'abord, puis, sous un trait « Importés de Grist », ceux venus de Grist.
- **Ouvrir l'application Grist** (dans un onglet ou dans le navigateur, selon le réglage) : bouton de la fiche d'un dossier importé, et lien du champ « Grist ». Grist s'ouvre dans un onglet de Thunderbird (connectez-vous une première fois dans cet onglet), ou dans le navigateur (réglage « Ouvrir Grist » d'Options → Applications Grist ; repli automatique si l'onglet ne peut pas s'ouvrir).
- Un nouvel import **met à jour sans dupliquer** : chaque dossier et chaque fiche garde sa ligne Grist ; un dossier créé à la main est retrouvé par son établissement ou son nom. Notes, tâches, conversations et rapports ne sont jamais touchés.

- **Depuis vos dossiers Thunderbird** (encart en tête d'« À classer » tant qu'aucun dossier n'est associé, puis un lien ; ou Options → Suivi des mails → Dossiers Thunderbird) : deux colonnes. À gauche, vos dossiers Thunderbird (dossiers locaux compris) : un clic en prend un (et ses sous-dossiers), qui est lu aussitôt (mails, fils, déjà suivis) et reçoit une destination proposée : le dossier de même nom, celui de l'établissement nommé, celui des personnes de ces mails, « à attribuer plus tard » pour un dossier qui porte le nom d'un domaine, sinon un nouveau dossier dans le domaine du dossier parent (établissement rempli s'il est reconnu). À droite, ce que ça donne dans Argos, mis à jour à chaque choix : dossiers qui reçoivent des fils (+N fils, et d'où ils viennent), dossiers à créer en pointillés (renommables). Un clic sur la destination ouvre un menu : recherche, dossiers par domaine, **nouveau dossier** (créé au rattachement), **nouveau domaine** (créé tout de suite), « Ne pas rattacher ». Période : 3 mois, 6 mois, 12 mois (par défaut), 2 ans ou tout. Rien n'est enregistré avant « Rattacher ». Les fils sont rattachés entiers ; ceux dont le dernier mail a plus de 30 jours passent « Fait », les autres « À traiter » (ou « En attente » si vous avez écrit le dernier). Copie automatique avant ; « Annuler » défait tout (et retire les dossiers créés restés vides).
- Depuis vos dossiers Thunderbird : filtre par compte au-dessus des dossiers (avec le nombre de dossiers pris dans chacun), retenu d'une fois sur l'autre.
- **À classer** : les fils qui ont des mails non lus sont mis en avant (point bleu, objet en gras) et comptés en tête de liste ; un mail lu dans Thunderbird met la vue à jour.
- Ensuite, chaque dossier Thunderbird reste **associé** à son dossier d'Argos : un mail qui y arrive (filtre) ou que vous y rangez rejoint le dossier d'Argos ; ceux rangés pendant que Thunderbird était fermé sont rattrapés à la prochaine lecture d'« À classer ». Un dossier renommé ou déplacé dans Thunderbird reste associé. Options → Dossiers Thunderbird : liste des associations, « Mettre en pause », « Retirer » (les fils déjà rattachés restent).
- Options → Sauvegarde → **Ouvrir le dossier des sauvegardes** : montre la dernière sauvegarde dans le Finder ou l'Explorateur (sinon le dossier des téléchargements).
- Options → Sauvegarde → **Repartir de zéro…** : efface domaines, dossiers, conversations, annuaire, tâches, règles et dossiers Thunderbird associés pour repartir d'une base neuve. Une sauvegarde est d'abord téléchargée et une copie automatique faite (« Restaurer » annule) ; case « Garder les réglages de cet ordinateur » (apparence, comptes, agendas, clés, délais) ; confirmation en tapant EFFACER. La liste des établissements reste.

### Modifié
- Arbre : un dossier tient sur une ligne ; un nom trop long est coupé et s'affiche en entier au survol.

### Données
- Nouveau réglage `correspondancesTb` : les dossiers Thunderbird associés (adresse du compte, chemin du dossier, dossier d'Argos), inclus dans les sauvegardes. Pas de conversion.
- Les dossiers et les fiches de l'annuaire importés gardent leur origine Grist (`source` : document, table, ligne), incluse dans les sauvegardes. Pas de conversion.

### Confidentialité
- Nouvelle permission **facultative** « Téléchargements » (`downloads`), demandée au premier clic sur « Ouvrir le dossier des sauvegardes » : Argos enregistre ensuite ses sauvegardes par elle pour pouvoir les montrer dans le dossier. Aucune connexion.
- Nouvelle connexion, **seulement si vous activez l'import** et seulement quand vous cliquez « Lire Grist… » ou « Importer » : Argos lit les tables Laboratoires, Personnes, Etablissements et Rapports de votre document sur grist.numerique.gouv.fr, avec votre clé ; il n'y écrit jamais et n'envoie rien d'Argos. Les colonnes chiffrées de LaboMath ne sont pas lues. Grist ouvert dans un onglet de Thunderbird : votre session Grist est gardée par Thunderbird, comme par un navigateur ; Argos n'y a pas accès. Nouvelle permission **facultative** d'accès à grist.numerique.gouv.fr, demandée à l'activation et rendue à la désactivation.

## [1.5.0-rc.1] — 2026-12-07 (manifest 1.4.99.1)

### En bref
- [etincelles] **Rapport d'activité par Albert** : l'IA de l'État rédige le point d'un dossier, à votre demande ; vous voyez avant ce qui part.
- [tuiles] **Fiche en tuiles** : un résumé par section (tâches, conversations à traiter, rendez-vous…) ; un clic ouvre la section en grand.
- [fichierTexte] **Section Rapports** : les rapports sont gardés dans la fiche, datés, à relire, copier ou supprimer.

### Ajouté
- Options → Données → **Assistant (Albert)** : désactivé par défaut. Clé d'API d'Albert (gardée sur cet ordinateur, hors des sauvegardes), « Tester la connexion » et choix du modèle, domaines exclus (PPCR exclu d'office à la première activation), journal « Ce qui est parti » (date, objet, nombre de caractères ; jamais le texte).
- Fiche d'un dossier → **Rapport…** (seulement si l'assistant est activé et le domaine non exclu) : aperçu du texte exact envoyé (champs, tâches, rendez-vous, conversations et leurs états ; en option, le texte des mails sans les citations, coupé au-delà de 40 000 caractères, et les notes), puis « Envoyer à Albert », avec le temps écoulé. Le rapport (En bref, Chronologie, En cours, Prochaines étapes) est enregistré dans la nouvelle section **Rapports** de la fiche : datés, du plus récent au plus ancien, à copier ou supprimer ; une puce « i » donne au survol le modèle, le temps de réponse, ce qui a été envoyé et les jetons comptés par Albert ; ils ne sont jamais renvoyés à Albert. Leur texte est trouvé par la recherche.

### Modifié
- **Fiche d'un dossier en tuiles** (par défaut) : une tuile par section (Notes, Rapports, Tâches, Conversations, Rendez-vous, Interlocuteurs, Documents, Liens) avec son résumé (début des notes, tâches à faire et prochaine échéance, conversations à traiter, prochain rendez-vous…), marquée quand quelque chose attend ; un clic ouvre la section en grand sous la grille, une seule à la fois (retenue d'une fiche à l'autre), un second clic la referme. « Tuiles / Liste » revient à l'affichage d'avant.

### Données
- Les dossiers peuvent avoir des rapports (`rapports`), inclus dans les sauvegardes. Pas de conversion : un dossier sans rapport n'a pas ce champ.

### Confidentialité
- Nouvelle connexion, **seulement si vous activez l'assistant** et seulement à votre clic : le texte montré dans l'aperçu part vers albert.api.etalab.gouv.fr (Albert, DINUM). Aucune adresse e-mail n'y figure (retirées, y compris dans le texte des mails) ; les noms et les rôles connus, oui. Les notes seulement si vous cochez la case ; les rapports déjà faits, jamais. Rien n'est envoyé automatiquement, rien des domaines exclus. Nouvelle permission **facultative** d'accès à albert.api.etalab.gouv.fr, demandée à l'activation et rendue à la désactivation.

## [1.4.0-rc.2] — 2026-12-06 (manifest 1.3.99.2)

### En bref
- [etincelles] **Un problème, une idée ?** : dites-le en deux clics, sur GitHub ou par mail, avec un diagnostic sans données personnelles.
- [personnes] **Par mail** : un mail pré-rempli s'ouvre dans Thunderbird ; vous complétez et envoyez.
- [coche] **Signaler ce problème** : chaque message d'erreur propose de le signaler, avec le détail utile.

### Ajouté
- Options → Démarrage → **Un problème, une idée ?** : diagnostic à joindre (versions d'Argos et de Thunderbird, système, apparence, nombre de domaines et de dossiers ; jamais de contenu), « Un problème » ou « Une idée », chacun sur GitHub (ticket pré-rempli, modèles guidés) ou par mail à argos.feedback@proton.me : « Par mail… » ouvre dans Thunderbird un mail pré-rempli (objet « [Argos] Problème : » ou « [Argos] Idée : », trame et diagnostic) que vous complétez et envoyez vous-même. Aussi : un lien en bas de l'arbre, toujours visible, et une carte en fin de « Quoi de neuf ».
- Les messages d'erreur (fiche, fil, carte, agenda, statistiques, fenêtre de rattachement…) proposent **« Signaler ce problème »** au lieu de « voir la console » : l'erreur technique et le diagnostic sont joints au mail ou au ticket, à relire avant d'envoyer.

### Confidentialité
- « Signaler un problème » et « Proposer une idée » ouvrent GitHub dans le navigateur, à votre clic, avec le diagnostic que vous voyez avant ; rien n'est envoyé automatiquement. Le ticket est public.

## [1.4.0-rc.1] — 2026-12-06 (manifest 1.3.99.1)

### En bref
- [statistiques] **Statistiques** : vos dossiers, votre activité des 12 dernières semaines et vos délais de réponse, d'un clic en haut de l'onglet.
- [archive] **Stockage** : ce qu'Argos occupe dans Thunderbird, et un peu de ménage (Options → Données).
- [telecharger] **Reprendre une sauvegarde** : dès les premiers pas, après une réinstallation ou sur un autre ordinateur.

### Ajouté
- Options → Données → **Stockage** : place occupée par Argos dans Thunderbird, détail par type de données (éléments, taille approchée), réglages les plus lourds, copies automatiques, date du premier lancement, de la dernière sauvegarde et de la liste des établissements. Ménage, chaque fois avec confirmation : vider la copie des agendas Google (relue ensuite), supprimer les copies automatiques sauf la plus récente, oublier les mails écartés et les suggestions refusées « pas pour ce fil ».
- Vue **Statistiques** (bouton « Statistiques » en haut de l'onglet, entre Actualiser et Options ; un second clic ramène à la vue d'avant ; aussi depuis la carte Stockage) : dossiers et conversations par état, tâches, rendez-vous rattachés, personnes ; tableau par domaine ; activité des 12 dernières semaines (conversations classées, passées à Fait, tâches faites), avec les chiffres en tableau ; classement (à la main / par règle, suggestions suivies, corrections, règles) ; délai de réponse médian et plus longues attentes en cours.
- Premiers pas : « Vous avez déjà utilisé Argos ? Importer une sauvegarde… » dès la première étape (réinstallation, autre ordinateur) ; les premiers pas sont alors passés. Le paragraphe « Vos données » cite aussi les agendas Google.
- Si la base d'Argos ne peut plus être ouverte (structure modifiée par une version plus récente) : message clair, et moyen de l'effacer pour importer une sauvegarde.

### Modifié
- Pour le développement : la version de développement (`npm run build`) est un module à part (« Argos (développement) », icône rouge, sa propre base) : la charger ou la retirer ne touche plus jamais Argos installé ni ses données.

### Confidentialité
- Rien de nouveau ne sort de l'ordinateur : stockage et statistiques sont calculés sur place, sans permission en plus.

## [1.3.0-rc.1] — 2026-12-06 (manifest 1.2.99.1)

### En bref
- [caseCochee] **Tâches** : une liste de choses à faire dans chaque dossier, avec une échéance si besoin.
- [horloge] **Dans Aujourd'hui** : les tâches du jour et celles en retard, à cocher sur place.
- [calendrier] **Dans le calendrier** : chaque tâche à sa date ; « + tâche » prépare un rendez-vous la veille.
- [telecharger] **Vers Google Agenda** : une tâche s'y ajoute en un clic, ou toutes par un fichier .ics.

### Ajouté
- **Tâches des dossiers** : section « Tâches » de la fiche (après les notes) ; texte, échéance facultative, case « faite » (les faites se replient), modifiables sur place. Aujourd'hui montre les tâches du jour et en retard ; le calendrier les place à leur date (case à cocher, un clic sur le texte ouvre le dossier). Bandeau d'un mail rattaché : « Tâche… » (dans un dossier du mail, avec un lien pour rouvrir le mail). Détail d'un rendez-vous rattaché : « + tâche » crée « Préparer : … » pour la veille. L'entrée « Agenda » de l'arbre apparaît aussi sans agenda Google, dès qu'une tâche a une échéance ; dans la vue, une puce « Tâches » les masque ou les remontre, comme celles des agendas. Week-end masqué : « N éléments ce week-end » signale les rendez-vous et tâches du samedi ou du dimanche, un clic l'affiche.
- **Exporter les tâches** (des copies : rien n'est mis à jour ensuite) : bouton « Ajouter à Google Agenda » d'une tâche (page de création de Google, pré-remplie, ouverte dans le navigateur : vous vérifiez et enregistrez chez Google) ; fichier `.ics` des tâches à échéance d'un dossier (fiche) ou de tous (vue Agenda, « Tâches (.ics) »), à importer dans Google Agenda (de préférence un agenda dédié) ou Thunderbird.

### Confidentialité
- « Ajouter à Google Agenda » envoie à Google, **seulement quand vous cliquez**, le texte de la tâche, sa date et le nom du dossier (dans l'adresse de la page ouverte dans votre navigateur, avec le compte Google qui y est connecté). Le fichier `.ics` ne sort pas de l'ordinateur sans vous. Aucune permission en plus.

### Données
- Tâches gardées dans leur dossier (`Dossier.taches`), **incluses dans les sauvegardes**. Supprimer un dossier supprime ses tâches. Format inchangé (2).

## [1.2.0-rc.1] — 2026-12-06 (manifest 1.1.99.1)

### En bref
- [calendrier] **Agendas Google** : vos agendas, en lecture seule, dans Aujourd'hui et dans une vue « Agenda » par mois, semaine ou jour.
- [dossier] **Rendez-vous dans les dossiers** : rattachez un événement (ou toute sa série) à un dossier ; Argos propose le bon d'après les invités.

### Ajouté
- **Agendas Google en lecture seule** (Options → Agendas) : collez l'« adresse secrète au format iCal » d'un agenda (ou l'adresse publique d'un agenda partagé), avec un nom et une couleur. Aujourd'hui montre les événements du jour et du lendemain. La vue « Agenda » de l'arbre les présente par **mois** (par défaut), **semaine**, **jour** ou en **liste** ; samedi et dimanche masqués par défaut (case « Week-end ») ; avec plusieurs agendas, un clic sur le nom de l'un d'eux le masque ou le remontre (dans la vue et dans Aujourd'hui) ; ← → et T (aujourd'hui) au clavier ; un clic sur un événement le détaille (lieu, organisateur, invités, description). Argos ne peut rien modifier dans Google Agenda.
- **Rendez-vous rattachés aux dossiers** : dans le détail d'un événement, « Classer dans … » (suggestions d'après les invités et l'organisateur, l'établissement ou le nom du dossier dans le titre ou le lieu) ou « Rattacher à un dossier… » ; pour un événement qui se répète, ce rendez-vous seul ou toute la série. Un événement rattaché porte l'icône de son domaine dans le calendrier, un événement à classer est entouré de pointillés. Nouvelle section **Rendez-vous** dans la fiche (à venir, passés ; « → champ date » reporte la date dans un champ du dossier, utile pour PPCR). Un rendez-vous supprimé ou annulé dans Google Agenda reste dans son dossier, barré, sous « Supprimés de l'agenda », et Aujourd'hui le signale (« Garder dans le dossier » ou « × ») ; Argos distingue ce cas d'un rendez-vous simplement trop ancien (« copie »), d'un agenda retiré ou d'un agenda masqué dans Options.

### Corrigé
- « Quoi de neuf » ne s'ouvrait pas toujours après une mise à jour (Thunderbird qui démarre, onglet pas encore prêt) : il s'ouvre maintenant dès que la fenêtre est là, ou à la prochaine ouverture d'Argos.

### Confidentialité
- Nouvelle connexion, **seulement si vous ajoutez un agenda** : lecture de l'agenda sur calendar.google.com (au plus toutes les 30 minutes), qui révèle à Google votre adresse IP et l'heure de lecture. Permission facultative « lire calendar.google.com », demandée au premier agenda, rendue à la suppression du dernier. L'adresse secrète reste sur l'ordinateur : ni dans les sauvegardes exportées, ni dans les copies téléchargées ; un import la garde.

### Données
- Nouveaux réglages propres à l'ordinateur (hors sauvegardes) : `agendas` (nom, couleur, adresse) et `agendaCache` (dernière lecture : 60 jours avant à 180 jours après). Format inchangé (2).
- Rendez-vous rattachés : gardés dans le dossier (titre, dates, lieu, nom de l'agenda), **inclus dans les sauvegardes** comme les notes ; jamais l'adresse de l'agenda.

## [1.1.0-rc.1] — 2026-12-05 (manifest 1.0.99.1)

Version de test de la 1.1 : classer plus vite et plus juste, détacher un mail hors sujet, annuler une action. Format des données inchangé (2).

### En bref
- [ciseaux] **Détacher un mail** : une réponse hors sujet quitte sa conversation d'un clic.
- [etincelles] **Argos apprend** : il propose des règles d'après vos classements et met en pause celles qui se trompent.
- [drapeau] **Classer depuis le mail** : le bandeau propose le dossier probable, la fenêtre montre aussi vos dossiers récents.
- [palette] **Icônes de domaine** : 28 au choix, à la place de la pastille de couleur.
- [liste] **Arbre filtré** : dossiers actifs, en veille ou tous.
- [actualiser] **Annuler** : un message confirme chaque action sur une conversation, avec « Annuler ».
- [cadeau] **Quoi de neuf** : après chaque mise à jour, Argos présente ses nouveautés.

### Ajouté
- **Classer depuis le mail** : sur un mail qui n'est dans aucun dossier, le bandeau propose « Classer dans … ? » (trait plein : suggestion sûre ; pointillés : probable). Un clic ouvre la fenêtre de rattachement avec ce dossier choisi : rien n'est rattaché sans votre accord.
- **Fenêtre de rattachement** : avant toute recherche, les suggestions pour ce mail, vos 5 dossiers récents, puis tous les dossiers. Entrée ne valide d'office qu'une suggestion sûre. Après un rattachement, « Toujours classer ainsi… » crée une règle pré-remplie.
- **Détacher un mail** de sa conversation, quand quelqu'un a répondu à un vieux mail pour parler d'autre chose : « Détacher ce mail… » dans le bandeau, ou les ciseaux d'un mail dans le fil de la fiche. Les réponses qu'il a reçues partent avec lui. Ensuite, classez-les ailleurs, ou laissez-les dans « À classer » : ils y restent, marqués « Détaché », même anciens. Les réponses à venir ne rejoignent plus l'ancienne conversation, qui reprend l'état qu'elle avait avant ces mails.
- **Argos apprend de vos classements** :
  - quand 3 conversations du même expéditeur (ou de la même liste) ont été classées à la main dans le même dossier, « À classer » propose d'en faire une règle ;
  - une règle « Proposer » suivie 5 fois sans erreur peut passer en « Classer automatiquement » (c'est vous qui décidez) ;
  - une règle « Classer automatiquement » qui s'est trompée 2 fois (conversation déplacée ou retirée dans les 7 jours) se met en pause, et Aujourd'hui le signale.
- **Règles intégrées** (Options → Règles) : les suggestions qu'Argos fait de lui-même (établissement, rôle, personne déjà dans un dossier, compte habituel) et le repli des diffusions, chacune avec un interrupteur. Bilan de chaque règle et de chaque sorte de suggestion.
- **Annuler** : après un changement d'état, un retrait, un déplacement, un classement ou un détachement, un message en bas de l'onglet dit ce qui vient d'être fait, avec « Annuler » (tant que rien d'autre n'a touché ces conversations).
- **Quoi de neuf** : après une mise à jour, Argos s'ouvre une fois sur les nouveautés. À revoir dans Options → Version et mises à jour.
- **Icône de domaine**, facultative : 28 au choix, à la place de la pastille de couleur.
- **Arbre** : filtre des dossiers par état (Actifs, + en veille, Tous), gardé d'une fois sur l'autre.

### Modifié
- Arbre : les dossiers clos sont affichés par défaut (filtre « Tous »).
- Toute modification d'une règle met aussitôt à jour « À classer » et les suggestions des bandeaux.
- Un mail rejoint la conversation du mail auquel il répond directement, et non plus la plus ancienne qu'il cite.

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
