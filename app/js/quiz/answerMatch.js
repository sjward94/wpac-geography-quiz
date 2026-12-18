/**
 * Checks a typed answer against a place's name, other names and ICAO code.
 * Case, accents, punctuation and a leading "the" are ignored, and small typos
 * in names are forgiven. ICAO codes must be exact (RJTY and RJTT are different fields).
 * `similarity` grades the spelling for points (see spellingPoints in scoring.js).
 *
 * Words weigh differently (Stephen, 12-18): a place's own words ("Kadena") matter most, generic ones
 * ("Air Base", "Strait", "Sea") little. The key words alone count as the full name (KEY_ONLY_SHARE);
 * typed generic words are scored at GENERIC_WEIGHT, so a wrong one ("Kadena Naval Base") costs a little.
 * Typing another place's name, or key words that are another place's name ("Japan" for Sea of Japan),
 * gets no credit.
 */

/** Words that say what kind of place it is, not which one. */
export const GENERIC_WORDS = new Set(`
  strait straits island islands isle isles archipelago atoll lagoon reef reefs shoal bank chain group
  sea gulf bay channel passage sound basin trench trough ridge rise plateau seamount seamounts deep
  base air naval navy joint marine corps station field airfield airport international facility activities
  fleet port harbor harbour shipyard camp site edca naf raaf mcas jmsdf republic people s city
`.trim().split(/\s+/));

/** Small words ignored when weighing words ("Strait of Malacca" = "Malacca Strait"). */
const STOP_WORDS = new Set(['of', 'the', 'and', 'de', 'la']);

/** Share of the points for a place's key words alone, spelled right. */
export const KEY_ONLY_SHARE = 1;

/** Share of the score carried by typed generic words, when there are any. */
export const GENERIC_WEIGHT = 0.1;

/** A normalized name split into its key and generic words. */
export function splitWords(normalized) {
  const words = normalized.split(' ').filter((w) => w && !STOP_WORDS.has(w));
  return {
    key: words.filter((w) => !GENERIC_WORDS.has(w)).join(' '),
    generic: words.filter((w) => GENERIC_WORDS.has(w)).join(' '),
  };
}

/** "Strait of Malacca!" -> "strait of malacca" */
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the /, '');
}

/** Edit distance (insert, delete, substitute), stopping early past `max`. */
export function editDistance(a, b, max = Infinity) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Typos allowed for a name of this length: none for short names, then 1, then 2. */
export function typoAllowance(length) {
  if (length <= 4) return 0;
  return length <= 9 ? 1 : 2;
}

/**
 * Names a player may type: the name, its parts in brackets, and the other names. A bracket part made only
 * of generic words ("Taiwan (island)") is not a name by itself.
 */
export function acceptedNames(loc) {
  const names = [loc.name, ...(loc.aliases ?? [])];
  const out = new Set();
  for (const n of names) {
    out.add(normalize(n));
    const bracket = n.match(/^(.*?)\s*\((.+)\)\s*$/); // "Qingdao (Jianggezhuang)"
    if (bracket) {
      out.add(normalize(bracket[1]));
      const part = normalize(bracket[2]);
      if (splitWords(part).key) out.add(part);
    }
  }
  out.delete('');
  return [...out];
}

/** Each place's own key words: its accepted names minus the generic words. */
function keyNames(loc) {
  return [...new Set(acceptedNames(loc).map((n) => splitWords(n).key).filter(Boolean))];
}

/**
 * Who answers to each name and to each key-word name, so a guess that names another place can be refused.
 * @param {object[]} locations every place in the app
 * @returns {{ full: Map<string, Set<string>>, key: Map<string, Set<string>> }} normalized name -> place ids
 */
export function buildNameIndex(locations) {
  const full = new Map();
  const key = new Map();
  const add = (map, name, id) => { if (!map.has(name)) map.set(name, new Set()); map.get(name).add(id); };
  for (const loc of locations) {
    for (const n of acceptedNames(loc)) add(full, n, loc.id);
    for (const k of keyNames(loc)) add(key, k, loc.id);
  }
  return { full, key };
}

/** True when the map gives `name` to some place other than `id`. */
const others = (map, name, id) => [...(map?.get(name) ?? [])].some((other) => other !== id);

/** How alike two normalized names are, 0 to 1: 1 minus edits per letter of the longer one. */
export function similarity(a, b) {
  const longest = Math.max(a.length, b.length);
  return longest ? 1 - editDistance(a, b) / longest : 1;
}

/** Hundredths, rounded down, so the phone and the group-session server work from the same number. */
const hundredths = (x) => Math.floor(x * 100 + 1e-9) / 100;

/** Within the typo allowance for a name of this length. */
const nearEnough = (guess, name) => editDistance(guess, name, typoAllowance(name.length)) <= typoAllowance(name.length);

/**
 * Score by weighted words: the key words against the place's key words, plus any typed generic words
 * against its generic words at GENERIC_WEIGHT.
 * @returns {{ correct: boolean, similarity: number }}
 */
function keyWordMatch(loc, guess, index) {
  const typed = splitWords(guess);
  if (!typed.key) return { correct: false, similarity: 0 };
  // Key words alone that name another place ("Japan" for Sea of Japan) say nothing about this one.
  // Key words shared with another place ("Japan": the country, Japan Trench, Japan Basin) don't say which one either.
  if (!typed.generic && (others(index?.full, typed.key, loc.id) || others(index?.key, typed.key, loc.id))) {
    return { correct: false, similarity: 0 };
  }
  let best = { correct: false, similarity: 0 };
  for (const name of acceptedNames(loc)) {
    const own = splitWords(name);
    if (!own.key) continue;
    const keySim = similarity(typed.key, own.key);
    const score = typed.generic
      ? (1 - GENERIC_WEIGHT) * keySim + GENERIC_WEIGHT * similarity(typed.generic, own.generic)
      : keySim * KEY_ONLY_SHARE;
    const correct = nearEnough(typed.key, own.key);
    if (score > best.similarity || (correct && !best.correct && score === best.similarity)) best = { correct: correct || best.correct, similarity: score };
    else if (correct) best.correct = true;
  }
  return best;
}

/**
 * @param {object} loc the place asked about
 * @param {string} typed what the player typed
 * @param {{ names?: ReturnType<typeof buildNameIndex> }} [opts] `names` from buildNameIndex (all places), to
 *   refuse a guess that names another place. Without it, that check is skipped.
 * @returns {{ correct: boolean, exact: boolean, similarity: number }}
 *   correct: the name, its key words, or a small typo in either (counts as right for review and mastery);
 *   exact: the typed text is one of the names exactly;
 *   similarity: the best score, 0 to 1 in hundredths (ICAO codes are 1 or 0). 1 = full points.
 */
export function matchAnswer(loc, typed, { names: index = null } = {}) {
  const guess = normalize(typed);
  if (!guess) return { correct: false, exact: false, similarity: 0 };
  if (loc.icao && guess === normalize(loc.icao)) return { correct: true, exact: true, similarity: 1 };
  const names = acceptedNames(loc);
  if (names.includes(guess)) return { correct: true, exact: true, similarity: 1 };
  // Another place's exact name is a wrong answer, however alike the spelling ("South China Sea" for East China Sea).
  if (others(index?.full, guess, loc.id) && !index.full.get(guess).has(loc.id)) return { correct: false, exact: false, similarity: 0 };
  const whole = {
    correct: names.some((n) => nearEnough(guess, n)),
    similarity: Math.max(0, ...names.map((n) => similarity(guess, n))),
  };
  const words = keyWordMatch(loc, guess, index);
  return { correct: whole.correct || words.correct, exact: false, similarity: hundredths(Math.max(whole.similarity, words.similarity)) };
}

/** Type-mode hint: 'Starts with "Ma", 17 letters' (spaces not counted). */
export function typingHint(name) {
  const letters = name.replace(/[^\p{L}\p{N}]/gu, '');
  return `Starts with "${name.slice(0, 2)}", ${letters.length} letter${letters.length === 1 ? '' : 's'}`;
}
