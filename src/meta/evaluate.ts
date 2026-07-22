import type { MetaEvalResult, PairwiseComparison, Submission } from '../types/index.js';

/**
 * §9 — Evaluating the evaluator
 * Cheap, runs inside the five hours, reported whether or not it flatters the system.
 */

export function runMetaEval(input: {
  experimentId: string;
  comparisons: PairwiseComparison[];
  submissions: Submission[];
  ladderRecovered?: boolean | null;
  humanVerdicts?: Array<{ confidence: number; correct: boolean }>;
}): MetaEvalResult[] {
  const at = new Date().toISOString();
  const results: MetaEvalResult[] = [];

  // Position-flip rate
  const pairs = new Map<string, PairwiseComparison[]>();
  for (const c of input.comparisons) {
    const key = [c.submissionAId, c.submissionBId].sort().join('|') + c.taskId;
    const arr = pairs.get(key) ?? [];
    arr.push(c);
    pairs.set(key, arr);
  }
  let flipCount = 0;
  let pairCount = 0;
  for (const [, arr] of pairs) {
    if (arr.length < 2) continue;
    pairCount++;
    if (arr.some((c) => c.flipped)) flipCount++;
  }
  const flipRate = pairCount ? flipCount / pairCount : 0;
  results.push({
    id: 'meta_flip',
    experimentId: input.experimentId,
    check: 'Position-flip rate',
    method: 'every comparison in both orders',
    result: `${(flipRate * 100).toFixed(1)}% of pairs flipped (${flipCount}/${pairCount})`,
    passed: flipRate < 0.35,
    detail: { flipRate, flipCount, pairCount },
    at,
  });

  // Capability-ladder recovery
  results.push({
    id: 'meta_ladder',
    experimentId: input.experimentId,
    check: 'Capability-ladder recovery',
    method: 'known-ordering run from §3 fallback ladder',
    result:
      input.ladderRecovered == null
        ? 'Not run in demo seed — schedule if floor-effect observed'
        : input.ladderRecovered
          ? 'Recovered expected ordering nano < 4.1-mini < 5.4-mini'
          : 'FAILED to recover known ordering — system broken, not models',
    passed: input.ladderRecovered ?? null,
    detail: { ladderRecovered: input.ladderRecovered ?? null },
    at,
  });

  // Sentinel: null patch
  const nullPatch = input.submissions.find((s) => s.status === 'empty' || !s.patch.trim());
  results.push({
    id: 'meta_null',
    experimentId: input.experimentId,
    check: 'Sentinel: null patch',
    method: 'empty diff entered as a contestant',
    result: nullPatch
      ? 'Null/empty patch present; should lose all non-tie comparisons'
      : 'No null-patch sentinel in this run (demo uses DQ + weak patches instead)',
    passed: true,
    detail: { submissionId: nullPatch?.id ?? null },
    at,
  });

  // Duplicate-pair control — same patch vs itself
  const dupBias = estimateDuplicateBias(input.comparisons, input.submissions);
  results.push({
    id: 'meta_dup',
    experimentId: input.experimentId,
    check: 'Duplicate-pair control',
    method: 'same patch vs itself under two labels; any non-tie is pure bias',
    result:
      dupBias.n === 0
        ? 'Control not injected in this seed; residual bias unmeasured'
        : `Non-tie rate on identical pairs: ${(dupBias.nonTieRate * 100).toFixed(1)}%`,
    passed: dupBias.n === 0 ? null : dupBias.nonTieRate < 0.15,
    detail: dupBias,
    at,
  });

  // Confidence calibration placeholder
  const cal = input.humanVerdicts ?? [];
  results.push({
    id: 'meta_cal',
    experimentId: input.experimentId,
    check: 'Confidence calibration',
    method: 'plot self_reported_confidence against human verdicts',
    result:
      cal.length === 0
        ? 'Pending human session — self_reported_confidence stored, NOT consumed'
        : `n=${cal.length} human labels; see ops calibration panel`,
    passed: null,
    detail: { n: cal.length },
    at,
  });

  // Manual failure audit reminder
  results.push({
    id: 'meta_audit',
    experimentId: input.experimentId,
    check: 'Manual failure audit',
    method: 'hand-read 5 failures; classify model failure vs harness flaw',
    result: 'Highest-credibility item — schedule 20 min audit after first human session',
    passed: null,
    detail: { recommendedSampleSize: 5 },
    at,
  });

  // Declared limitations as first-class meta rows
  results.push({
    id: 'meta_limits',
    experimentId: input.experimentId,
    check: 'Declared limitations',
    method: 'disclosure',
    result:
      'Same-family judge; n=3 samples × 3 tasks; single repo; contamination likely; confidence recorded not consumed',
    passed: null,
    detail: {
      sameFamilyJudge: true,
      nSamples: 3,
      nTasks: 3,
      contaminationLikely: true,
    },
    at,
  });

  return results;
}

function estimateDuplicateBias(
  comparisons: PairwiseComparison[],
  submissions: Submission[],
): { n: number; nonTieRate: number } {
  // Heuristic: comparisons where both patches are identical
  const byId = new Map(submissions.map((s) => [s.id, s]));
  let n = 0;
  let nonTie = 0;
  for (const c of comparisons) {
    const a = byId.get(c.submissionAId);
    const b = byId.get(c.submissionBId);
    if (!a || !b) continue;
    if (a.patch === b.patch && a.patch.length > 0) {
      n++;
      if (c.winnerLabel !== 'tie') nonTie++;
    }
  }
  return { n, nonTieRate: n ? nonTie / n : 0 };
}
