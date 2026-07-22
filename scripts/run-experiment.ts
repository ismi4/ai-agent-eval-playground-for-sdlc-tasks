/**
 * Optional live experiment runner.
 * Default: seed fixtures + heuristic judge (hermetic).
 * Set LIVE_JUDGE=1 and OPENAI_API_KEY to call the real judge model.
 */
import { join } from 'node:path';
import { AppendOnlyStore } from '../src/store/appendOnly.js';

async function main() {
  if (!process.env.LIVE_JUDGE) {
    console.log('LIVE_JUDGE not set — running hermetic seed instead.');
    console.log('For live judge calls: LIVE_JUDGE=1 OPENAI_API_KEY=… npm run run:experiment');
    await import('./seed-demo.js');
    return;
  }

  // Reuse seed pipeline but with live judge by temporarily patching env for pairwise
  process.env.USE_LIVE_JUDGE = '1';
  console.log('Live judge mode: seeding with LIVE pairwise calls where configured…');
  // For v1 budget safety, still seed fixtures for submissions; only pairwise can be live.
  const { runPairwise } = await import('../src/judge/pairwise.js');
  const store = new AppendOnlyStore(join(process.cwd(), 'data'));
  await import('./seed-demo.js');
  const snap = store.loadSnapshot('exp_v1_marked_2026-07-22');
  console.log(`Snapshot loaded with ${snap.comparisons.length} comparisons.`);
  console.log('To fully regenerate with live judge, extend this runner to re-pair all alive submissions.');
  console.log('runPairwise available:', typeof runPairwise);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
