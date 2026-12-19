# Argos

**Vos dossiers, à partir de vos mails.** Argos est une extension pour Thunderbird. Elle rattache les conversations de votre messagerie académique à des dossiers (un collège accompagné, un laboratoire, un rendez-vous de carrière…) et montre chaque jour ce qui reste à traiter.

Les mails ne sont jamais déplacés ni modifiés. Toutes les données restent dans Thunderbird, sur votre ordinateur.

**Présentation, captures et téléchargement : [arnaud-lierville.github.io/argos-thunderbird](https://arnaud-lierville.github.io/argos-thunderbird/)**

![Aujourd'hui : ce qui est à traiter, les échéances et les relances](docs/captures/native/aujourdhui.png)

## Ce que fait Argos

- **Rattacher** une conversation entière à un dossier, en un geste, avec un état : À traiter, En attente, Pour info, Fait. Les réponses suivantes suivent toutes seules ; un mail hors sujet se détache de sa conversation. Sur un mail hors dossier, le bandeau propose le dossier probable ; la fenêtre de rattachement montre les suggestions et les dossiers récents en tête.
- **Aujourd'hui** : ce qui attend une action, les tâches du jour, les échéances proches, les relances sans réponse, et vos agendas Google du jour si vous en ajoutez.
- **Tâches** : une liste par dossier, avec échéance, dans Aujourd'hui et le calendrier ; exportables vers Google Agenda (une copie).
- **Mon profil** : vos rôles (fonction, lieu, résidence administrative, domaines couverts) et votre lieu de résidence personnelle, dès les premiers pas ; points de départ des déplacements.
- **Déplacements** : dans les domaines qui les activent, un parcours par déplacement (départ du lieu de résidence personnelle, administrative ou d'ailleurs, étapes, retour), ses km (estimés sans connexion, corrigeables), l'ordre de mission et le remboursement des frais ; saisie depuis la fiche d'un dossier ou directement dans la vue Déplacements ; synthèse par domaine et pour tous, carte des parcours, rappels dans Aujourd'hui, export CSV ; km par la route avec l'IGN si vous l'activez.
- **Agenda** : vos agendas Google (adresse iCal secrète ou publique), en lecture seule, par mois, semaine ou jour ; un rendez-vous se rattache à un dossier, qui le montre dans sa fiche.
- **À classer** : les mails récents hors dossiers, avec des suggestions, en tuiles (prêts à classer, à décider, détachés, diffusions, écartés) ; « Tout classer » range d'un clic ceux dont le dossier est sûr ; des règles peuvent classer d'office. Argos propose des règles d'après vos classements, les passe en automatique avec votre accord et met en pause celles qui se trompent.
- **Messageries web** : une messagerie web (Zulip…) consultée dans un onglet de Thunderbird, ouverte depuis l'arbre d'Argos ou par un bouton de la barre des espaces (WhatsApp Web refuse Thunderbird).
- **Depuis vos dossiers Thunderbird** : les mails déjà rangés dans vos dossiers Thunderbird rejoignent des dossiers d'Argos, en une fois, puis au fil de l'eau (un mail rangé, à la main ou par un filtre, suit son dossier).
- **Page d'un domaine** : ses dossiers en tuiles (ce qui attend chacun), en tableau ou sur la carte, filtrés par état.
- **Fiche de dossier**, en tuiles (un résumé par section) ou en liste : champs propres au domaine, notes en Markdown avec formules, interlocuteurs, pièces jointes et liens trouvés dans les mails.
- **Rapport d'activité par Albert** (facultatif, désactivé par défaut) : l'IA de l'État rédige le point d'un dossier, à votre clic, après vous avoir montré le texte envoyé (sans adresses e-mail ; notes et texte des mails seulement si vous cochez) ; rapports gardés dans la fiche, datés ; domaines exclus (PPCR d'office).
- **Stockage et statistiques** : ce qu'Argos occupe, un peu de ménage, et vos chiffres (états, activité des 12 dernières semaines, classement, délais de réponse), calculés sur l'ordinateur.
- Annuaire des établissements de l'académie d'Orléans-Tours, carte, recherche, plusieurs comptes, quatre apparences, une icône par domaine si vous le souhaitez.

## Installer

1. Télécharger le fichier `.xpi` de la dernière version dans les [Releases](https://github.com/arnaud-lierville/argos-thunderbird/releases).
2. Thunderbird → **Outils → Modules complémentaires et thèmes** → roue dentée → **Installer un module depuis un fichier…**
3. Les mises à jour arrivent ensuite toutes seules ; après chacune, Argos s'ouvre sur « Quoi de neuf ».

Thunderbird 128 ou plus, sur Mac ou Windows.

> **Désinstaller Argos efface ses données** (pas les mails). Pour mettre à jour, laissez faire la mise à jour automatique, et exportez de temps en temps une sauvegarde : **Options → Sauvegarde → Exporter les données**. Pour passer à un autre ordinateur : **M'envoyer la sauvegarde par mail** (chiffrée), puis « Restaurer » sur l'autre.

## Vos données

Tout reste dans Thunderbird. Seules connexions, en lecture seule : l'Annuaire de l'éducation (liste des établissements), le fond de carte OpenFreeMap, la vérification quotidienne des mises à jour sur GitHub et, si vous en ajoutez, vos agendas Google (calendar.google.com). Si vous acceptez les itinéraires IGN (question posée au premier déplacement, ou Options → Données), Argos envoie automatiquement à data.geopf.fr les coordonnées des points de chaque parcours saisi (ni noms ni dossier), et « Localiser (IGN) » l'adresse que vous avez tapée. Si vous activez l'assistant, « Rapport… » envoie à Albert (albert.api.etalab.gouv.fr), à votre clic, le texte que vous voyez dans l'aperçu. « Ouvrir le dossier des sauvegardes », ou la case « Avant chaque mise à jour, télécharger une sauvegarde », demande l'autorisation « Téléchargements » (sans connexion) ; avec la case, une sauvegarde est enregistrée d'office dans vos téléchargements dès qu'une nouvelle version est annoncée. « Ajouter à Google Agenda » sur une tâche, ou « Signaler un problème » sur GitHub, ouvre la page dans votre navigateur, à votre clic. Une messagerie web que vous ajoutez (Options → Profil et comptes) s'ouvre dans un onglet de Thunderbird qui charge son site comme un navigateur ; Argos ne lui envoie rien. « M'envoyer la sauvegarde par mail » (Options → Sauvegarde) prépare un mail à votre compte par défaut avec toutes vos données Argos chiffrées par une phrase de passe (retenue sur l'ordinateur seulement si vous le choisissez) ; c'est vous qui l'envoyez, et il reste dans votre boîte mail. « Exporter les réglages de cet ordinateur » enregistre, chiffrés, ce que la sauvegarde ne contient pas (agendas, clé d'Albert, résidence personnelle…). Détails : [Vos données](https://arnaud-lierville.github.io/argos-thunderbird/confidentialite.html).

## Un problème, une idée ?

Dans Argos : **Options → Un problème, une idée ?** Le diagnostic proposé (versions, système ; jamais de mails ni de noms) aide à reproduire. Avec un compte GitHub : [ouvrir un ticket](https://github.com/arnaud-lierville/argos-thunderbird/issues/new/choose). Sinon, par mail : argos.feedback@proton.me.

## Licence

Argos est un logiciel libre, sous licence [EUPL 1.2](LICENSE). Les composants inclus (polices, icônes, bibliothèques) gardent leur licence : voir [LICENCES-TIERS.md](LICENCES-TIERS.md).

Pour contribuer ou essayer une version en cours : [DEVELOPPEMENT.md](DEVELOPPEMENT.md).
