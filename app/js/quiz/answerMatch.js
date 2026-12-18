/**
 * Checks a typed answer against a place's name, other names and ICAO code.
 * Case, accents, punctuation and a leading "the" are ignored, and small typos
 * in names are forgiven. ICAO codes must be exact (RJTY and RJTT are different fields).
 * `similarity` grades the spelling for points (see spellingPoints in scoring.js).
 */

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

/** Names a player may type: the name, its parts in brackets, and the other names. */
export function acceptedNames(loc) {
  const names = [loc.name, ...(loc.aliases ?? [])];
  const out = new Set();
  for (const n of names) {
    out.add(normalize(n));
    const bracket = n.match(/^(.*?)\s*\((.+)\)\s*$/); // "Qingdao (Jianggezhuang)"
    if (bracket) { out.add(normalize(bracket[1])); out.add(normalize(bracket[2])); }
  }
  out.delete('');
  return [...out];
}

/** How alike two normalized names are, 0 to 1: 1 minus edits per letter of the longer one. */
export function similarity(a, b) {
  const longest = Math.max(a.length, b.length);
  return longest ? 1 - editDistance(a, b) / longest : 1;
}

/**
 * @returns {{ correct: boolean, exact: boolean, similarity: number }}
 *   correct: the name, or a small typo in it (counts as right for review and mastery);
 *   exact: false when a typo was forgiven;
 *   similarity: the best match against any accepted name, 0 to 1 (ICAO codes are 1 or 0).
 */
export function matchAnswer(loc, typed) {
  const guess = normalize(typed);
  if (!guess) return { correct: false, exact: false, similarity: 0 };
  if (loc.icao && guess === normalize(loc.icao)) return { correct: true, exact: true, similarity: 1 };
  const names = acceptedNames(loc);
  if (names.includes(guess)) return { correct: true, exact: true, similarity: 1 };
  const correct = names.some((n) => editDistance(guess, n, typoAllowance(n.length)) <= typoAllowance(n.length));
  const best = Math.max(0, ...names.map((n) => similarity(guess, n)));
  // Two decimals, so the phone and the group-session server work from the same number.
  return { correct, exact: false, similarity: Math.floor(best * 100 + 1e-9) / 100 };
}

/** Type-mode hint: 'Starts with "Ma", 17 letters' (spaces not counted). */
export function typingHint(name) {
  const letters = name.replace(/[^\p{L}\p{N}]/gu, '');
  return `Starts with "${name.slice(0, 2)}", ${letters.length} letter${letters.length === 1 ? '' : 's'}`;
}
