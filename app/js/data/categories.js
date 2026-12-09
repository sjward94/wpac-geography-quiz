/**
 * Categories shown in the menu, in order. Bases are split by operator so players can
 * quiz one navy at a time; the source data uses a single "base" category (see baseGroup).
 */
export const CATEGORIES = Object.freeze([
  { id: 'strait', label: 'Straits' },
  { id: 'sea', label: 'Seas' },
  { id: 'island', label: 'Islands' },
  { id: 'island_chain', label: 'Island chains' },
  { id: 'country', label: 'Countries' },
  { id: 'base_us', label: 'US bases', color: '#3d8bfd' },
  { id: 'base_cn', label: 'Chinese bases', color: '#ff4d4d' },
  { id: 'base_ru', label: 'Russian bases', color: '#c77dff' },
  { id: 'base_kp', label: 'North Korean bases', color: '#ffa630' },
  { id: 'base_other', label: 'Allied & other bases', color: '#b0b7c3' },
  { id: 'port', label: 'Ports' },
  { id: 'seabed', label: 'Seabed features', color: '#56b4e9' },
  { id: 'other', label: 'Capitals & other' },
]);

export const BASE_GROUPS = CATEGORIES.filter((c) => c.id.startsWith('base_'));

/** Categories allowed in the source data (question-bank contract). */
export const CATEGORY_IDS = new Set(['strait', 'sea', 'island', 'island_chain', 'country', 'base', 'port', 'seabed', 'other']);
export const REGIONS = new Set(['nwpac', 'wpac']);

const OPERATOR_BY_SUBCATEGORY = { plan_base: 'cn', rfn_base: 'ru', dprk_base: 'kp' };

/**
 * Menu category for a base: an explicit `operator` (us, cn, ru, kp, other) wins; otherwise
 * it is derived from the subcategory (us_* is US, plan_base China, rfn_base Russia, dprk_base North Korea,
 * everything else allied/other).
 */
export function baseGroup({ operator, subcategory }) {
  const op = operator ?? OPERATOR_BY_SUBCATEGORY[subcategory] ?? (subcategory?.startsWith('us_') ? 'us' : 'other');
  return ['us', 'cn', 'ru', 'kp'].includes(op) ? `base_${op}` : 'base_other';
}

/** Category used by the app: bases are split by operator, everything else is unchanged. */
export function quizCategory(props) {
  return props.category === 'base' ? baseGroup(props) : props.category;
}
