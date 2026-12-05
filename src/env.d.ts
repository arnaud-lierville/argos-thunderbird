// API des extensions Thunderbird (namespace `messenger`).
// Typage volontairement lâche pour démarrer ; à remplacer par des types plus
// précis au fil du développement (voir la doc : https://webextension-api.thunderbird.net/en/mv3/).
declare const messenger: any;

/** Fichier texte intégré au build (Vite, suffixe ?raw). */
declare module "*?raw" {
  const contenu: string;
  export default contenu;
}
