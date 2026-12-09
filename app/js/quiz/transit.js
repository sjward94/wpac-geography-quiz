/**
 * Transit challenge: a route is a list of waters and chokepoints in the order a ship
 * passes them. Each step becomes a map-click question whose prompt doesn't name the
 * answer, with the route so far kept green on the map.
 */

/** @returns {object[]} valid routes only (every id exists in the repo) */
export function loadRoutes(data, repo, onWarning = () => {}) {
  return (data?.routes ?? []).filter((r) => {
    const ids = [r.from, ...r.steps.flatMap((s) => [s.id, ...(s.accept ?? [])])].filter(Boolean);
    const missing = ids.filter((id) => !repo.get(id));
    if (missing.length) onWarning(`Skipped route "${r.id}": unknown ${missing.join(', ')}`);
    return !missing.length && r.steps.length > 0;
  });
}

/** Map-click questions for a route. */
export function transitQuestions(route, repo) {
  const start = route.from ? repo.get(route.from) : null;
  return route.steps.map((step, i) => {
    const marks = {};
    if (start) marks[start.id] = 'selected';
    for (const prev of route.steps.slice(0, i)) marks[prev.id] = 'correct';
    const after = i === 0 ? (start ? `leaving ${start.name}` : 'at the start') : `after ${repo.get(route.steps[i - 1].id).name}`;
    return {
      target: repo.get(step.id),
      accept: step.accept ?? [],
      marks,
      prompt: `${route.name} · step ${i + 1} of ${route.steps.length}: tap the next waters or chokepoint ${after}`,
    };
  });
}

/** Everything a route needs on the map: its start, its steps and accepted stand-ins. */
export function routePlaceIds(route) {
  return [route.from, ...route.steps.flatMap((s) => [s.id, ...(s.accept ?? [])])].filter(Boolean);
}
