// Asks the leaderboard for this week's scores, so the free Supabase project counts as in use and
// isn't paused after a quiet week. Fails when there's no answer, so GitHub emails the owner.
// Run daily by .github/workflows/keep-awake.yml; see docs/leaderboard.md#upkeep.
import { LeaderboardClient } from '../app/js/leaderboard/LeaderboardClient.js';
import { LEADERBOARD } from '../app/js/leaderboard/config.js';

const TRIES = 3;
const WAIT_MS = 20_000;
const client = new LeaderboardClient(LEADERBOARD);

for (let i = 1; i <= TRIES; i += 1) {
  const res = await client.week();
  if (res.ok) {
    console.log(`Leaderboard is up: ${res.rows.length} on this week's board.`);
    process.exit(0);
  }
  console.log(`Try ${i} of ${TRIES} failed: ${res.error}`);
  if (i < TRIES) await new Promise((done) => { setTimeout(done, WAIT_MS); });
}
console.error('The leaderboard did not answer. It may be paused: open the project in the Supabase dashboard and click Restore.');
process.exit(1);
