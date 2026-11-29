# Argos

Extension Thunderbird pour suivre ses dossiers à partir de ses mails : on rattache chaque conversation à un dossier (RPDM2, Labomaths, PPCR…), avec un état, et l'onglet « Mes dossiers » montre ce qui reste à traiter.

Les mails ne sont jamais déplacés ni modifiés, et toutes les données restent dans Thunderbird.

## Installer pour développer

Prérequis : Node.js 20 ou plus, Thunderbird 128 ou plus.

```
npm install
npm run build
```

Puis dans Thunderbird :

1. Menu **Outils → Outils de développement → Déboguer les modules** (ou `about:debugging` dans un onglet).
2. **Charger un module temporaire…**, puis choisir `dist/manifest.json`.
3. Un bouton **Dossiers** apparaît dans la barre de gauche, un bouton **Rattacher à un dossier** au-dessus de chaque mail, et un bandeau Argos en haut du mail affiché.

Après une modification : `npm run build`, puis **Recharger** sur la même page. Un module temporaire disparaît quand on quitte Thunderbird : il faut le recharger à chaque lancement (ou installer le `.xpi`).

## Utiliser

- Ouvrir un mail, cliquer sur **Rattacher à un dossier** (ou `Ctrl+Maj+D`), taper quelques lettres, choisir le dossier et l'état, Entrée.
- Si le dossier n'existe pas : taper son nom et choisir « + Créer … dans RPDM2 » (ou un autre domaine).
- Les réponses suivantes de la conversation sont rattachées automatiquement.

## Construire un fichier d'installation

```
npm run xpi
```

Le fichier `argos.xpi` s'installe depuis **Outils → Modules complémentaires → ⚙ → Installer un module depuis un fichier**. Thunderbird peut refuser un module non signé : dans ce cas, garder le chargement temporaire pendant le développement.
