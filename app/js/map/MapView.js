import { drawOrder } from '../geo/bounds.js';
import { STATE_STYLES, BASEMAP_STYLE, POINT_RADIUS, LINE_WEIGHT } from './styles.js';

/** Region shown on load: [[south, west], [north, east]]. */
export const REGION_BOUNDS = [[-12, 92], [62, 178]];

/**
 * Wraps Leaflet. Draws the unlabeled basemap and the quiz shapes, reports taps,
 * and recolors shapes by state. No tile servers are used.
 */
export class MapView {
  /**
   * @param {HTMLElement} element
   * @param {object} basemapFc GeoJSON countries
   * @param {typeof import('leaflet')} L Leaflet namespace (injected for testability)
   */
  constructor(element, basemapFc, L) {
    this.L = L;
    this.map = L.map(element, {
      zoomControl: true,
      attributionControl: true,
      minZoom: 2,
      maxZoom: 10,
      zoomSnap: 0.25,
      maxBounds: [[-40, 60], [80, 220]],
      worldCopyJump: false,
    });
    this.map.attributionControl.setPrefix(false).addAttribution('Map data: Natural Earth (public domain)');
    L.geoJSON(basemapFc, { style: BASEMAP_STYLE, interactive: false }).addTo(this.map);
    this.overlay = L.layerGroup().addTo(this.map);
    this.layers = new Map();
    this.locations = new Map();
    this.showRegion();
  }

  showRegion() {
    this.map.fitBounds(REGION_BOUNDS);
  }

  /**
   * Replaces the quiz shapes.
   * @param {import('../data/Location.js').Location[]} locations
   * @param {{onSelect?: (id: string) => void, state?: string}} [opts]
   */
  showLocations(locations, { onSelect, state = 'idle' } = {}) {
    this.overlay.clearLayers();
    this.layers.clear();
    this.locations = new Map(locations.map((l) => [l.id, l]));
    for (const loc of drawOrder(locations)) {
      const layer = this.createLayer(loc, state);
      if (onSelect) layer.on('click', (e) => {
        this.L.DomEvent.stopPropagation(e);
        onSelect(loc.id);
      });
      layer.addTo(this.overlay);
      this.layers.set(loc.id, layer);
    }
  }

  createLayer(loc, state) {
    const style = this.styleFor(loc, state);
    if (loc.isPoint) {
      const [lon, lat] = loc.geometry.coordinates;
      return this.L.circleMarker([lat, lon], { ...style, radius: POINT_RADIUS, bubblingMouseEvents: false });
    }
    return this.L.geoJSON(loc.geometry, { style: () => style, bubblingMouseEvents: false });
  }

  styleFor(loc, state) {
    const style = STATE_STYLES[state];
    return loc?.isLine && state !== 'hidden' ? { ...style, weight: LINE_WEIGHT } : style;
  }

  setState(id, state) {
    const layer = this.layers.get(id);
    if (!layer) return;
    layer.setStyle(this.styleFor(this.locations.get(id), state));
    if (state !== 'idle' && state !== 'hidden') layer.bringToFront?.();
  }

  setAllStates(state) {
    for (const id of this.layers.keys()) this.setState(id, state);
  }

  /** Pans and zooms so the shape is visible with some surrounding context. */
  focus(id, { maxZoom = 6 } = {}) {
    const layer = this.layers.get(id);
    if (!layer) return;
    if (layer.getLatLng) {
      this.map.flyTo(layer.getLatLng(), Math.min(maxZoom, 5), { duration: 0.6 });
    } else {
      this.map.flyToBounds(layer.getBounds().pad(0.6), { maxZoom, duration: 0.6 });
    }
  }

  refreshSize() {
    this.map.invalidateSize();
  }
}
