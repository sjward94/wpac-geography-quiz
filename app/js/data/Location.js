/** One quiz item: a named place with a geometry. Immutable. */
export class Location {
  constructor({ id, name, aliases = [], category, subcategory = null, region, fact = '', significance = '', mnemonic = '', pronunciation = '', nameOrigin = '', trivia = '', sources = [], icao = null, difficulty = 2, labelAt = null, geometry }) {
    Object.assign(this, { id, name, aliases, category, subcategory, region, fact, significance, mnemonic, pronunciation, nameOrigin, trivia, sources, icao, difficulty, labelAt, geometry });
    Object.freeze(this);
  }

  /** Name plus airfield code when known, e.g. "Yokota Air Base (RJTY)". */
  get displayName() {
    return this.icao ? `${this.name} (${this.icao})` : this.name;
  }

  get isPoint() {
    return this.geometry.type === 'Point';
  }

  get isLine() {
    return this.geometry.type === 'LineString' || this.geometry.type === 'MultiLineString';
  }
}
