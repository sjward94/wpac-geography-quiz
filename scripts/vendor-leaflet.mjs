// Copies Leaflet from node_modules into app/vendor so the site needs no CDN or build step.
import { cpSync, mkdirSync } from 'node:fs';

const src = new URL('../node_modules/leaflet/', import.meta.url);
const dest = new URL('../app/vendor/leaflet/', import.meta.url);
mkdirSync(dest, { recursive: true });
for (const f of ['dist/leaflet-src.esm.js', 'dist/leaflet.css', 'LICENSE']) {
  cpSync(new URL(f, src), new URL(f.split('/').pop(), dest));
}
cpSync(new URL('dist/images/', src), new URL('images/', dest), { recursive: true });
console.log('Leaflet vendored into app/vendor/leaflet');
