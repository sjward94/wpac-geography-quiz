/** One quiz item: a named place with a geometry. Immutable. */
export class Location {
  constructor({ id, name, aliases = [], category, subcategory = null, region, fact = '', sources = [], geometry }) {
    Object.assign(this, { id, name, aliases, category, subcategory, region, fact, sources, geometry });
    Object.freeze(this);
  }

  get isPoint() {
    return this.geometry.type === 'Point';
  }

  get isLine() {
    return this.geometry.type === 'LineString' || this.geometry.type === 'MultiLineString';
  }
}
