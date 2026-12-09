import { normalize, editDistance, typoAllowance } from './answerMatch.js';

/** How well a query fits one name: lower is better, null = no match. */
function nameScore(query, name) {
  const n = normalize(name);
  if (!n) return null;
  if (n === query) return 0;
  if (n.startsWith(query)) return 1;
  if (n.split(' ').some((w) => w.startsWith(query))) return 2;
  if (query.length >= 3 && n.includes(query)) return 3;
  const allowed = typoAllowance(query.length);
  if (allowed && editDistance(query, n.slice(0, query.length), allowed) <= allowed) return 4;
  if (allowed && n.split(' ').some((w) => editDistance(query, w, allowed) <= allowed)) return 4;
  return null;
}

/**
 * Finds places by name, other name or ICAO code, best matches first.
 * Forgives case, accents, punctuation and small typos, so "malaca" finds Malacca.
 * @param {object[]} locations
 * @param {string} text what the user typed
 * @returns {{loc: object, via: string|null}[]} via = the other name or code that matched, if not the main name
 */
export function searchPlaces(locations, text, limit = 8) {
  const query = normalize(text);
  if (query.length < 2) return [];
  const hits = [];
  for (const loc of locations) {
    let best = null;
    for (const [label, isMain] of [[loc.name, true], ...loc.aliases.map((a) => [a, false]), ...(loc.icao ? [[loc.icao, false]] : [])]) {
      const score = nameScore(query, label);
      if (score != null && (!best || score < best.score)) best = { score, via: isMain ? null : label };
    }
    if (best) hits.push({ loc, ...best });
  }
  hits.sort((a, b) => a.score - b.score || a.loc.name.localeCompare(b.loc.name));
  return hits.slice(0, limit).map(({ loc, via }) => ({ loc, via }));
}
