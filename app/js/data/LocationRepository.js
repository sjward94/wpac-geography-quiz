import { Location } from './Location.js';
import { validateFeature } from './validateFeature.js';
import { quizCategory } from './categories.js';
import { toPacificLongitudes } from '../geo/dateline.js';
import { isLevel } from '../quiz/scoring.js';
import { readNotes, noteFields } from './placeNotes.js';

/** Holds the quiz locations and answers lookups by id and category. */
export class LocationRepository {
  /** @param {Location[]} locations */
  constructor(locations) {
    this.locations = locations;
    this.byId = new Map(locations.map((l) => [l.id, l]));
  }

  /**
   * Builds a repository from the question-bank and basemap GeoJSON.
   * Invalid features are skipped and reported through `onWarning`.
   * `notesFile` (app/data/place-notes.json) adds memory aids; notes for unknown ids are reported.
   */
  static fromGeoJSON(locationsFc, basemapFc, onWarning = () => {}, notesFile = null) {
    const notes = readNotes(notesFile, onWarning);
    const byIso = new Map(basemapFc.features.map((f) => [f.properties.iso_a3, f.geometry]));
    const byId = new Map(basemapFc.features.map((f) => [f.properties.id, f.geometry]));
    const countryShape = (p) => byIso.get(p?.iso_a3) ?? byId.get(p?.id);
    const seen = new Set();
    const locations = [];

    for (const feature of locationsFc.features) {
      const id = feature?.properties?.id;
      const errors = validateFeature(feature);
      if (seen.has(id)) errors.push('duplicate id');
      const geometry = feature?.geometry ?? countryShape(feature?.properties);
      if (!errors.length && !geometry) errors.push('no basemap country with this id');
      if (errors.length) {
        onWarning(`Skipped "${id ?? '?'}": ${errors.join(', ')}`);
        continue;
      }
      seen.add(id);
      const p = feature.properties;
      const labelAt = Number.isFinite(p.lon) && Number.isFinite(p.lat)
        ? toPacificLongitudes({ type: 'Point', coordinates: [p.lon, p.lat] }).coordinates : null;
      locations.push(new Location({
        ...p, ...noteFields(p, notes.get(id)), category: quizCategory(p), difficulty: isLevel(p.difficulty) ? p.difficulty : 2,
        labelAt, geometry: toPacificLongitudes(geometry),
      }));
    }
    for (const id of notes.keys()) if (!seen.has(id)) onWarning(`Note for unknown place "${id}"`);
    return new LocationRepository(locations);
  }

  get(id) {
    return this.byId.get(id);
  }

  /** @param {string[]} categories */
  inCategories(categories) {
    const wanted = new Set(categories);
    return this.locations.filter((l) => wanted.has(l.category));
  }

  /**
   * Narrows locations by difficulty and region.
   * @param {object[]} locations
   * @param {{maxDifficulty?: number, region?: 'both'|'nwpac'|'wpac'}} filters
   */
  static filter(locations, { maxDifficulty = 3, region = 'both' } = {}) {
    return locations.filter((l) => l.difficulty <= maxDifficulty && (region === 'both' || l.region === region));
  }

  /** Category ids that have at least one location. */
  availableCategories() {
    return new Set(this.locations.map((l) => l.category));
  }
}
