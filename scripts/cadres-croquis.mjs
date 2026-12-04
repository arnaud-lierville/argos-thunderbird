// Dessine les cadres « à la main » de l'apparence Croquis (src/cadres/*.svg), utilisés en
// border-image par themes.css. À relancer seulement pour changer le trait :
//   node scripts/cadres-croquis.mjs
// Graine fixe : le résultat est toujours le même. Les couleurs reprennent themes.css (Croquis).

import { mkdirSync, writeFileSync } from "node:fs";

const L = 360, H = 120, MARGE = 5, RAYON = 10;
/** Écart maximal du trait par rapport au cadre droit (intensité « moyenne »). */
const ECART = 2.6;
const COULEURS = { trait: "#868B98", carte: "#BFC2C9", accent: "#475A80", danger: "#96494A" };

function hasard(graine) {
  let g = graine;
  return () => ((g = Math.imul(g, 48271) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}

/** Un tour du cadre, légèrement tremblé ; il dépasse un peu son point de départ. */
function tour(r) {
  const x0 = MARGE, y0 = MARGE, x1 = L - MARGE, y1 = H - MARGE, R = RAYON;
  const e = () => r() * ECART;
  const n = (v) => v.toFixed(1);
  // Côté : deux courbes, la jonction et les poignées décalées.
  const cote = (ax, ay, bx, by) => {
    const horiz = Math.abs(bx - ax) > Math.abs(by - ay);
    const p = (t) => [ax + (bx - ax) * t + (horiz ? 0 : e()), ay + (by - ay) * t + (horiz ? e() : 0)];
    const c = [p(0.2), p(0.4), p(0.5), p(0.65), p(0.85)].map((q) => q.map(n).join(" "));
    return `C${c[0]} ${c[1]} ${c[2]}S${c[4]} ${n(bx)} ${n(by)}`;
  };
  const coin = (cx, cy, bx, by) => `Q${n(cx + e() / 2)} ${n(cy + e() / 2)} ${n(bx)} ${n(by)}`;
  const d = [e() / 2, e() / 2, e() / 2, e() / 2];
  return (
    `M${n(x0 + R)} ${n(y0 + d[0])}` + cote(x0 + R, y0 + d[0], x1 - R, y0 + d[1]) + coin(x1, y0, x1 + d[1], y0 + R) +
    cote(x1 + d[1], y0 + R, x1 + d[2], y1 - R) + coin(x1, y1, x1 - R, y1 + d[2]) +
    cote(x1 - R, y1 + d[2], x0 + R, y1 + d[3]) + coin(x0, y1, x0 + d[3], y1 - R) +
    cote(x0 + d[3], y1 - R, x0 + d[0], y0 + R) + coin(x0, y0, x0 + R + 6, y0 + d[0] + 1)
  );
}

mkdirSync("src/cadres", { recursive: true });
for (const [nom, couleur] of Object.entries(COULEURS)) {
  for (const i of [1, 2, 3]) {
    const r = hasard(7919 * i + 13);
    for (let k = 0; k < 5; k++) r();
    // Deux passages, comme un trait repris au crayon.
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}" viewBox="0 0 ${L} ${H}">` +
      `<g fill="none" stroke="${couleur}" stroke-linecap="round" stroke-linejoin="round">` +
      `<path stroke-width="2" d="${tour(r)}"/><path stroke-width="1.2" stroke-opacity=".7" d="${tour(r)}"/></g></svg>\n`;
    writeFileSync(`src/cadres/${nom}-${i}.svg`, svg);
  }
}
