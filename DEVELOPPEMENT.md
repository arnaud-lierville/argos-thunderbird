# Développer Argos

Prérequis : Node.js 20 ou plus, Thunderbird 128 ou plus. Le contexte complet (concepts, décisions, pièges) est dans `CLAUDE.md`.

```
npm install
npm run build      # → dist/ : version de développement, module à part (à charger dans Thunderbird)
npm run build:publication  # → dist/ avec le manifest de publication (npm run xpi et npm run publier, qui remettent ensuite dist/ en développement)
npm run watch      # reconstruit à chaque modification (pas le bandeau : relancer npm run build)
npm run typecheck
```

## Essayer dans Thunderbird

`npm run build` (ou `npm run watch`) construit la **version de développement** : un module à part pour Thunderbird (« Argos (développement) », identifiant `argos-dev@arnaud.local`, icône rouge, sans mise à jour automatique), avec **sa propre base**. La charger ou la retirer ne touche jamais Argos installé ni ses données ; elle peut donc être essayée dans le profil habituel.

1. **Outils → Outils de développement → Déboguer les modules** (ou `about:debugging`).
2. **Charger un module temporaire…**, puis choisir `dist/manifest.json`.
3. Après chaque `npm run build` : **Recharger** sur la même page. Un module temporaire disparaît quand on quitte Thunderbird, et sa base peut disparaître avec lui : réimporter une sauvegarde au besoin.
4. Pendant les essais, **désactiver** Argos installé (Modules complémentaires → Désactiver, ce qui garde ses données) : sinon espace, bandeau et menus sont en double.
5. Pour travailler sur ses données : exporter une sauvegarde depuis Argos installé (Options → Sauvegarde → Exporter), puis l'importer dans la version de développement. Rien ne revient dans Argos installé.

> **Ne jamais charger en module temporaire un `dist/` construit par `npm run xpi` ou `npm run publier`** : il porte l'identifiant d'Argos installé ; le retirer désinstalle Argos et **efface sa base** (vécu le 03/12 et le 06/12/2026). Le bandeau rouge de l'onglet confirme qu'on est bien dans la version de développement.

Erreurs de l'arrière-plan : bouton « Examiner » ; erreurs d'une page : sa propre console.

## Captures et site de présentation

```
npm run build && npm run captures   # docs/captures/<apparence>/<vue>.png, données fictives
npm run site                        # docs/*.html (aussi lancé par npm run publier)
```

Le site est le dossier `docs/` du dépôt, servi par GitHub Pages. Les captures utilisent Chrome sans fenêtre (variable `CHROME` pour indiquer son chemin) et les données inventées de `scripts/captures/donnees.js`.

## Publier une version

Voir « Versions » dans `CLAUDE.md` : CHANGELOG et versions, `npm run publier`, `git push`, Release GitHub avec le `.xpi`, puis seulement `updates.json` (et `docs/`).
