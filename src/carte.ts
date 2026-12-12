// Carte (MapLibre GL JS 5.24.1 + fond OpenFreeMap Positron).
// Chargée à la demande par l'onglet (import dynamique) : la bibliothèque pèse ~800 ko.
//
// Réseau : seuls le style, les tuiles et les polices d'OpenFreeMap sont chargés (données
// © OpenStreetMap) ; exception à « aucun envoi vers un service externe » décidée le 29/11/2026.

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl/dist/maplibre-gl-csp.js";
import urlWorker from "maplibre-gl/dist/maplibre-gl-csp-worker.js?url";

maplibregl.setWorkerUrl(urlWorker);

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const POLICE = ["Noto Sans Regular"];
const BLEU = "#0B5CC2";

export interface PointCarte {
  id: string;
  nom: string;
  /** Deuxième ligne de l'info-bulle (commune, établissement…). */
  detail?: string;
  lat: number;
  lon: number;
  couleur?: string;
}

/** Une ligne (parcours) : suite de positions ; `droit` = segments à vol d'oiseau (pointillés). */
export interface LigneCarte {
  id: string;
  nom: string;
  detail?: string;
  couleur: string;
  coords: [number, number][]; // [lon, lat]
  droit?: boolean;
}

export interface Carte {
  afficher(points: PointCarte[], cadrer?: boolean): void;
  /** Parcours (avec leurs étapes en `points`), cadrés ensemble. */
  tracer(lignes: LigneCarte[], points?: PointCarte[], cadrer?: boolean): void;
  detruire(): void;
}

/** WebGL disponible ? (sinon MapLibre ne peut pas dessiner : accélération graphique coupée). */
export function webglDisponible(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Points de même position (collège et lycée d'une cité scolaire) écartés en cercle, comme labomaths. */
function geojson(points: PointCarte[]) {
  const groupes = new Map<string, PointCarte[]>();
  for (const p of points) {
    const cle = `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), p]);
  }
  const features: GeoJSON.Feature<GeoJSON.Point, { id: string; nom: string; detail: string; couleur: string }>[] = [];
  for (const g of groupes.values()) {
    g.forEach((p, i) => {
      let { lat, lon } = p;
      if (g.length > 1) {
        const angle = (2 * Math.PI * i) / g.length;
        const r = 0.0014;
        lat += r * Math.sin(angle);
        lon += (r * Math.cos(angle)) / Math.cos((p.lat * Math.PI) / 180);
      }
      features.push({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [lon, lat] },
        properties: { id: p.id, nom: p.nom, detail: p.detail ?? "", couleur: p.couleur ?? BLEU },
      });
    });
  }
  return { type: "FeatureCollection" as const, features };
}

/**
 * Crée une carte dans `conteneur`. Avec `regrouper`, les points proches sont réunis en une
 * pastille qui affiche leur nombre, et se séparent quand on zoome.
 * Renvoie null si WebGL n'est pas disponible (l'appelant affiche alors un message).
 */
export function creerCarte(
  conteneur: HTMLElement,
  opts: { regrouper: boolean; surClic?: (id: string) => void; zoomMax?: number },
): Carte | null {
  if (!webglDisponible()) return null;
  const carte = new maplibregl.Map({
    container: conteneur,
    style: STYLE,
    center: [1.7, 47.4], // Centre-Val de Loire
    zoom: 6.6,
    attributionControl: { compact: true },
    cooperativeGestures: false,
  });
  carte.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

  let enAttente: { points: PointCarte[]; cadrer: boolean } | null = null;
  let prete = false;
  const infobulle = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });

  carte.on("load", () => {
    // Noms de lieux en français quand la tuile les connaît.
    for (const couche of carte.getStyle().layers) {
      const champ = (couche as { layout?: Record<string, unknown> }).layout?.["text-field"];
      if (champ && JSON.stringify(champ).includes("name")) {
        carte.setLayoutProperty(couche.id, "text-field", ["coalesce", ["get", "name:fr"], ["get", "name:latin"], ["get", "name"]]);
      }
    }
    carte.addSource("points", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
      cluster: opts.regrouper,
      clusterRadius: 40,
      clusterMaxZoom: 12,
    });
    if (opts.regrouper) {
      carte.addLayer({
        id: "groupes",
        type: "circle",
        source: "points",
        filter: ["has", "point_count"],
        paint: {
          "circle-radius": ["step", ["get", "point_count"], 14, 10, 18, 50, 23],
          "circle-color": BLEU,
          "circle-opacity": 0.85,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#ffffff",
        },
      });
      carte.addLayer({
        id: "groupes-nb",
        type: "symbol",
        source: "points",
        filter: ["has", "point_count"],
        layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": POLICE, "text-size": 12 },
        paint: { "text-color": "#ffffff" },
      });
      // Clic sur une pastille : zoom jusqu'à ce qu'elle se sépare.
      carte.on("click", "groupes", async (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const source = carte.getSource("points") as maplibregl.GeoJSONSource;
        const zoom = await source.getClusterExpansionZoom(f.properties.cluster_id as number);
        carte.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
      });
      carte.on("mouseenter", "groupes", () => (carte.getCanvas().style.cursor = "pointer"));
      carte.on("mouseleave", "groupes", () => (carte.getCanvas().style.cursor = ""));
    }
    carte.addLayer({
      id: "points",
      type: "circle",
      source: "points",
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-radius": 7,
        "circle-color": ["get", "couleur"],
        "circle-stroke-width": 2,
        "circle-stroke-color": "#ffffff",
      },
    });
    carte.on("mouseenter", "points", (e) => {
      const f = e.features?.[0];
      if (!f) return;
      carte.getCanvas().style.cursor = opts.surClic ? "pointer" : "";
      // Texte seulement (setText) : aucun HTML venant des données.
      const p = f.properties as { nom: string; detail: string };
      infobulle
        .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
        .setText(p.detail ? `${p.nom} — ${p.detail}` : p.nom)
        .addTo(carte);
    });
    carte.on("mouseleave", "points", () => {
      carte.getCanvas().style.cursor = "";
      infobulle.remove();
    });
    if (opts.surClic) {
      carte.on("click", "points", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (typeof id === "string") opts.surClic!(id);
      });
    }
    // Parcours (déplacements) : sous les points ; pointillés quand ce sont des segments à vol d'oiseau.
    carte.addSource("lignes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const peinture: maplibregl.LineLayerSpecification["paint"] = { "line-color": ["get", "couleur"], "line-width": 3, "line-opacity": 0.85 };
    carte.addLayer({ id: "lignes", type: "line", source: "lignes", filter: ["!", ["get", "droit"]], layout: { "line-cap": "round", "line-join": "round" }, paint: peinture }, "points");
    carte.addLayer({ id: "lignes-droites", type: "line", source: "lignes", filter: ["get", "droit"], paint: { ...peinture, "line-dasharray": [2, 2] } }, "points");
    for (const couche of ["lignes", "lignes-droites"]) {
      carte.on("mousemove", couche, (e) => {
        const f = e.features?.[0];
        if (!f) return;
        carte.getCanvas().style.cursor = opts.surClic ? "pointer" : "";
        const p = f.properties as { nom: string; detail: string };
        infobulle.setLngLat(e.lngLat).setText(p.detail ? `${p.nom} — ${p.detail}` : p.nom).addTo(carte);
      });
      carte.on("mouseleave", couche, () => {
        carte.getCanvas().style.cursor = "";
        infobulle.remove();
      });
      if (opts.surClic) {
        carte.on("click", couche, (e) => {
          const id = e.features?.[0]?.properties?.id;
          if (typeof id === "string") opts.surClic!(id);
        });
      }
    }
    prete = true;
    if (enAttente) afficher(enAttente.points, enAttente.cadrer);
    if (lignesEnAttente) tracer(...lignesEnAttente);
  });

  let lignesEnAttente: [LigneCarte[], PointCarte[], boolean] | null = null;
  function tracer(lignes: LigneCarte[], points: PointCarte[] = [], cadrer = true): void {
    if (!prete) {
      lignesEnAttente = [lignes, points, cadrer];
      return;
    }
    const valides = lignes.filter((l) => l.coords.length >= 2);
    (carte.getSource("lignes") as maplibregl.GeoJSONSource).setData({
      type: "FeatureCollection",
      features: valides.map((l) => ({
        type: "Feature" as const,
        geometry: { type: "LineString" as const, coordinates: l.coords },
        properties: { id: l.id, nom: l.nom, detail: l.detail ?? "", couleur: l.couleur, droit: !!l.droit },
      })),
    });
    afficher(points, false);
    if (!cadrer) return;
    const b = new maplibregl.LngLatBounds();
    for (const l of valides) for (const c of l.coords) b.extend(c);
    for (const p of points) if (Number.isFinite(p.lat) && Number.isFinite(p.lon)) b.extend([p.lon, p.lat]);
    if (!b.isEmpty()) carte.fitBounds(b, { padding: 40, maxZoom: opts.zoomMax ?? 12, duration: 0 });
  }

  function afficher(points: PointCarte[], cadrer = true): void {
    if (!prete) {
      enAttente = { points, cadrer };
      return;
    }
    const valides = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
    (carte.getSource("points") as maplibregl.GeoJSONSource).setData(geojson(valides));
    if (!cadrer || !valides.length) return;
    if (valides.length === 1) {
      carte.jumpTo({ center: [valides[0].lon, valides[0].lat], zoom: opts.zoomMax ?? 14 });
      return;
    }
    const b = new maplibregl.LngLatBounds();
    for (const p of valides) b.extend([p.lon, p.lat]);
    carte.fitBounds(b, { padding: 40, maxZoom: opts.zoomMax ?? 13, duration: 0 });
  }

  return {
    afficher,
    tracer,
    detruire: () => carte.remove(),
  };
}
