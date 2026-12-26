import { el } from './dom.js';
import { CATEGORIES } from '../data/categories.js';

const LABELS = new Map(CATEGORIES.map((c) => [c.id, c.label]));

/** A "Label: text" line, or null when there is no text. */
function line(cls, label, text) {
  return text ? el('p', { class: cls }, el('strong', { text: `${label}: ` }), text) : null;
}

/**
 * The deeper memory aids: what the name means, an extra fact and why it matters.
 * Folded behind "More about this place" after quiz answers so the answer screen
 * stays short; open in Study (folded on the back of Cards, so the grade buttons stay in view).
 */
function moreAbout(loc, open) {
  const parts = [
    line('origin', 'Name means', loc.nameOrigin),
    line('trivia', 'Did you know', loc.trivia),
    line('why', 'Why it matters', loc.significance),
  ].filter(Boolean);
  if (!parts.length) return null;
  return el('details', { class: 'more-about', open },
    el('summary', { text: 'More about this place' }), ...parts);
}

/**
 * The extra facts about a place, shown in Study mode, on card backs and after
 * every quiz answer so the answer comes with context: category, other names,
 * ICAO code, how to say it, a short fact, a memory tip, and (folded) what the
 * name means, a "did you know" and why it matters.
 * @param {import('../data/Location.js').Location} loc
 * @param {{ icao?: boolean, open?: boolean }} [opts] icao: false when the code is already in
 *   the headline; open: show the folded section expanded
 * @returns {HTMLElement[]}
 */
export function placeDetails(loc, { icao = true, open = false } = {}) {
  return [
    el('p', { class: 'tag', text: LABELS.get(loc.category) ?? loc.category }),
    loc.aliases.length ? el('p', { text: `Also: ${loc.aliases.join(', ')}` }) : null,
    icao && loc.icao ? el('p', { text: `ICAO: ${loc.icao}` }) : null,
    line('say', 'Say it', loc.pronunciation),
    loc.fact ? el('p', { class: 'fact', text: loc.fact }) : null,
    line('tip-line', 'Memory tip', loc.mnemonic),
    moreAbout(loc, open),
  ].filter(Boolean);
}
