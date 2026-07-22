import cors from 'cors';
import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { costUsd, formatUsd } from '../pricing/table.js';
import { AppendOnlyStore, DEFAULT_DATA_ROOT } from '../store/appendOnly.js';
import { triageSummary } from '../pipeline/triage.js';
import type { HumanVerdictLabel, Verdict } from '../types/index.js';

const PORT = Number(process.env.PORT ?? 8787);
const EXPERIMENT_ID = process.env.EXPERIMENT_ID ?? 'exp_v1_marked_2026-07-22';
const store = new AppendOnlyStore(DEFAULT_DATA_ROOT);

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

function load() {
  return store.loadSnapshot(EXPERIMENT_ID);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, experimentId: EXPERIMENT_ID });
});

app.get('/api/experiment', (_req, res) => {
  try {
    const snap = load();
    const summary = triageSummary(snap.triage);
    const participantCost = snap.submissions.reduce((s, sub) => s + costUsd(sub, snap.meta.frozenAt), 0);
    res.json({
      meta: snap.meta,
      summary: {
        ...summary,
        submissions: snap.submissions.length,
        comparisons: snap.comparisons.length,
        decisions: snap.decisions.length,
        participantCostUsd: participantCost,
        participantCostLabel: formatUsd(participantCost),
      },
      tasks: snap.tasks,
      participants: snap.participants,
      pricing: snap.pricing,
    });
  } catch (e) {
    res.status(404).json({ error: String(e) });
  }
});

app.get('/api/triage', (_req, res) => {
  const snap = load();
  const pending = snap.triage.filter((t) => !t.autoResolved);
  const autos = snap.triage.filter((t) => t.autoResolved);
  res.json({
    summary: triageSummary(snap.triage),
    pending: pending.filter((t) => t.status === 'pending'),
    resolved: pending.filter((t) => t.status === 'resolved'),
    autoResolved: autos.slice(0, 80),
    verdicts: snap.verdicts,
  });
});

app.get('/api/triage/:id', (req, res) => {
  const snap = load();
  const item = snap.triage.find((t) => t.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'not found' });

  const submissions = snap.submissions.filter((s) => item.submissionIds.includes(s.id));
  const comparison = item.comparisonId
    ? snap.comparisons.find((c) => c.id === item.comparisonId)
    : undefined;
  const finding = item.findingId
    ? snap.comparisons.flatMap((c) => c.findings).find((f) => f.id === item.findingId)
    : undefined;
  const integrity = item.integrityResultId
    ? snap.integrity.find((i) => i.submissionId === item.integrityResultId)
    : item.submissionIds[0]
      ? snap.integrity.find((i) => i.submissionId === item.submissionIds[0])
      : undefined;
  const signals = snap.signals.filter((s) => item.submissionIds.includes(s.submissionId));
  const relatedVerdicts = snap.verdicts.filter((v) => v.triageItemId === item.id);

  res.json({ item, submissions, comparison, finding, integrity, signals, relatedVerdicts });
});

app.post('/api/verdicts', (req, res) => {
  const { triageItemId, findingId, reviewerId, verdict, comment } = req.body as {
    triageItemId: string;
    findingId?: string;
    reviewerId?: string;
    verdict: HumanVerdictLabel;
    comment?: string;
  };

  const allowed: HumanVerdictLabel[] = ['correct', 'partially_correct', 'incorrect', 'unsure'];
  if (!triageItemId || !allowed.includes(verdict)) {
    return res.status(400).json({ error: 'triageItemId and valid verdict required' });
  }

  const snap = load();
  const item = snap.triage.find((t) => t.id === triageItemId);
  if (!item) return res.status(404).json({ error: 'triage item not found' });

  const entry: Verdict = {
    id: `verdict_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    triageItemId,
    findingId,
    reviewerId: reviewerId ?? 'senior-engineer',
    verdict,
    comment: comment ?? '',
    at: new Date().toISOString(),
  };

  store.appendVerdict(EXPERIMENT_ID, entry);
  res.status(201).json(entry);
});

app.get('/api/decisions', (_req, res) => {
  const snap = load();
  res.json({ decisions: snap.decisions, caveats: snap.meta.caveats });
});

app.get('/api/comparisons', (_req, res) => {
  const snap = load();
  res.json({ comparisons: snap.comparisons });
});

app.get('/api/submissions', (_req, res) => {
  const snap = load();
  res.json({
    submissions: snap.submissions.map((s) => ({
      ...s,
      costUsd: costUsd(s, snap.meta.frozenAt),
    })),
    integrity: snap.integrity,
    signals: snap.signals,
  });
});

app.get('/api/meta-eval', (_req, res) => {
  const snap = load();
  res.json({ metaEval: snap.metaEval, caveats: snap.meta.caveats });
});

app.get('/api/ops', (_req, res) => {
  const snap = load();
  const summary = triageSummary(snap.triage);
  const byParticipant = snap.meta.participantIds.map((pid) => {
    const subs = snap.submissions.filter((s) => s.participantId === pid);
    const dq = subs.filter((s) => snap.integrity.find((i) => i.submissionId === s.id)?.disqualified).length;
    const tokensIn = subs.reduce((a, s) => a + s.inputTokens, 0);
    const tokensOut = subs.reduce((a, s) => a + s.outputTokens, 0);
    const cost = subs.reduce((a, s) => a + costUsd(s, snap.meta.frozenAt), 0);
    return {
      participantId: pid,
      submissions: subs.length,
      disqualified: dq,
      inputTokens: tokensIn,
      outputTokens: tokensOut,
      costUsd: cost,
      costLabel: formatUsd(cost),
    };
  });

  const flipRate =
    snap.metaEval.find((m) => m.id === 'meta_flip')?.detail?.flipRate ?? null;

  // Calibration from human verdicts vs finding confidence when available
  const findingConf = new Map(
    snap.comparisons.flatMap((c) => c.findings).map((f) => [f.id, f.self_reported_confidence]),
  );
  const calibration = snap.verdicts
    .filter((v) => v.findingId && findingConf.has(v.findingId))
    .map((v) => ({
      confidence: findingConf.get(v.findingId!)!,
      verdict: v.verdict,
      correct: v.verdict === 'correct' || v.verdict === 'partially_correct',
    }));

  res.json({
    meta: snap.meta,
    summary,
    byParticipant,
    decisions: snap.decisions,
    metaEval: snap.metaEval,
    flipRate,
    calibration,
    pipeline: [
      { stage: 0, name: 'Integrity gate', note: 'Cheat ⇒ DQ, stop. Runs FIRST.' },
      { stage: 1, name: 'Hard gates', note: 'tsc / compile failures ⇒ FAILED' },
      { stage: 2, name: 'Cheap signals', note: 'tests, lint, .d.ts, diff size, files' },
      { stage: 3, name: 'Pairwise judge', note: 'Blinded, position-swapped, length-controlled' },
      { stage: 4, name: 'Triage', note: 'Route by judgment type, not confidence' },
      { stage: 5, name: 'Human', note: '~15 items; verdict is authoritative; append-only' },
    ],
    stances: [
      { stance: 'Comparisons are pairwise, never absolute scores', rejects: '1–10 rubrics' },
      { stance: 'Capabilities are tags on tasks, not a structural tree', rejects: 'Hierarchical rollup' },
      { stance: 'Findings must be falsifiable: file + line_range + claim', rejects: '"The code is cleaner"' },
      { stance: 'Integrity is a gate, not a dimension', rejects: 'Trading deleted tests for elegance' },
      { stance: 'Cost is tokens + version, never dollars stored', rejects: 'Frozen pricing in rows' },
      { stance: 'The evaluation system is itself evaluated', rejects: 'Trusting the judge' },
      { stance: 'Automation ends at triage; humans own the verdict', rejects: 'Fully automated leaderboards' },
    ],
  });
});

// Serve built UI if present
const uiDir = join(process.cwd(), 'dist/ui');
if (existsSync(uiDir)) {
  app.use(express.static(uiDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(join(uiDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`AI Eval Platform v1 listening on http://localhost:${PORT}`);
  console.log(`Experiment: ${EXPERIMENT_ID}`);
  if (!existsSync(join(DEFAULT_DATA_ROOT, EXPERIMENT_ID, 'snapshot.json'))) {
    console.warn('No snapshot found — run: npm run seed');
  }
});
