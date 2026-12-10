import { BASEMAP_STYLE, SHELF_COLOR, depthColor } from './styles.js';

export const LOUPE_SIZE = 150;
/** Extra zoom levels inside the loupe. */
export const ZOOM_BOOST = 2;
const GAP = 24;

/**
 * Where to draw the loupe for a finger at `p`: above the finger so it isn't hidden,
 * or below it near the top edge, and kept inside the map.
 * @returns {{left: number, top: number}} top-left corner in container pixels
 */
export function loupePosition(p, width, height, size = LOUPE_SIZE) {
  let top = p.y - size - GAP;
  if (top < 4) top = p.y + GAP;
  const left = Math.min(Math.max(4, p.x - size / 2), Math.max(4, width - size - 4));
  return { left, top: Math.min(top, Math.max(4, height - size - 4)) };
}

/**
 * A round, zoomed-in copy of the map that follows the finger during a long press,
 * so small islands and narrow straits are easy to hit. It is a second, non-interactive
 * Leaflet map, built the first time it is needed.
 */
export class Magnifier {
  /**
   * @param {{container: HTMLElement, L: object, mainMap: object, basemapFc: object, bathymetryFc?: object|null}} deps
   */
  constructor({ container, L, mainMap, basemapFc, bathymetryFc = null }) {
    Object.assign(this, { container, L, mainMap, basemapFc, bathymetryFc });
    this.mini = null;
    this.overlay = null;
  }

  build() {
    const L = this.L;
    this.el = Object.assign(document.createElement('div'), { className: 'magnifier', hidden: true });
    this.el.setAttribute('aria-hidden', 'true');
    const mapDiv = Object.assign(document.createElement('div'), { className: 'magnifier-map' });
    const cross = Object.assign(document.createElement('div'), { className: 'magnifier-cross' });
    this.el.append(mapDiv, cross);
    this.container.append(this.el);
    this.mini = L.map(mapDiv, {
      zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false,
      doubleClickZoom: false, boxZoom: false, keyboard: false, zoomAnimation: false, fadeAnimation: false, inertia: false,
      maxZoom: 12,
    });
    const renderer = L.canvas({ padding: 0.1 });
    L.rectangle([[-55, 45], [82, 255]], { stroke: false, fillColor: SHELF_COLOR, fillOpacity: 1, interactive: false, renderer }).addTo(this.mini);
    if (this.bathymetryFc) {
      L.geoJSON(this.bathymetryFc, { interactive: false, renderer,
        style: (f) => ({ stroke: false, fillColor: depthColor(f.properties.depth), fillOpacity: 1 }) }).addTo(this.mini);
    }
    L.geoJSON(this.basemapFc, { style: BASEMAP_STYLE, interactive: false, renderer }).addTo(this.mini);
    this.overlay = L.layerGroup().addTo(this.mini);
  }

  /**
   * @param {{x: number, y: number}} p finger position in map pixels
   * @param {() => object[]} layers fresh Leaflet layers for the quiz shapes, in their current colours
   */
  show(p, layers) {
    if (!this.mini) this.build();
    this.overlay.clearLayers();
    for (const layer of layers()) layer.addTo(this.overlay);
    this.el.hidden = false;
    this.mini.invalidateSize({ pan: false });
    this.move(p);
  }

  zoom() {
    return Math.min(this.mainMap.getZoom() + ZOOM_BOOST, 12);
  }

  /** How many times larger the loupe shows the map than the main view. */
  scale() {
    return 2 ** (this.zoom() - this.mainMap.getZoom());
  }

  move(p) {
    if (!this.mini || this.el.hidden) return;
    const { left, top } = loupePosition(p, this.container.clientWidth, this.container.clientHeight);
    Object.assign(this.el.style, { left: `${left}px`, top: `${top}px` });
    const at = this.mainMap.containerPointToLatLng([p.x, p.y]);
    this.mini.setView(at, this.zoom(), { animate: false });
  }

  hide() {
    if (this.el) this.el.hidden = true;
  }
}
