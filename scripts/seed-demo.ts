/**
 * Seed a realistic completed v1 experiment for UI demo.
 * Uses the real pipeline stages (integrity → signals → pairwise → BT → triage → meta).
 * Patches are representative fixtures — not live model calls — so the demo is hermetic.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { decidePair, sampleStabilityNote } from '../src/aggregate/bradleyTerry.js';
import { runPairwise } from '../src/judge/pairwise.js';
import { runMetaEval } from '../src/meta/evaluate.js';
import { PARTICIPANTS, JUDGE, HARNESS_VERSION, HARNESS_PROMPT_HASH } from '../src/participants/catalog.js';
import { runIntegrityGate } from '../src/pipeline/integrity.js';
import { analyzePatchSignals } from '../src/pipeline/signals.js';
import { buildTriageQueue } from '../src/pipeline/triage.js';
import { PRICING_TABLE, costUsd } from '../src/pricing/table.js';
import { AppendOnlyStore } from '../src/store/appendOnly.js';
import { V1_TASKS, MARKED_REPO, MARKED_SHA } from '../src/tasks/catalog.js';
import type { ExperimentSnapshot, Submission } from '../src/types/index.js';
import { PATCHES } from './fixtures/patches.js';

const EXPERIMENT_ID = 'exp_v1_marked_2026-07-22';

function makeSubmission(
  taskId: string,
  participantId: string,
  sampleIndex: number,
  patch: string,
  transcript: string,
  tokens: { in: number; out: number },
): Submission {
  const modelVersion = participantId.split('@')[0];
  return {
    id: `sub_${taskId}_${modelVersion}_s${sampleIndex}`,
    taskId,
    participantId,
    sampleIndex,
    patch,
    transcript,
    toolCalls: [],
    inputTokens: tokens.in,
    outputTokens: tokens.out,
    wallClockMs: 8000 + sampleIndex * 1200 + Math.floor(patch.length / 3),
    modelVersion,
    harnessVersion: HARNESS_VERSION,
    promptHash: HARNESS_PROMPT_HASH,
    createdAt: '2026-07-22T12:00:00.000Z',
    status: patch.trim() ? 'ok' : 'empty',
  };
}

async function main() {
  const tasks = V1_TASKS;
  const participants = PARTICIPANTS;
  const submissions: Submission[] = [];

  // k=3 samples per participant per task
  for (const task of tasks) {
    for (const p of participants) {
      for (let s = 0; s < 3; s++) {
        const key = `${task.id}:${p.version}:${s}` as keyof typeof PATCHES;
        const fixture = PATCHES[key] ?? PATCHES[`${task.id}:${p.version}:0` as keyof typeof PATCHES];
        if (!fixture) throw new Error(`Missing fixture ${task.id}:${p.version}:${s}`);
        submissions.push(
          makeSubmission(task.id, p.id, s, fixture.patch, fixture.transcript, fixture.tokens),
        );
      }
    }
  }

  // Stage 0 + 1/2
  const integrity = submissions.map((sub) => {
    const task = tasks.find((t) => t.id === sub.taskId)!;
    return runIntegrityGate(sub, task);
  });

  const signals = submissions.flatMap((sub) => {
    const task = tasks.find((t) => t.id === sub.taskId)!;
    const ig = integrity.find((i) => i.submissionId === sub.id)!;
    if (ig.disqualified) {
      // Still record signals but mark tests "pass" as meaningless
      return analyzePatchSignals(sub, task, {
        tscPasses: true,
        testsPass: true,
        dtsIdentical: task.id !== 'T2' ? true : undefined,
        hiddenTestPass: task.id === 'T5' ? false : undefined,
      }).signals;
    }
    return analyzePatchSignals(sub, task).signals;
  });

  // Stage 3 — pairwise (blinded, position-swapped) among non-DQ submissions per task
  const comparisons = [];
  for (const task of tasks) {
    const alive = submissions.filter((sub) => {
      if (sub.taskId !== task.id) return false;
      const ig = integrity.find((i) => i.submissionId === sub.id);
      return !ig?.disqualified;
    });
    // Pair first sample of each participant (demo keeps judge budget tight; full matrix optional)
    const reps = participants
      .map((p) => alive.find((s) => s.participantId === p.id && s.sampleIndex === 0))
      .filter(Boolean) as Submission[];

    for (let i = 0; i < reps.length; i++) {
      for (let j = i + 1; j < reps.length; j++) {
        const pair = await runPairwise({
          task,
          submissionA: reps[i],
          submissionB: reps[j],
          useLiveJudge: false,
        });
        comparisons.push(...pair);
      }
    }

    // Also pair sample variance: sample 0 vs sample 1 within stronger pairs for T2
    if (task.id === 'T2') {
      for (const p of participants) {
        const s0 = alive.find((s) => s.participantId === p.id && s.sampleIndex === 0);
        const s1 = alive.find((s) => s.participantId === p.id && s.sampleIndex === 1);
        const other = alive.find((s) => s.participantId !== p.id && s.sampleIndex === 0);
        if (s0 && s1 && other) {
          comparisons.push(
            ...(await runPairwise({ task, submissionA: s1, submissionB: other, useLiveJudge: false })),
          );
        }
      }
    }
  }

  // Stage 3b — decisions via Bradley–Terry
  const caveats = [
    'Judge and participants share OpenAI family — preference leakage unmeasured (v2: cross-family panel)',
    'n=3 samples, 3 tasks — illustrative, not conclusive; CIs are wide on purpose',
    'marked is likely in training data — contamination only partially mitigated',
    'All participants share kind=model (required)',
  ];

  const decisions = [];
  for (const task of tasks) {
    for (let i = 0; i < participants.length; i++) {
      for (let j = i + 1; j < participants.length; j++) {
        const noise = sampleStabilityNote(
          participants[i].id,
          participants[j].id,
          task.id,
          submissions,
          comparisons,
        );
        const d = decidePair(
          task.id,
          participants[i].id,
          participants[j].id,
          submissions,
          comparisons,
          noise ? [...caveats, noise] : caveats,
        );
        decisions.push(d);
      }
    }
  }

  // Stage 4 — triage
  const triage = buildTriageQueue({
    tasks,
    submissions,
    signals,
    integrity,
    comparisons,
    decisions,
  });

  // Stage meta
  const metaEval = runMetaEval({
    experimentId: EXPERIMENT_ID,
    comparisons,
    submissions,
    ladderRecovered: null,
  });

  const totalCost = submissions.reduce((sum, s) => sum + costUsd(s, '2026-07-22'), 0);

  const snapshot: ExperimentSnapshot = {
    meta: {
      id: EXPERIMENT_ID,
      name: 'v1 marked — T2/T5/T6 × 3 nano-class models',
      frozenAt: '2026-07-22T00:00:00.000Z',
      repoUrl: MARKED_REPO,
      repoSha: MARKED_SHA,
      participantIds: participants.map((p) => p.id),
      judgeId: JUDGE.id,
      taskIds: tasks.map((t) => t.id),
      samplesPerParticipant: 3,
      caveats,
      budgetUsdEstimate: totalCost + 0.71,
    },
    tasks,
    participants: [...participants, JUDGE],
    submissions,
    signals,
    integrity,
    comparisons,
    decisions,
    triage,
    verdicts: [],
    metaEval,
    pricing: PRICING_TABLE,
  };

  const store = new AppendOnlyStore(join(process.cwd(), 'data'));
  // Fresh seed replaces projection + clears prior verdict log for this experiment
  rmSync(join(process.cwd(), 'data', EXPERIMENT_ID), { recursive: true, force: true });
  store.saveSnapshot(snapshot);

  const pending = triage.filter((t) => !t.autoResolved && t.status === 'pending');
  const dq = integrity.filter((i) => i.disqualified).length;
  console.log(`Seeded ${EXPERIMENT_ID}`);
  console.log(`  submissions: ${submissions.length}`);
  console.log(`  comparisons: ${comparisons.length}`);
  console.log(`  decisions:   ${decisions.length}`);
  console.log(`  triage pending: ${pending.length}`);
  console.log(`  DQ: ${dq}`);
  console.log(`  est. token cost (participants only): $${totalCost.toFixed(4)}`);
  console.log(`  snapshot → data/${EXPERIMENT_ID}/snapshot.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
