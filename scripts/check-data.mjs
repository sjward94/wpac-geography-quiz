// Validates app/data/locations.geojson against the contract and prints a summary.
// Usage: node scripts/check-data.mjs [path]   (exits 1 if any feature is skipped)
import { readFileSync } from 'node:fs';
import { LocationRepository } from '../app/js/data/LocationRepository.js';

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const path = process.argv[2] ?? new URL('../app/data/locations.geojson', import.meta.url);
const warnings = [];
const repo = LocationRepository.fromGeoJSON(read(path), read(new URL('../app/data/basemap.geojson', import.meta.url)), (w) => warnings.push(w));

const counts = {};
for (const l of repo.locations) counts[l.category] = (counts[l.category] ?? 0) + 1;
console.log(`${repo.locations.length} locations loaded`, counts);
warnings.forEach((w) => console.warn(`WARN ${w}`));
process.exitCode = warnings.length ? 1 : 0;
