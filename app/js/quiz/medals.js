import { formatPoints } from './lifetimePoints.js';

/**
 * Medals: families of three tiers (bronze, silver, gold). Pure rules over the stats
 * snapshot from achievements.buildStats, so counts follow the current question bank.
 *
 * A medal id is `${family}:${tier}`, e.g. "strait:gold". Medals are kept once earned
 * (BadgeStore), so a broken streak or a missed place never takes one away.
 */

export const TIERS = Object.freeze([
  { id: 'bronze', label: 'Bronze' }, { id: 'silver', label: 'Silver' }, { id: 'gold', label: 'Gold' },
]);

export const GROUPS = Object.freeze([
  { id: 'mastery', label: 'Know the area' }, { id: 'milestones', label: 'Milestones' },
  { id: 'habits', label: 'Keep at it' }, { id: 'challenges', label: 'Challenges' },
  { id: 'points', label: 'Lifetime points' },
]);

/**
 * Most medals of one tier the rank & medal standings accept (supabase/standings_medal_cap.sql).
 * Leaves room for new families without another database change; a test keeps MEDALS under it.
 */
export const MEDAL_TIER_MAX = 60;

/**
 * Lifetime points ladder: nine milestones over three families, from a few rounds
 * (1,000) to years of play (1,000,000). A 10-question round earns about 100 to 1,000.
 */
export const POINTS_LADDER = Object.freeze([1_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000]);
const ladder = (i) => POINTS_LADDER.slice(i * 3, i * 3 + 3);

const quarter = (n) => [Math.ceil(n / 4), Math.ceil(n / 2), n];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One family per quiz category: master a quarter, half, then all of it. */
const CATEGORY_MEDALS = [
  ['strait', 'Strait master', 'SM', 'strait', ['#1f4e8c', '#e0b23a']],
  ['sea', 'Blue water', 'BW', 'sea', ['#1d6fa5', '#ffffff']],
  ['island', 'Landfall', 'LF', 'island', ['#2e7d4f', '#f2d16b']],
  ['island_chain', 'Island hopper', 'IH', 'island chain', ['#3d6e5a', '#9fd3c7']],
  ['country', 'Diplomat', 'DI', 'country', ['#5b3f8c', '#ffffff'], 'countries'],
  ['base_us', 'Home ports', 'HP', 'US base', ['#1f3c88', '#c8102e']],
  ['base_cn', 'PLAN watcher', 'PW', 'Chinese base', ['#a31621', '#f2c14e']],
  ['base_ru', 'Pacific Fleet watcher', 'PF', 'Russian base', ['#6a2c91', '#ffffff']],
  ['base_kp', 'KPN watcher', 'KW', 'North Korean base', ['#c1521f', '#1f2a44']],
  ['base_other', 'Allied liaison', 'AL', 'allied or other base', ['#5f6b7a', '#e0b23a']],
  ['port', 'Port call', 'PC', 'port', ['#22577a', '#57cc99']],
  ['seabed', 'Deep sounding', 'DS', 'seabed feature', ['#0b3954', '#56b4e9']],
  ['other', 'Capital ideas', 'CI', 'capital or other place', ['#7a5c00', '#ffffff']],
].map(([cat, name, mark, noun, colors, nouns]) => ({
  id: cat, group: 'mastery', name, mark, colors,
  value: (s) => s.byCategory[cat]?.mastered ?? 0,
  targets: (s) => quarter(s.byCategory[cat]?.total ?? 0),
  how: (n, s) => {
    const total = s.byCategory[cat]?.total ?? 0;
    return `Master ${n} of ${total} ${total === 1 ? noun : (nouns ?? `${noun}s`)}`;
  },
}));

const family = (id, group, name, mark, colors, value, targets, how) => ({ id, group, name, mark, colors, value, targets: typeof targets === 'function' ? targets : () => targets, how });

export const MEDALS = Object.freeze([
  ...CATEGORY_MEDALS,
  family('mastered', 'milestones', 'Places mastered', 'PM', ['#14213d', '#e0b23a'], (s) => s.mastered, [25, 100, 250], (n) => `Master ${n} places`),
  family('seen', 'milestones', 'Explorer', 'EX', ['#335c67', '#fff3b0'], (s) => s.seen, (s) => [50, 150, s.total], (n, s) => (n === s.total ? `Answer every place (${n}) at least once` : `Answer ${n} different places`)),
  family('right', 'milestones', 'Sharpshooter', 'SS', ['#9e2a2b', '#ffffff'], (s) => s.right, [100, 500, 2000], (n) => `Get ${n} answers right`),
  family('expert', 'milestones', 'Expert', 'XP', ['#3a0ca3', '#f72585'], (s) => s.expert.mastered, (s) => [Math.min(10, s.expert.total), Math.ceil(s.expert.total / 2), s.expert.total], (n, s) => `Master ${n} of ${s.expert.total} Level 5 (Expert) places`),
  family('comeback', 'milestones', 'Comeback', 'CB', ['#bc4749', '#f2e8cf'], (s) => s.comebacks, [1, 10, 25], (n) => `Master ${plural(n, 'place')} you had missed 3 or more times`),
  family('streak', 'habits', 'Streak', 'ST', ['#d62828', '#f77f00'], (s) => s.streak, [3, 7, 14], (n) => `Practice ${n} days in a row`),
  family('longhaul', 'habits', 'Long haul', 'LH', ['#6a040f', '#ffba08'], (s) => s.streak, [30, 60, 100], (n) => `Practice ${n} days in a row`),
  family('days', 'habits', 'Sea days', 'SD', ['#023e8a', '#90e0ef'], (s) => s.activeDays, [10, 50, 100], (n) => `Practice on ${n} different days`),
  family('daily', 'habits', 'Daily duty', 'DD', ['#2b2d42', '#8d99ae'], (s) => s.dailyPlayed, [5, 20, 50], (n) => `Play ${n} daily challenges`),
  family('perfect', 'habits', 'Perfect daily', 'PD', ['#e0b23a', '#14213d'], (s) => s.dailyPerfect, [1, 5, 15], (n) => `Full points on ${plural(n, 'daily challenge')} (first try, no hints)`),
  family('blitz', 'challenges', 'Lightning', 'LT', ['#ffd60a', '#003566'], (s) => s.blitzBest, [10, 20, 30], (n) => `Get ${n} right in one 60-second blitz`),
  family('routes', 'challenges', 'Navigator', 'NV', ['#005f73', '#e9d8a6'], (s) => s.routesCleared, (s) => [1, Math.ceil(s.routesTotal / 2), s.routesTotal], (n, s) => (n === s.routesTotal ? `Clear all ${n} transit routes with no misses` : `Clear ${plural(n, 'transit route')} with no misses`)),
  family('points', 'points', 'Points on the board', 'PB', ['#7f5539', '#ede0d4'], (s) => s.lifetimePoints ?? 0, ladder(0), (n) => `Earn ${formatPoints(n)} points in all`),
  family('career', 'points', 'Career points', 'CP', ['#1b4332', '#b7e4c7'], (s) => s.lifetimePoints ?? 0, ladder(1), (n) => `Earn ${formatPoints(n)} points in all`),
  family('halloffame', 'points', 'Hall of fame', 'HF', ['#240046', '#e0b23a'], (s) => s.lifetimePoints ?? 0, ladder(2), (n) => `Earn ${formatPoints(n)} points in all`),
]);

export const medalId = (familyId, tierId) => `${familyId}:${tierId}`;

/** Medal ids whose rule is met now. Families with nothing to earn (e.g. an empty category) are skipped. */
export function earnedMedalIds(stats) {
  const ids = [];
  for (const f of MEDALS) {
    const value = f.value(stats);
    f.targets(stats).forEach((target, i) => { if (target > 0 && value >= target) ids.push(medalId(f.id, TIERS[i].id)); });
  }
  return ids;
}

/** Every medal that can be earned with this question bank. */
export function allMedalIds(stats) {
  return MEDALS.flatMap((f) => f.targets(stats).flatMap((t, i) => (t > 0 ? [medalId(f.id, TIERS[i].id)] : [])));
}

/**
 * Display rows: each family with its tiers, current value and the next goal.
 * @param {(id: string) => number|null} earnedAt when a medal was earned, from BadgeStore
 */
export function medalRows(stats, earnedAt) {
  return MEDALS.map((f) => {
    const value = f.value(stats);
    const tiers = f.targets(stats).map((target, i) => ({ ...TIERS[i], target, earnedAt: target > 0 ? earnedAt(medalId(f.id, TIERS[i].id)) : null, how: f.how(target, stats) }))
      .filter((t) => t.target > 0);
    const best = tiers.filter((t) => t.earnedAt).at(-1) ?? null;
    const next = tiers.find((t) => !t.earnedAt) ?? null;
    return { id: f.id, group: f.group, name: f.name, mark: f.mark, colors: f.colors, value, tiers, best, next };
  }).filter((r) => r.tiers.length);
}

/** The family and tier for a medal id, for announcements. */
export function describeMedal(id) {
  const [fid, tid] = id.split(':');
  const f = MEDALS.find((m) => m.id === fid);
  const tier = TIERS.find((t) => t.id === tid);
  return f && tier ? { id, family: f, tier } : null;
}

/** Badges from before v1.27.0 and the medal (plus lower tiers) each one becomes. */
export const OLD_BADGES = Object.freeze({
  straits: 'strait:gold', seas: 'sea:gold', chains: 'island_chain:gold', base_cn: 'base_cn:gold', base_ru: 'base_ru:gold',
  base_us: 'base_us:gold', century: 'mastered:silver', streak7: 'streak:silver', streak30: 'longhaul:bronze',
  daily10: 'perfect:bronze', blitz20: 'blitz:silver', navigator: 'routes:gold',
});

/** Turns old badge records ({id: time}) into medal records, with every lower tier earned at the same time. */
export function migrateBadges(earned) {
  const out = {};
  for (const [old, at] of Object.entries(earned)) {
    const target = OLD_BADGES[old] ?? (old.includes(':') ? old : null);
    if (!target) continue;
    const [fid, tid] = target.split(':');
    const upTo = TIERS.findIndex((t) => t.id === tid);
    for (const t of TIERS.slice(0, upTo + 1)) out[medalId(fid, t.id)] ??= at;
  }
  return out;
}

/**
 * How many of these medal ids are gold, silver and bronze (unknown ids are ignored),
 * each capped at `max` (the standings refuse more than MEDAL_TIER_MAX of a tier).
 */
export function medalTierCounts(ids, max = Infinity) {
  const counts = { gold: 0, silver: 0, bronze: 0 };
  for (const id of ids) {
    const tier = id.split(':')[1];
    if (tier in counts) counts[tier] += 1;
  }
  for (const t of Object.keys(counts)) counts[t] = Math.min(counts[t], max);
  return counts;
}
