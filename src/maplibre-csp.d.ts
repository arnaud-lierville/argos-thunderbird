// Variante « CSP » de MapLibre (même API) : son worker est un fichier local, ce qu'exige
// la politique de sécurité d'une extension (pas de worker créé depuis un blob).
declare module "maplibre-gl/dist/maplibre-gl-csp.js" {
  export * from "maplibre-gl";
}
declare module "*?url" {
  const url: string;
  export default url;
}
