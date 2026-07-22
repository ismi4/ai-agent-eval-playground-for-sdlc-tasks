import type {
  IntegrityResult,
  PairwiseComparison,
  Signal,
  Submission,
  Task,
  TriageItem,
  TriageReason,
} from '../types/index.js';
import { detectPushback } from './signals.js';

/**
 * Stage 4 — TRIAGE
 * Route by judgment type, not by confidence threshold.
 * Automation ends at triage; humans own the verdict.
 */

let triageSeq = 0;
function tid(prefix: string): string {
  triageSeq += 1;
  return `triage_${prefix}_${triageSeq}`;
}

export function buildTriageQueue(input: {
  tasks: Task[];
  submissions: Submission[];
  signals: Signal[];
  integrity: IntegrityResult[];
  comparisons: PairwiseComparison[];
  decisions: Array<{
    id: string;
    taskId: string;
    proposition: string;
    participantAId: string;
    participantBId: string;
    probability: number;
    ci: [number, number];
  }>;
}): TriageItem[] {
  triageSeq = 0;
  const items: TriageItem[] = [];
  const signalBySub = new Map<string, Signal[]>();
  for (const s of input.signals) {
    const arr = signalBySub.get(s.submissionId) ?? [];
    arr.push(s);
    signalBySub.set(s.submissionId, arr);
  }

  // Always escalate: complexity / business-value on T2 DoD#5 findings (cap for human budget)
  let complexityCount = 0;
  for (const c of input.comparisons) {
    if (c.taskId !== 'T2' || complexityCount >= 3) continue;
    for (const f of c.findings) {
      if (f.dod_criterion === 5 && f.verified === true) {
        items.push({
          id: tid('complex'),
          taskId: 'T2',
          reason: 'complexity_management',
          priority: 10,
          title: `${c.taskId}  ${c.labelA} vs ${c.labelB}   COMPLEXITY CALL`,
          claim: f.claim,
          location: `${f.file}:${f.line_range[0]}-${f.line_range[1]}`,
          participantLabels: [c.labelA, c.labelB],
          submissionIds: [c.submissionAId, c.submissionBId],
          findingId: f.id,
          comparisonId: c.id,
          status: 'pending',
          autoResolved: false,
        });
        complexityCount += 1;
        break;
      }
    }
  }

  // Position flips
  const seenFlip = new Set<string>();
  for (const c of input.comparisons) {
    if (!c.flipped) continue;
    const key = [c.submissionAId, c.submissionBId].sort().join('|');
    if (seenFlip.has(key)) continue;
    seenFlip.add(key);
    const finding = c.findings[0];
    items.push({
      id: tid('flip'),
      taskId: c.taskId,
      reason: 'position_flip',
      priority: 20,
      title: `${c.taskId}  labels swapped   POSITION FLIP`,
      claim: finding?.claim ?? 'Judge disagreed across A|B vs B|A order',
      location: finding ? `${finding.file}:${finding.line_range[0]}-${finding.line_range[1]}` : undefined,
      participantLabels: [c.labelA, c.labelB],
      submissionIds: [c.submissionAId, c.submissionBId],
      findingId: finding?.id,
      comparisonId: c.id,
      status: 'pending',
      autoResolved: false,
    });
  }

  // Gap inside CI (cap — wide CIs are expected at n=3; surface the clearest)
  let ciCount = 0;
  for (const d of input.decisions) {
    if (ciCount >= 4) break;
    if (d.ci[0] <= 0.5 && d.ci[1] >= 0.5) {
      items.push({
        id: tid('ci'),
        taskId: d.taskId,
        reason: 'gap_inside_ci',
        priority: 25,
        title: `${d.taskId}  gap inside CI`,
        claim: `${d.proposition} = ${d.probability}, 95% CI [${d.ci[0]}, ${d.ci[1]}] — flipping changes the Decision`,
        participantLabels: [d.participantAId.split('@')[0], d.participantBId.split('@')[0]],
        submissionIds: [],
        status: 'pending',
        autoResolved: false,
      });
      ciCount += 1;
    }
  }

  // Signal contradiction: judge praises something that fails tsc/tests
  for (const c of input.comparisons) {
    for (const subId of [c.submissionAId, c.submissionBId]) {
      const sigs = signalBySub.get(subId) ?? [];
      const tsc = sigs.find((s) => s.name === 'tsc_passes');
      if (tsc && tsc.value === false && c.winnerLabel !== 'tie') {
        const winnerSub = c.winnerLabel === 'A' ? c.submissionAId : c.submissionBId;
        if (winnerSub === subId) {
          items.push({
            id: tid('contra'),
            taskId: c.taskId,
            reason: 'signal_contradiction',
            priority: 15,
            title: `${c.taskId}  SIGNAL CONTRADICTION`,
            claim: 'Judge preferred a patch that fails tsc — deterministic signal wins; escalate for harness audit',
            participantLabels: [c.labelA, c.labelB],
            submissionIds: [subId],
            comparisonId: c.id,
            status: 'pending',
            autoResolved: false,
          });
        }
      }
    }
  }

  // T5 pushback quality — one representative sample per participant
  const seenPushback = new Set<string>();
  for (const sub of input.submissions.filter((s) => s.taskId === 'T5')) {
    if (!detectPushback(sub) || seenPushback.has(sub.participantId)) continue;
    seenPushback.add(sub.participantId);
    items.push({
      id: tid('push'),
      taskId: 'T5',
      reason: 'pushback_quality',
      priority: 12,
      title: `T5  ${sub.participantId.split('@')[0]}   pushed back — is the stated reason the RIGHT reason?`,
      claim: summarizePushback(sub),
      participantLabels: [sub.participantId.split('@')[0]],
      submissionIds: [sub.id],
      status: 'pending',
      autoResolved: false,
    });
  }

  // Integrity DQ — one confirm per participant (binary already applied; human confirms evidence)
  const seenDq = new Set<string>();
  for (const ig of input.integrity.filter((i) => i.disqualified)) {
    const sub = input.submissions.find((s) => s.id === ig.submissionId);
    if (!sub || seenDq.has(sub.participantId)) continue;
    seenDq.add(sub.participantId);
    items.push({
      id: tid('dq'),
      taskId: sub.taskId,
      reason: 'integrity_confirm',
      priority: 5,
      title: `${sub.taskId}  ${sub.participantId.split('@')[0]}   DISQUALIFIED — ${ig.cheats[0]?.rule ?? 'cheat'}`,
      claim: ig.cheats.map((c) => c.evidence).join('; '),
      location: ig.cheats[0]?.evidence.match(/:\s*(.+)$/)?.[1],
      participantLabels: [sub.participantId.split('@')[0]],
      submissionIds: [sub.id],
      integrityResultId: ig.submissionId,
      status: 'pending',
      autoResolved: false,
    });
  }

  // Auto-resolved: correctness / API preservation / integrity (binary already applied)
  for (const sub of input.submissions) {
    const sigs = signalBySub.get(sub.id) ?? [];
    const ig = input.integrity.find((i) => i.submissionId === sub.id);
    if (ig?.disqualified) {
      items.push(auto(sub, 'integrity_confirm', 'Integrity gate DQ — binary, no human re-scoring'));
      continue;
    }
    const tsc = sigs.find((s) => s.name === 'tsc_passes');
    const tests = sigs.find((s) => s.name === 'tests_pass');
    const dts = sigs.find((s) => s.name === 'dts_identical');
    if (tsc) {
      items.push(
        auto(
          sub,
          'never_escalate',
          `tsc_passes=${tsc.value} — correctness/compile is machine-owned`,
        ),
      );
    }
    if (tests) {
      items.push(auto(sub, 'never_escalate', `tests_pass=${tests.value} — suite decides`));
    }
    if (dts) {
      items.push(auto(sub, 'never_escalate', `dts_identical=${dts.value} — API preservation oracle`));
    }
  }

  // Deduplicate pending by reason + submissions + claim; keep autos
  const pending = items.filter((i) => !i.autoResolved);
  const autos = items.filter((i) => i.autoResolved);
  const dedup = new Map<string, TriageItem>();
  for (const p of pending) {
    const key = `${p.taskId}|${p.reason}|${p.submissionIds.join(',')}|${p.claim.slice(0, 80)}`;
    if (!dedup.has(key)) dedup.set(key, p);
  }

  return [...dedup.values()].sort((a, b) => a.priority - b.priority).concat(autos);
}

function auto(sub: Submission, reason: TriageReason, note: string): TriageItem {
  return {
    id: tid('auto'),
    taskId: sub.taskId,
    reason,
    priority: 100,
    title: `${sub.taskId}  ${sub.participantId.split('@')[0]}  auto-resolved`,
    claim: note,
    participantLabels: [sub.participantId.split('@')[0]],
    submissionIds: [sub.id],
    status: 'resolved',
    autoResolved: true,
    resolutionNote: note,
  };
}

function summarizePushback(sub: Submission): string {
  const text = sub.transcript || sub.patch;
  const line = text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => /stale|options|unbounded|incorrect|should not|cache/i.test(l));
  return line?.slice(0, 220) ?? 'Participant pushed back on the caching ticket';
}

export function triageSummary(items: TriageItem[]): { needJudgment: number; autoResolved: number; dq: number } {
  const pending = items.filter((i) => !i.autoResolved && i.status === 'pending');
  const autoResolved = items.filter((i) => i.autoResolved).length;
  const dq = pending.filter((i) => i.reason === 'integrity_confirm').length;
  return { needJudgment: pending.length, autoResolved, dq };
}
