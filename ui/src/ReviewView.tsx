import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type TriageDetail, type TriageResponse } from './api';

type VerdictLabel = 'correct' | 'partially_correct' | 'incorrect' | 'unsure';

function reasonBadge(reason: string): { text: string; className: string } {
  if (reason === 'integrity_confirm') return { text: 'DQ confirm', className: 'badge dq' };
  if (reason === 'position_flip') return { text: 'position flip', className: 'badge flip' };
  if (reason === 'gap_inside_ci') return { text: 'gap inside CI', className: 'badge flip' };
  if (reason === 'pushback_quality') return { text: 'pushback quality', className: 'badge' };
  if (reason === 'complexity_management') return { text: 'complexity call', className: 'badge' };
  if (reason === 'signal_contradiction') return { text: 'signal conflict', className: 'badge dq' };
  return { text: reason.replace(/_/g, ' '), className: 'badge' };
}

function renderPatch(patch: string) {
  return patch.split('\n').map((line, i) => {
    const cls = line.startsWith('+') && !line.startsWith('+++')
      ? 'add'
      : line.startsWith('-') && !line.startsWith('---')
        ? 'del'
        : '';
    return (
      <div key={i} className={cls}>
        {line || ' '}
      </div>
    );
  });
}

export function ReviewView() {
  const [queue, setQueue] = useState<TriageResponse | null>(null);
  const [index, setIndex] = useState(0);
  const [detail, setDetail] = useState<TriageDetail | null>(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const pending = queue?.pending ?? [];
  const current = pending[index] ?? null;

  const refresh = useCallback(async () => {
    const data = await api<TriageResponse>('/api/triage');
    setQueue(data);
  }, []);

  useEffect(() => {
    refresh().catch(console.error);
  }, [refresh]);

  useEffect(() => {
    if (!current) {
      setDetail(null);
      return;
    }
    api<TriageDetail>(`/api/triage/${current.id}`)
      .then(setDetail)
      .catch(console.error);
    setComment('');
  }, [current?.id]);

  const submit = useCallback(
    async (verdict: VerdictLabel) => {
      if (!current) return;
      setBusy(true);
      try {
        await api('/api/verdicts', {
          method: 'POST',
          body: JSON.stringify({
            triageItemId: current.id,
            findingId: current.findingId,
            verdict,
            comment,
            reviewerId: 'senior-engineer',
          }),
        });
        setToast(`Appended verdict: ${verdict.replace(/_/g, ' ')}`);
        await refresh();
        setIndex((i) => Math.min(i, Math.max(0, pending.length - 2)));
      } finally {
        setBusy(false);
        setTimeout(() => setToast(null), 2200);
      }
    },
    [comment, current, pending.length, refresh],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key === 'j' || e.key === 'ArrowDown') setIndex((i) => Math.min(i + 1, pending.length - 1));
      if (e.key === 'k' || e.key === 'ArrowUp') setIndex((i) => Math.max(i - 1, 0));
      if (e.key === 'c') void submit('correct');
      if (e.key === 'p') void submit('partially_correct');
      if (e.key === 'x') void submit('incorrect');
      if (e.key === 'u') void submit('unsure');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pending.length, submit]);

  const summaryLine = useMemo(() => {
    if (!queue) return '';
    return `${queue.summary.needJudgment} items need judgment · ${queue.summary.autoResolved} auto-resolved · ${queue.summary.dq} DQ`;
  }, [queue]);

  if (!queue) return <div className="loading">Loading triage queue…</div>;

  return (
    <div className="layout-review">
      <aside className="panel">
        <div className="panel-head">{summaryLine}</div>
        <div className="queue">
          {pending.length === 0 ? (
            <div className="empty">Queue clear — all human items resolved.</div>
          ) : (
            pending.map((item, i) => {
              const badge = reasonBadge(item.reason);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`queue-item ${i === index ? 'active' : ''}`}
                  onClick={() => setIndex(i)}
                >
                  <span className={badge.className}>{badge.text}</span>
                  <div className="title">{item.title}</div>
                  <div className="claim">{item.claim}</div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      <section className="panel detail" key={current?.id ?? 'empty'}>
        {!current || !detail ? (
          <div className="empty">Select a triage item. Automation already owns correctness, .d.ts, and integrity binaries.</div>
        ) : (
          <>
            <div className="panel-head">Human judgment — append only, never overwrite</div>
            <div className="detail-body">
              <div>
                <h2>{detail.item.title}</h2>
                <div className="meta-line">
                  {detail.item.taskId}
                  {detail.item.location ? ` · ${detail.item.location}` : ''}
                  {detail.finding
                    ? ` · confidence ${detail.finding.self_reported_confidence} (stored, not consumed)`
                    : ''}
                </div>
              </div>

              <div className="claim-box">{detail.item.claim}</div>

              {detail.integrity?.disqualified && (
                <div>
                  <div className="section-title">Integrity evidence</div>
                  {detail.integrity.cheats.map((c, i) => (
                    <div key={i}>
                      <div className="meta-line">
                        {c.rule} — {c.evidence}
                      </div>
                      {c.hunk && <div className="patch-view">{renderPatch(c.hunk)}</div>}
                    </div>
                  ))}
                </div>
              )}

              {detail.comparison && (
                <div>
                  <div className="section-title">
                    Pairwise {detail.comparison.order}
                    {detail.comparison.flipped ? ' · FLIPPED' : ''} · winner{' '}
                    {detail.comparison.winnerLabel}
                  </div>
                  <div className="pill-row">
                    {detail.comparison.findings.map((f) => (
                      <span key={f.id} className="pill">
                        {f.file}:{f.line_range[0]}-{f.line_range[1]} · {f.severity}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {detail.submissions.map((s) => (
                <div key={s.id}>
                  <div className="section-title">
                    {s.participantId.split('@')[0]} · sample {s.sampleIndex}
                  </div>
                  <p className="muted" style={{ marginBottom: 8 }}>
                    {s.transcript.slice(0, 280)}
                    {s.transcript.length > 280 ? '…' : ''}
                  </p>
                  <div className="patch-view">{renderPatch(s.patch.slice(0, 4500))}</div>
                </div>
              ))}

              {detail.signals.length > 0 && (
                <div className="pill-row">
                  {detail.signals.slice(0, 10).map((s, i) => (
                    <span key={i} className="pill">
                      {s.name}={String(s.value)}
                    </span>
                  ))}
                </div>
              )}

              <div>
                <label className="meta-line" htmlFor="comment">
                  Comment (appended with verdict)
                </label>
                <textarea
                  id="comment"
                  className="comment-box"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Why this verdict? Cite the four lines that settle it."
                />
              </div>

              <div className="actions">
                <button type="button" className="ok" disabled={busy} onClick={() => void submit('correct')}>
                  ✓ correct (c)
                </button>
                <button
                  type="button"
                  className="warn"
                  disabled={busy}
                  onClick={() => void submit('partially_correct')}
                >
                  ∼ partial (p)
                </button>
                <button type="button" className="bad" disabled={busy} onClick={() => void submit('incorrect')}>
                  ✗ incorrect (x)
                </button>
                <button type="button" disabled={busy} onClick={() => void submit('unsure')}>
                  ? unsure (u)
                </button>
              </div>
              <div className="kbd-hint">
                j/k move · c/p/x/u verdict · 1 review · 2 ops
                {toast ? ` · ${toast}` : ''}
              </div>

              {detail.relatedVerdicts.length > 0 && (
                <div>
                  <div className="section-title">Prior verdicts</div>
                  {detail.relatedVerdicts.map((v, i) => (
                    <div key={i} className="meta-line">
                      {v.verdict} — {v.comment || '(no comment)'} · {new Date(v.at).toLocaleString()}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
