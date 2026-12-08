/** Quiz categories, in menu order. `label` is the plural shown to users. */
export const CATEGORIES = Object.freeze([
  { id: 'strait', label: 'Straits' },
  { id: 'sea', label: 'Seas' },
  { id: 'island', label: 'Islands' },
  { id: 'island_chain', label: 'Island chains' },
  { id: 'country', label: 'Countries' },
  { id: 'base', label: 'Naval bases' },
  { id: 'port', label: 'Ports' },
  { id: 'other', label: 'Capitals & other' },
]);

export const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
export const REGIONS = new Set(['nwpac', 'wpac']);
