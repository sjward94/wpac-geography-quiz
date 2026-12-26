import { weakAreas } from './sessionReport.js';

/** Groups this phone has led at least twice, most recent first, so there's something to compare. */
export function groupsToCompare(led) {
  const byKey = new Map();
  for (const { group } of led) {
    if (!group) continue;
    const g = byKey.get(group.toLowerCase()) ?? { name: group, sessions: 0 };
    g.sessions += 1;
    byKey.set(group.toLowerCase(), g);
  }
  return [...byKey.values()].filter((g) => g.sessions > 1).map((g) => g.name);
}

/**
 * How a group's results change from session to session.
 * @param {{title: string, createdAt: string, level: number, mode: string, ids: string[], results: object[]}[]} sessions any order
 * @param {(id: string) => object|undefined} lookup
 * @returns {{sessions: object[], topics: object[]}} `sessions` with results, oldest first, each with
 *   `count`, `avgPct` and `change` (points of % since the one before, null for the first);
 *   `topics` asked in two or more sessions: % right in the first and the latest, weakest now first
 */
export function groupProgress(sessions, lookup) {
  const done = sessions.filter((s) => s.results.length)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((s) => ({ ...s, report: weakAreas(s.ids, s.results, lookup) }));
  const topics = new Map();
  for (const { report } of done) {
    for (const c of report.byCategory) {
      const t = topics.get(c.id) ?? { id: c.id, label: c.label, first: c.pct, times: 0 };
      topics.set(c.id, { ...t, latest: c.pct, times: t.times + 1 });
    }
  }
  return {
    sessions: done.map(({ title, createdAt, level, mode, report }, i) => ({
      title, createdAt, level, mode, count: report.count, avgPct: report.avgPct,
      change: i ? report.avgPct - done[i - 1].report.avgPct : null,
    })),
    topics: [...topics.values()].filter((t) => t.times > 1).sort((a, b) => a.latest - b.latest || a.label.localeCompare(b.label)),
  };
}
