import { el } from './dom.js';
import { CATEGORIES } from '../data/categories.js';

const LABELS = new Map(CATEGORIES.map((c) => [c.id, c.label]));

/**
 * The extra facts about a place, shown in Study mode and after every quiz answer
 * so the answer comes with context: category, other names, ICAO code, a short fact
 * and, for straits and chokepoints, why it matters.
 * @param {import('../data/Location.js').Location} loc
 * @param {{ icao?: boolean }} [opts] icao: false when the code is already in the headline
 * @returns {HTMLElement[]}
 */
export function placeDetails(loc, { icao = true } = {}) {
  return [
    el('p', { class: 'tag', text: LABELS.get(loc.category) ?? loc.category }),
    loc.aliases.length ? el('p', { text: `Also: ${loc.aliases.join(', ')}` }) : null,
    icao && loc.icao ? el('p', { text: `ICAO: ${loc.icao}` }) : null,
    loc.fact ? el('p', { class: 'fact', text: loc.fact }) : null,
    loc.significance ? el('p', { class: 'why' }, el('strong', { text: 'Why it matters: ' }), loc.significance) : null,
    loc.mnemonic ? el('p', { class: 'tip-line' }, el('strong', { text: '💡 Memory tip: ' }), loc.mnemonic) : null,
  ].filter(Boolean);
}
