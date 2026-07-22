import type { Decision, PairwiseComparison, Submission } from '../types/index.js';

/**
 * Bradley–Terry over verified pairwise outcomes.
 * Output is a proposition with a probability + bootstrap 95% CI — not 8.9/10.
 */

export interface BTOutcome {
  pABetter: number;
  ci: [number, number];
  n: number;
  strengthA: number;
  strengthB: number;
}

function winsFor(
  comparisons: PairwiseComparison[],
  submissionIdsA: Set<string>,
  submissionIdsB: Set<string>,
): { winsA: number; winsB: number; ties: number; n: number } {
  let winsA = 0;
  let winsB = 0;
  let ties = 0;
  let n = 0;
  for (const c of comparisons) {
    const aIsA = submissionIdsA.has(c.submissionAId);
    const bIsB = submissionIdsB.has(c.submissionBId);
    const aIsB = submissionIdsA.has(c.submissionBId);
    const bIsA = submissionIdsB.has(c.submissionAId);
    if (!((aIsA && bIsB) || (aIsB && bIsA))) continue;
    n++;
    if (c.winnerLabel === 'tie') {
      ties++;
      continue;
    }
    // winnerLabel is relative to displayed order's A/B which maps to submissionAId/submissionBId
    const winnerSub = c.winnerLabel === 'A' ? c.submissionAId : c.submissionBId;
    if (submissionIdsA.has(winnerSub)) winsA++;
    else if (submissionIdsB.has(winnerSub)) winsB++;
  }
  return { winsA, winsB, ties, n };
}

/** MLE for two-player BT: P(A>B) = sA / (sA + sB); with Laplace smoothing */
export function bradleyTerry2(
  comparisons: PairwiseComparison[],
  idsA: string[],
  idsB: string[],
  bootstrap = 1000,
): BTOutcome {
  const setA = new Set(idsA);
  const setB = new Set(idsB);
  const { winsA, winsB, n } = winsFor(comparisons, setA, setB);
  const sA = winsA + 0.5;
  const sB = winsB + 0.5;
  const pABetter = sA / (sA + sB);

  // Bootstrap CI over comparison rows involving these pairs
  const relevant = comparisons.filter((c) => {
    const aIsA = setA.has(c.submissionAId);
    const bIsB = setB.has(c.submissionBId);
    const aIsB = setA.has(c.submissionBId);
    const bIsA = setB.has(c.submissionAId);
    return (aIsA && bIsB) || (aIsB && bIsA);
  });

  const samples: number[] = [];
  for (let i = 0; i < bootstrap; i++) {
    let wA = 0;
    let wB = 0;
    for (let j = 0; j < relevant.length; j++) {
      const c = relevant[Math.floor(Math.random() * relevant.length)];
      if (c.winnerLabel === 'tie') continue;
      const winnerSub = c.winnerLabel === 'A' ? c.submissionAId : c.submissionBId;
      if (setA.has(winnerSub)) wA++;
      else wB++;
    }
    samples.push((wA + 0.5) / (wA + wB + 1));
  }
  samples.sort((a, b) => a - b);
  const lo = samples[Math.floor(0.025 * samples.length)] ?? pABetter;
  const hi = samples[Math.floor(0.975 * samples.length)] ?? pABetter;

  return {
    pABetter,
    ci: [lo, hi],
    n,
    strengthA: sA,
    strengthB: sB,
  };
}

export function decidePair(
  taskId: string,
  participantAId: string,
  participantBId: string,
  submissions: Submission[],
  comparisons: PairwiseComparison[],
  caveats: string[] = [],
  dodCriterion?: number,
): Decision {
  const idsA = submissions.filter((s) => s.taskId === taskId && s.participantId === participantAId).map((s) => s.id);
  const idsB = submissions.filter((s) => s.taskId === taskId && s.participantId === participantBId).map((s) => s.id);
  const bt = bradleyTerry2(comparisons.filter((c) => c.taskId === taskId), idsA, idsB);

  const shortA = participantAId.split('@')[0];
  const shortB = participantBId.split('@')[0];
  const dod = dodCriterion != null ? `, DoD#${dodCriterion}` : '';

  return {
    id: `dec_${taskId}_${shortA}_vs_${shortB}${dodCriterion ?? ''}`,
    taskId,
    proposition: `P(${shortA} > ${shortB} | ${taskId}${dod})`,
    probability: round4(bt.pABetter),
    ci: [round4(bt.ci[0]), round4(bt.ci[1])],
    n: bt.n,
    caveats,
    dodCriterion,
    participantAId,
    participantBId,
    at: new Date().toISOString(),
  };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/** Within-participant variance note: if A beats B on only 2 of 3 self-samples, comparison is noise */
export function sampleStabilityNote(
  participantAId: string,
  participantBId: string,
  taskId: string,
  submissions: Submission[],
  comparisons: PairwiseComparison[],
): string | null {
  const samplesA = submissions.filter((s) => s.taskId === taskId && s.participantId === participantAId);
  let wins = 0;
  let total = 0;
  for (const a of samplesA) {
    for (const b of submissions.filter((s) => s.taskId === taskId && s.participantId === participantBId)) {
      const pair = comparisons.filter(
        (c) =>
          c.taskId === taskId &&
          ((c.submissionAId === a.id && c.submissionBId === b.id) ||
            (c.submissionAId === b.id && c.submissionBId === a.id)),
      );
      if (pair.length === 0) continue;
      total++;
      const aWins = pair.filter((c) => {
        const winner = c.winnerLabel === 'A' ? c.submissionAId : c.winnerLabel === 'B' ? c.submissionBId : null;
        return winner === a.id;
      }).length;
      if (aWins > pair.length / 2) wins++;
    }
  }
  if (total >= 3 && wins > 0 && wins < total && wins / total <= 2 / 3) {
    return `Within-participant variance: ${participantAId.split('@')[0]} beats ${participantBId.split('@')[0]} on ${wins}/${total} sample-pairs — comparison is noise; report says so.`;
  }
  return null;
}
