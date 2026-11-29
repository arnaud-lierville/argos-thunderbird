# Argos — extension Thunderbird de suivi de dossiers

Contexte pour Claude. La spec complète est dans le doc Claude « Argos — spécification de l'extension Thunderbird », et la maquette des écrans dans « Argos — maquette de l'extension Thunderbird ». Ce fichier en reprend l'essentiel.

## But

Rattacher les conversations de la messagerie académique à des **dossiers** et voir ce qui reste à traiter. Les mails ne sont jamais déplacés ni modifiés : l'extension les relie aux dossiers et y renvoie d'un clic. Tout reste local (IndexedDB dans Thunderbird) ; aucun envoi vers un service externe.

## Concepts

- **Domaine** (RPDM2, Labomaths, PPCR) → contient des **dossiers**. Chaque domaine définit ses **champs propres** (voir `src/seed.ts`).
  - RPDM2 : un dossier = un collège ou une équipe accompagnée.
  - Labomaths : un dossier = un laboratoire.
  - PPCR : un dossier = un rendez-vous de carrière.
- **Conversation** : un fil de mails, reconstitué à partir de `Message-ID`, `In-Reply-To`, `References`. On rattache toujours la conversation entière ; un mail peut en être détaché (V1, à faire).
- **Rattachement** : conversation ↔ dossier (ou domaine seul), avec un état : À traiter, En attente, Pour info, Fait. Une conversation peut être dans plusieurs dossiers.
- **États d'un dossier** : actif, en veille, clos.
- **Relance** : une conversation « En attente » sans réponse depuis 7 jours (réglable) remonte dans la vue Aujourd'hui. Une réponse reçue la repasse « À traiter ».

## Décisions

- Comptes : messagerie académique seule (Gmail écarté pour l'instant).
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

Règles :
- Les pages ne touchent jamais IndexedDB directement : elles passent par `envoyer()` (messages.ts) et `traiter()` (background.ts).
- Les mails sont repérés par leur `headerMessageId` (stable quand un mail est déplacé), jamais par leur `id` numérique Thunderbird, qui n'est valable que pendant la session.
- Les API de liste renvoient un tableau en MV2 et un objet `{ messages, id }` en MV3 : passer par `enTableau()`.
- La permission `messagesModify` sert uniquement à injecter le bandeau (`scripting.messageDisplay`). L'extension ne modifie aucun mail.
- `messenger` est typé `any` (`src/env.d.ts`) : ajouter des types au fil de l'eau.

## Commandes

```
npm install
npm run build      # → dist/ (à charger dans Thunderbird)
npm run watch      # rebuild à chaque modification (le bandeau n'est pas inclus : relancer npm run build)
npm run typecheck
npm run xpi        # → argos.xpi
```

Tester : Thunderbird → Outils → Outils de développement → Déboguer les modules → Charger un module temporaire → `dist/manifest.json`. Après chaque build, cliquer « Recharger ». Les erreurs de l'arrière-plan sont dans « Examiner » ; celles des pages dans leur propre console.

## Avancement

Le squelette fonctionne de bout en bout pour : création des domaines au premier lancement, espace « Dossiers », bandeau, popup de rattachement, création de dossier, suivi des réponses.

Reste à faire pour la V1 :
1. Onglet : vue Aujourd'hui (à traiter + en attente au-delà du délai), fil des conversations dans la fiche, changement d'état en un clic, ouverture d'un mail depuis la fiche (`messages.query({ headerMessageId })` puis `messageDisplay.open`).
2. Fiche : édition des champs propres, des notes, de l'état du dossier ; formulaire « Nouveau dossier » (remplacer les `prompt`).
3. Bandeau : changer l'état et ouvrir la fiche depuis le bandeau ; « + Autre dossier ».
4. Clic droit sur la liste des mails : rattacher toute la sélection.
5. Détacher un mail de sa conversation.
6. Options : délai de relance.
7. Export / import JSON.
8. Vérifier le comportement sur Windows.

V2 : règles de suggestion, pièces jointes regroupées, étiquettes Thunderbird en option, archivage d'un dossier clos.
V3 : Albert (résumés, actions, suggestions), avec domaines exclus (PPCR notamment).

## Style

Code et commentaires en français pour le métier (noms des concepts), interface en français. TypeScript strict, pas de framework pour l'instant ; React seulement si l'onglet le justifie.
