import { drawOrder } from '../geo/bounds.js';
import { measureHits } from '../geo/hitTest.js';
import { LongPress } from './LongPress.js';
import { Magnifier } from './Magnifier.js';

/** How far (px) from a shape a tap may land and still pick it. Generous for fingers. */
const TAP_TOLERANCE = 28;
/** ...but never more than this far on the ground, so zooming out doesn't widen the finger (see docs/scoring.md). */
export const MAX_MISS_KM = 40;
/** Smallest reach in pixels, so a line or shape edge can still be hit at all when zoomed out. */
const MIN_REACH_PX = 6;

/** Tap reach in pixels at this scale: the finger allowance, capped at MAX_MISS_KM on the ground. */
export function tapReachPx(kmPerPx) {
  if (!(kmPerPx > 0)) return TAP_TOLERANCE;
  return Math.max(MIN_REACH_PX, Math.min(TAP_TOLERANCE, MAX_MISS_KM / kmPerPx));
}
import { BASE_GROUPS } from '../data/categories.js';
import { STATE_STYLES, SEABED_IDLE, BASEMAP_STYLE, POINT_RADIUS, LINE_WEIGHT, depthColor, DEPTH_BANDS, SHELF_COLOR } from './styles.js';

/**
 * Marker kind for points drawn as icons rather than plain circles: bases (shape per operator),
 * capitals (star) and ports (dark dot), so the three read differently at a glance.
 */
export function markerKind(loc) {
  if (loc.category.startsWith('base_')) return `base-marker op-${loc.category.slice('base_'.length)}`;
  if (loc.subcategory === 'capital') return 'place-marker capital';
  if (loc.category === 'port') return 'place-marker port';
  return null;
}

/** CSS classes for an icon marker: its kind plus display state. */
export function markerClass(loc, state) {
  return `${markerKind(loc)} state-${state}`;
}

/** Region shown on load: [[south, west], [north, east]]. */
export const REGION_BOUNDS = [[-12, 92], [62, 178]];

/** Extent of the bundled basemap and bathymetry (see scripts/build-basemap.mjs REGION_BBOX). */
export const DATA_BOUNDS = [[-45, 60], [75, 240]];

/** Zoom levels added when a tap is too crowded to judge (each level doubles the scale). */
const ZOOM_STEP_CROWDED = 2;
/** About half the width of a long place label, in px: fitAll keeps this much room at each side. */
const LABEL_HALF_WIDTH = 110;

/**
 * Wraps Leaflet. Draws the unlabeled basemap and the quiz shapes, reports taps,
 * and recolors shapes by state. No tile servers are used.
 */
export class MapView {
  /**
   * @param {HTMLElement} element
   * @param {object} basemapFc GeoJSON countries
   * @param {typeof import('leaflet')} L Leaflet namespace (injected for testability)
   * @param {object|null} [bathymetryFc] GeoJSON depth bands with `properties.depth`
   */
  constructor(element, basemapFc, L, bathymetryFc = null) {
    this.L = L;
    this.map = L.map(element, {
      zoomControl: true,
      attributionControl: true,
      minZoom: 2,
      maxZoom: 10,
      zoomSnap: 0.25,
      maxBounds: [[-55, 45], [82, 255]],
      worldCopyJump: false,
    });
    this.map.attributionControl.setPrefix(false).addAttribution('Map data: Natural Earth (public domain)');
    if (bathymetryFc) this.addBathymetry(bathymetryFc);
    L.geoJSON(basemapFc, { style: BASEMAP_STYLE, interactive: false }).addTo(this.map);
    this.overlay = L.layerGroup().addTo(this.map);
    this.layers = new Map();
    this.locations = new Map();
    this.onSelect = null;
    // Shapes are not clickable themselves; a map tap is snapped to the nearest shape instead.
    this.map.on('click', (e) => { if (Date.now() >= this.suppressClickUntil) this.handleTap(e.containerPoint); });
    this.states = new Map();
    this.suppressClickUntil = 0;
    this.setupMagnifier(element, basemapFc, bathymetryFc);
    this.showRegion();
  }

  /** Touch and hold the map to get a zoomed loupe; lift the finger to pick what's under the cross. */
  setupMagnifier(element, basemapFc, bathymetryFc) {
    this.magnifier = new Magnifier({ container: element, L: this.L, mainMap: this.map, basemapFc, bathymetryFc });
    this.magnifying = false;
    const stop = () => {
      this.magnifying = false;
      this.magnifier.hide();
      this.map.dragging.enable();
    };
    this.longPress = new LongPress(element, {
      onStart: (p) => {
        if (!this.onSelect) return;
        this.magnifying = true;
        this.map.dragging.disable();
        this.magnifier.show(p, () => this.loupeLayers());
      },
      onMove: (p) => { if (this.magnifying) this.magnifier.move(p); },
      onEnd: (p) => {
        if (!this.magnifying) return;
        stop();
        this.suppressClickUntil = Date.now() + 600; // the browser may still send a click for this touch
        this.handleTap(p, this.magnifier.scale());
      },
      onCancel: () => { if (this.magnifying) stop(); },
    });
  }

  /** Copies of the quiz shapes, in their current colours, for the loupe. */
  loupeLayers() {
    return drawOrder([...this.locations.values()]).map((loc) => this.createLayer(loc, this.states.get(loc.id) ?? 'idle'));
  }

  /** Unlabeled depth shading on a canvas (fast with many polygons), plus a legend. */
  addBathymetry(fc) {
    const renderer = this.L.canvas({ padding: 0.2 });
    // Water shallower than 200 m has no polygon in the source data, so paint the data's extent as shelf first.
    this.L.rectangle(DATA_BOUNDS, { stroke: false, fillColor: SHELF_COLOR, fillOpacity: 1, interactive: false, renderer }).addTo(this.map);
    this.L.geoJSON(fc, {
      interactive: false,
      renderer,
      style: (f) => ({ stroke: false, fillColor: depthColor(f.properties.depth), fillOpacity: 1 }),
    }).addTo(this.map);
    this.addDepthLegend();
  }

  addDepthLegend() {
    const legend = this.L.control({ position: 'bottomleft' });
    legend.onAdd = () => {
      const div = this.L.DomUtil.create('div', 'depth-legend');
      // Starts collapsed on small screens; tap to open or close.
      if (window.matchMedia?.('(max-width: 600px), (max-height: 500px)').matches) div.classList.add('collapsed');
      this.L.DomEvent.disableClickPropagation(div);
      div.addEventListener('click', () => div.classList.toggle('collapsed'));
      const rows = [['0', SHELF_COLOR], ...DEPTH_BANDS.filter(([d]) => d % 2000 === 0 || d === 200).map(([d, c]) => [d.toLocaleString('en-US'), c])];
      div.title = 'Sea-floor depth in metres';
      div.append(Object.assign(document.createElement('strong'), { textContent: 'Legend' }));
      div.append(Object.assign(document.createElement('strong'), { textContent: 'Depth (m)', className: 'sub' }));
      const addRow = (label, color, round = false) => {
        const row = document.createElement('span');
        const swatch = document.createElement('i');
        swatch.style.background = color;
        if (round) swatch.className = ['capital', 'port'].includes(round) ? `dot ${round}` : `dot op-${round}`;
        row.append(swatch, document.createTextNode(label));
        div.append(row);
      };
      rows.forEach(([label, color]) => addRow(label, color));
      const seabed = document.createElement('span');
      const edge = Object.assign(document.createElement('i'), { className: 'seabed-swatch' });
      seabed.append(edge, document.createTextNode('Seabed'));
      div.append(seabed);
      div.append(Object.assign(document.createElement('strong'), { textContent: 'Places' }));
      addRow('Capital', '', 'capital');
      addRow('Port city', '', 'port');
      div.append(Object.assign(document.createElement('strong'), { textContent: 'Bases' }));
      BASE_GROUPS.forEach((g) => addRow(g.label.replace(' bases', ''), g.color, g.id.slice('base_'.length)));
      return div;
    };
    legend.addTo(this.map);
  }

  /** Fits the whole quiz area, or the given [[south, west], [north, east]] bounds. */
  showRegion(bounds = REGION_BOUNDS) {
    this.map.fitBounds(bounds);
  }

  /**
   * Replaces the quiz shapes.
   * @param {import('../data/Location.js').Location[]} locations
   * @param {{onSelect?: (bestId: string, allHitIds: string[]) => void, state?: string}} [opts]
   */
  showLocations(locations, { onSelect, state = 'idle' } = {}) {
    this.overlay.clearLayers();
    this.layers.clear();
    this.clearLabel();
    this.locations = new Map(locations.map((l) => [l.id, l]));
    this.states = new Map(locations.map((l) => [l.id, state]));
    this.onSelect = onSelect ?? null;
    for (const loc of drawOrder(locations)) {
      const layer = this.createLayer(loc, state);
      layer.addTo(this.overlay);
      this.layers.set(loc.id, layer);
    }
  }

  createLayer(loc, state) {
    const style = this.styleFor(loc, state);
    if (loc.isPoint) {
      const [lon, lat] = loc.geometry.coordinates;
      if (markerKind(loc)) {
        // Bases, capitals and ports get a shape as well as a colour, so they're distinguishable without colour vision.
        const icon = this.L.divIcon({ className: markerClass(loc, state), iconSize: [22, 22], html: '<span></span>' });
        const marker = this.L.marker([lat, lon], { icon, interactive: false, keyboard: false });
        marker.isIconMarker = true;
        return marker;
      }
      return this.L.circleMarker([lat, lon], { ...style, radius: POINT_RADIUS, interactive: false });
    }
    return this.L.geoJSON(loc.geometry, { style: () => style, interactive: false });
  }

  /**
   * Reports a tap as (bestId, allIds, {hits, at: [lon, lat], canZoomIn}). `at` measures how close a wrong tap was. `hits` carry how each shape was hit,
   * for RoundController/tapJudge; the reach shrinks as the map zooms out. `scale` > 1 judges the
   * tap as seen in the magnifier, which shows the map that many times larger.
   */
  handleTap(point, scale = 1) {
    if (!this.onSelect) return;
    const tap = [point.x * scale, point.y * scale];
    const candidates = [...this.locations.values()].map((loc) => this.project(loc, scale));
    const hits = measureHits(tap, candidates, { tolerance: tapReachPx(this.kmPerPixel(point) / scale), pointRadius: POINT_RADIUS });
    if (!hits.length) return;
    const ll = this.map.containerPointToLatLng([point.x, point.y]);
    this.onSelect(hits[0].id, hits.map((h) => h.id), { hits, at: [ll.lng, ll.lat], canZoomIn: this.map.getZoom() + Math.log2(scale) < this.map.getMaxZoom() });
  }

  /** Ground distance of one screen pixel at this point, in km. */
  kmPerPixel(point) {
    const a = this.map.containerPointToLatLng([point.x, point.y]);
    const b = this.map.containerPointToLatLng([point.x + 100, point.y]);
    return this.map.distance(a, b) / 100 / 1000;
  }

  /** Converts a location to container pixels (times `scale`) for hit testing. */
  project(loc, scale = 1) {
    const px = ([lon, lat]) => {
      const p = this.map.latLngToContainerPoint([lat, lon]);
      return [p.x * scale, p.y * scale];
    };
    const g = loc.geometry;
    switch (g.type) {
      case 'Point': return { id: loc.id, kind: 'point', at: px(g.coordinates) };
      case 'LineString': return { id: loc.id, kind: 'line', paths: [g.coordinates.map(px)] };
      case 'MultiLineString': return { id: loc.id, kind: 'line', paths: g.coordinates.map((l) => l.map(px)) };
      case 'Polygon': return { id: loc.id, kind: 'area', polygons: [g.coordinates.map((r) => r.map(px))] };
      default: return { id: loc.id, kind: 'area', polygons: g.coordinates.map((poly) => poly.map((r) => r.map(px))) };
    }
  }

  styleFor(loc, state) {
    const group = state === 'idle' && BASE_GROUPS.find((g) => g.id === loc?.category);
    const seabed = state === 'idle' && loc?.category === 'seabed';
    const style = group ? { ...STATE_STYLES.idle, color: group.color, fillColor: group.color, fillOpacity: 0.35 }
      : seabed ? SEABED_IDLE : STATE_STYLES[state];
    return loc?.isLine && state !== 'hidden' ? { ...style, weight: LINE_WEIGHT } : style;
  }

  setState(id, state) {
    const layer = this.layers.get(id);
    if (!layer) return;
    this.states.set(id, state);
    const loc = this.locations.get(id);
    if (layer.isIconMarker) {
      const el = layer.getElement?.();
      if (el) el.className = `${markerClass(loc, state)} leaflet-marker-icon`;
      layer.setZIndexOffset(state === 'idle' ? 0 : 1000);
      return;
    }
    layer.setStyle(this.styleFor(loc, state));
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

  /**
   * A tap too crowded to judge: zoom in around the finger, so the user only has to tap again.
   * Centred on the tap, not the target, so it gives nothing away.
   * @param {[number, number]} at [lon, lat] in the map's longitudes, as handleTap reports it
   */
  zoomAt([lon, lat], { by = ZOOM_STEP_CROWDED } = {}) {
    const zoom = Math.min(this.map.getZoom() + by, this.map.getMaxZoom());
    this.map.setZoomAround(this.L.latLng(lat, lon), zoom);
  }

  /** Hint: zooms toward the shape with lots of surrounding context, so it narrows the search without giving it away. */
  focusArea(id) {
    const layer = this.layers.get(id);
    if (!layer) return;
    const center = layer.getLatLng ? layer.getLatLng() : layer.getBounds().getCenter();
    // Offset the view a little so the target is not dead centre.
    const span = 6;
    const lat = center.lat + (Math.random() - 0.5) * span * 0.6;
    const lng = center.lng + (Math.random() - 0.5) * span * 0.6;
    const bounds = this.L.latLngBounds([lat - span, lng - span], [lat + span, lng + span]);
    if (!layer.getLatLng) bounds.extend(layer.getBounds());
    this.map.flyToBounds(bounds, { maxZoom: 6, duration: 0.6 });
  }

  /** Shows the place's name on the map, e.g. after an answer. Replaces any labels shown. */
  showLabel(id) {
    this.clearLabel();
    this.addLabel(id);
  }

  /**
   * Adds a label without removing others. `variant: 'pick'` is the wrong pick's label: pink dotted
   * border, below the place so it rarely covers the answer's label (see docs/accessibility.md).
   */
  addLabel(id, { text, variant = null } = {}) {
    const loc = this.locations.get(id);
    const layer = this.layers.get(id);
    if (!loc || !layer) return;
    const at = loc.labelAt
      ? this.L.latLng(loc.labelAt[1], loc.labelAt[0])
      : (layer.getLatLng?.() ?? layer.getBounds().getCenter());
    const below = variant === 'pick';
    const label = this.L.tooltip({
      permanent: true,
      direction: below ? 'bottom' : 'top',
      offset: [0, below ? 10 : -10],
      className: variant ? `place-label ${variant}` : 'place-label',
    }).setLatLng(at).setContent(text ?? loc.name);
    label.addTo(this.map);
    this.labels.push(label);
  }

  clearLabel() {
    for (const label of this.labels ?? []) label.remove();
    this.labels = [];
  }

  /**
   * Pans and zooms so all the given shapes are in view together. The margin is in screen pixels,
   * wide enough for a centred name label (up to ~LABEL_HALF_WIDTH px each side), so labels such as
   * "Your pick: ..." aren't cut off at the map's edge on a narrow phone.
   */
  fitAll(ids, { maxZoom = 6 } = {}) {
    let bounds = null;
    for (const id of ids) {
      const layer = this.layers.get(id);
      if (!layer) continue;
      const b = layer.getLatLng ? this.L.latLngBounds(layer.getLatLng(), layer.getLatLng()) : layer.getBounds();
      bounds = bounds ? bounds.extend(b) : this.L.latLngBounds(b.getSouthWest(), b.getNorthEast());
    }
    if (!bounds) return;
    const { x: width } = this.map.getSize();
    const side = Math.min(LABEL_HALF_WIDTH, Math.round(width * 0.3));
    this.map.flyToBounds(bounds.pad(0.1), { maxZoom, duration: 0.6, paddingTopLeft: [side, 40], paddingBottomRight: [side, 40] });
  }

  /** What's on screen now: [west, south, east, north] in the map's longitudes. */
  viewBounds() {
    const b = this.map.getBounds();
    return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  }

  refreshSize() {
    this.map.invalidateSize();
  }
}
