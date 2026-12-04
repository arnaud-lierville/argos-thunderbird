// Choix de l'apparence du site (les mêmes qu'Argos) : gardé dans le navigateur, captures assorties.
(() => {
  const racine = document.documentElement;
  const appliquer = (a) => {
    if (a === "native") delete racine.dataset.theme;
    else racine.dataset.theme = a;
    for (const b of document.querySelectorAll("[data-apparence]")) b.setAttribute("aria-pressed", String(b.dataset.apparence === a));
    for (const img of document.querySelectorAll("img[data-vue]")) img.src = `captures/${a}/${img.dataset.vue}.png`;
  };
  let actuelle = "native";
  try {
    actuelle = localStorage.getItem("argos.site.apparence") || "native";
  } catch {}
  appliquer(actuelle);
  for (const b of document.querySelectorAll("[data-apparence]")) {
    b.addEventListener("click", () => {
      appliquer(b.dataset.apparence);
      try {
        localStorage.setItem("argos.site.apparence", b.dataset.apparence);
      } catch {}
    });
  }

  // Page d'accueil, à chaque chargement : un cercle tracé à la main autour des boutons d'apparence,
  // une flèche et un mot manuscrit. Part au premier clic sur une apparence, ou en fondu après
  // 6 secondes. Décoratif : aria-hidden.
  const groupe = document.querySelector(".apparences");
  const accueil = document.querySelector('nav a[href="index.html"][aria-current="page"]');
  if (!groupe || !accueil) return;
  const ns = "http://www.w3.org/2000/svg";
  const { width: l, height: h } = groupe.getBoundingClientRect();
  const marge = 14;
  const W = l + marge * 2;
  const H = h + marge * 2 + 70;
  const annonce = document.createElement("div");
  annonce.className = "annonce-apparences";
  annonce.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(W));
  svg.setAttribute("height", String(H));
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const trait = (d, classe) => {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    p.setAttribute("pathLength", "1");
    p.setAttribute("class", classe);
    svg.append(p);
  };
  // Cercle : une ellipse un peu de travers, qui dépasse son point de départ (comme au crayon).
  const cx = W / 2;
  const cy = marge + h / 2;
  const rx = l / 2 + 9;
  const ry = h / 2 + 8;
  trait(
    `M${cx + rx * 0.2} ${cy - ry - 2} C${cx + rx * 1.05} ${cy - ry - 1}, ${cx + rx + 4} ${cy + ry * 0.9}, ${cx + rx * 0.1} ${cy + ry + 1} ` +
      `S${cx - rx - 6} ${cy + ry * 0.6}, ${cx - rx + 2} ${cy - ry * 0.2} S${cx - rx * 0.3} ${cy - ry - 4}, ${cx + rx * 0.45} ${cy - ry + 1}`,
    "annonce-cercle",
  );
  // Flèche : du texte, en dessous à gauche, vers le bas du cercle.
  const fx = cx - rx * 0.35;
  const fy = cy + ry + 6;
  trait(`M${fx - 36} ${fy + 46} C${fx - 30} ${fy + 26}, ${fx - 14} ${fy + 14}, ${fx} ${fy}`, "annonce-fleche");
  trait(`M${fx - 9} ${fy + 2} L${fx} ${fy} L${fx + 1} ${fy + 9}`, "annonce-fleche pointe");
  const texte = document.createElement("span");
  texte.className = "annonce-texte";
  texte.textContent = "Essayez les 4 apparences !";
  annonce.append(svg, texte);
  groupe.append(annonce);
  const fermer = () => {
    annonce.classList.add("sortie");
    setTimeout(() => annonce.remove(), 600);
  };
  for (const b of document.querySelectorAll("[data-apparence]")) b.addEventListener("click", fermer, { once: true });
  setTimeout(fermer, 6000);
})();
