// Applique l'apparence mémorisée avant le premier affichage (script classique, chargé dans <head>).
// La valeur de référence est le réglage « apparence » de la base ; src/apparence.ts la met à jour ici.
try {
  var a = localStorage.getItem("argos.apparence");
  if (a === "native" || a === "dsfr" || a === "moderne" || a === "croquis") document.documentElement.dataset.theme = a;
} catch (e) {
  /* stockage indisponible : apparence par défaut */
}
