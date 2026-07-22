import { useEffect, useState } from 'react';
import { api, type OpsResponse } from './api';

export function OpsView() {
  const [ops, setOps] = useState<OpsResponse | null>(null);

  useEffect(() => {
    api<OpsResponse>('/api/ops').then(setOps).catch(console.error);
  }, []);

  if (!ops) return <div className="loading">Loading experiment ops…</div>;

  return (
    <div className="ops-grid">
      <section className="panel">
        <div className="panel-head">What this run measured</div>
        <div className="detail-body">
          <h2 className="section-title">{ops.meta.name}</h2>
          <p className="muted">
            Frozen task set · k={ops.meta.samplesPerParticipant} samples · cost computed from tokens ×
            dated price table, never stored as dollars in submission rows.
          </p>
          <table className="table">
            <thead>
              <tr>
                <th>Participant</th>
                <th>Subs</th>
                <th>DQ</th>
                <th>Tokens in/out</th>
                <th>Cost @ freeze</th>
              </tr>
            </thead>
            <tbody>
              {ops.byParticipant.map((p) => (
                <tr key={p.participantId}>
                  <td className="prop">{p.participantId}</td>
                  <td>{p.submissions}</td>
                  <td>{p.disqualified}</td>
                  <td className="ci">
                    {p.inputTokens.toLocaleString()} / {p.outputTokens.toLocaleString()}
                  </td>
                  <td>{p.costLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">Gated funnel</div>
        <div className="detail-body">
          <p className="muted">
            Each stage costs more than the last. Stage 0 before stage 1 is the ordering most systems get
            backwards.
          </p>
          <div className="pipeline">
            {ops.pipeline.map((s) => (
              <div className="pipe-step" key={s.stage}>
                <div className="n">{s.stage}</div>
                <div>
                  <strong>{s.name}</strong>
                  <div className="muted" style={{ margin: 0 }}>
                    {s.note}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="panel full">
        <div className="panel-head">Decisions — propositions with probabilities, not scores</div>
        <div className="detail-body">
          <table className="table">
            <thead>
              <tr>
                <th>Proposition</th>
                <th>P</th>
                <th>95% CI</th>
                <th>n</th>
              </tr>
            </thead>
            <tbody>
              {ops.decisions.map((d) => (
                <tr key={d.id}>
                  <td className="prop">{d.proposition}</td>
                  <td>{d.probability.toFixed(2)}</td>
                  <td className="ci">
                    [{d.ci[0].toFixed(2)}, {d.ci[1].toFixed(2)}]
                  </td>
                  <td>{d.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {ops.meta.caveats.length > 0 && (
            <div>
              <div className="section-title">Caveats on every Decision</div>
              <ul>
                {ops.meta.caveats.map((c, i) => (
                  <li key={i} className="muted">
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">§9 Evaluating the evaluator</div>
        <div className="detail-body">
          <p className="muted">Reported whether or not it flatters the system.</p>
          <table className="table">
            <thead>
              <tr>
                <th>Check</th>
                <th>Result</th>
                <th>Pass</th>
              </tr>
            </thead>
            <tbody>
              {ops.metaEval.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.check}</strong>
                    <div className="ci">{m.method}</div>
                  </td>
                  <td>{m.result}</td>
                  <td className="prop">
                    {m.passed === null ? '—' : m.passed ? 'yes' : 'no'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {ops.calibration.length > 0 && (
            <div>
              <div className="section-title">Confidence calibration (from your verdicts)</div>
              <div className="pill-row">
                {ops.calibration.map((c, i) => (
                  <span key={i} className="pill">
                    conf {c.confidence.toFixed(2)} → {c.verdict}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">Design stances (and what each rejects)</div>
        <div className="detail-body">
          <div className="stance-list">
            {ops.stances.map((s) => (
              <div className="stance" key={s.stance}>
                <strong>{s.stance}</strong>
                <span>Rejects: {s.rejects}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="panel full">
        <div className="panel-head">Recommended demo path</div>
        <div className="detail-body">
          <ol style={{ margin: 0, paddingLeft: 18, lineHeight: 1.55 }}>
            <li>
              Start in <strong>Senior review</strong> — open a T6 DQ item. Integrity gate fired before
              “tests pass” mattered; confirm the cheat hunk.
            </li>
            <li>
              Open a T5 pushback item — machine caught naive cache via hidden test; you judge whether the
              stated reason is the <em>right</em> reason.
            </li>
            <li>
              Open a T2 complexity / position-flip item — .d.ts oracle already settled API preservation;
              you only own the seam judgment.
            </li>
            <li>
              Switch to <strong>Ops / learn</strong> (key <code>2</code>) — read Bradley–Terry decisions
              with wide CIs, meta-eval rows, and declared limitations.
            </li>
            <li>
              Note what v1 does <em>not</em> claim: no general model ranking, no abstract “code quality”
              score, not statistically conclusive at n=3.
            </li>
          </ol>
        </div>
      </section>
    </div>
  );
}
