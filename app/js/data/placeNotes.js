/**
 * Memory-aid notes for places, kept apart from the question bank so a bank
 * rebuild never wipes them. File shape (app/data/place-notes.json):
 *   { "notes": { "<location id>": { "say", "origin", "trivia", "why", "tip" } } }
 * say: English respelling, origin: what the name means, trivia: one extra fact,
 * why: why it matters to CTF-74 (fills `significance` where the bank has none),
 * tip: memory tip (fills `mnemonic` where the bank has none).
 */
export const NOTE_FIELDS = Object.freeze(['say', 'origin', 'trivia', 'why', 'tip']);

/** @returns {string[]} problems with one note; empty when valid */
export function validateNote(note) {
  if (note == null || typeof note !== 'object' || Array.isArray(note)) return ['note must be an object'];
  const errors = [];
  for (const [key, value] of Object.entries(note)) {
    if (!NOTE_FIELDS.includes(key)) errors.push(`unknown field "${key}"`);
    else if (typeof value !== 'string' || !value.trim()) errors.push(`${key} must be non-empty text`);
  }
  return errors;
}

/**
 * Reads the notes file into a Map of id -> note. Bad notes are skipped and reported.
 * @param {{notes?: object} | null} file
 * @param {(msg: string) => void} [onWarning]
 * @returns {Map<string, object>}
 */
export function readNotes(file, onWarning = () => {}) {
  const out = new Map();
  for (const [id, note] of Object.entries(file?.notes ?? {})) {
    const errors = validateNote(note);
    if (errors.length) onWarning(`Note "${id}" skipped: ${errors.join(', ')}`);
    else out.set(id, note);
  }
  return out;
}

/**
 * Location fields from a place's bank properties plus its note.
 * The bank's own significance and mnemonic win over the note's.
 */
export function noteFields(props, note) {
  if (!note) return {};
  return {
    pronunciation: note.say ?? '',
    nameOrigin: note.origin ?? '',
    trivia: note.trivia ?? '',
    significance: props.significance || note.why || '',
    mnemonic: props.mnemonic || note.tip || '',
  };
}
