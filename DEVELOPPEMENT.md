# Développer Argos

Prérequis : Node.js 20 ou plus, Thunderbird 128 ou plus. Le contexte complet (concepts, décisions, pièges) est dans `CLAUDE.md`.

```
npm install
npm run build      # → dist/ (à charger dans Thunderbird)
npm run watch      # reconstruit à chaque modification (pas le bandeau : relancer npm run build)
npm run typecheck
```

## Essayer dans Thunderbird

> **Attention : jamais dans votre profil habituel.** Un module temporaire qui porte le même identifiant qu'Argos installé le remplace ; le retirer, ou installer le `.xpi` par-dessus, **désinstalle Argos et efface ses données**. Créez un profil de test : `thunderbird -P` (gestionnaire de profils), puis revenez à votre profil habituel après les essais.

1. Dans le profil de test : **Outils → Outils de développement → Déboguer les modules** (ou `about:debugging`).
2. **Charger un module temporaire…**, puis choisir `dist/manifest.json`.
3. Après chaque `npm run build` : **Recharger** sur la même page. Un module temporaire disparaît quand on quitte Thunderbird.

Erreurs de l'arrière-plan : bouton « Examiner » ; erreurs d'une page : sa propre console.

### Mode développement et base utilisée (depuis la 1.4)

Une version chargée en débogage demande, au premier lancement, **quelle base utiliser** : la base réelle (celle de la version installée : copie automatique d'abord, sauvegarde téléchargée si la case est cochée), ou une **base de test** à part (recopiée depuis la base réelle, vide, ou celle de la dernière fois), que la version installée n'ouvre jamais. Un bandeau rappelle le mode et la base ; « Changer de base… » recharge le module. De retour à la version installée, Argos signale le passage et propose de garder les données ou de revenir à la copie d'avant.

Ce dialogue n'empêche pas l'effacement au retrait du module : **avant de déboguer dans un profil qui a de vraies données**, passer à `true` dans Paramètres → Général → Éditeur de configuration :

- `extensions.webextensions.keepStorageOnUninstall`
- `extensions.webextensions.keepUuidOnUninstall`

Tant que ce passage n'a pas été vérifié de bout en bout dans un profil de test (installer le `.xpi`, créer des données, régler, charger la version de développement, la retirer, redémarrer, retrouver les données), la règle ci-dessus reste : **pas dans le profil habituel**.

## Captures et site de présentation

```
npm run build && npm run captures   # docs/captures/<apparence>/<vue>.png, données fictives
npm run site                        # docs/*.html (aussi lancé par npm run publier)
```

Le site est le dossier `docs/` du dépôt, servi par GitHub Pages. Les captures utilisent Chrome sans fenêtre (variable `CHROME` pour indiquer son chemin) et les données inventées de `scripts/captures/donnees.js`.

## Publier une version

Voir « Versions » dans `CLAUDE.md` : CHANGELOG et versions, `npm run publier`, `git push`, Release GitHub avec le `.xpi`, puis seulement `updates.json` (et `docs/`).
