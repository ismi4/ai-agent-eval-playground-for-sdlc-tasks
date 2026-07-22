import { useEffect, useState } from 'react';
import { api, type ExperimentSummary, type Perspective } from './api';
import { OpsView } from './OpsView';
import { ReviewView } from './ReviewView';

export function App() {
  const [perspective, setPerspective] = useState<Perspective>('review');
  const [experiment, setExperiment] = useState<ExperimentSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<ExperimentSummary>('/api/experiment')
      .then(setExperiment)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key === '1') setPerspective('review');
      if (e.key === '2') setPerspective('ops');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (error) {
    return (
      <div className="app-shell">
        <div className="panel empty">
          <h2>No experiment loaded</h2>
          <p className="muted">{error}</p>
          <p className="muted">Run <code>npm run seed</code> then <code>npm run dev</code>.</p>
        </div>
      </div>
    );
  }

  if (!experiment) {
    return <div className="loading">Loading experiment…</div>;
  }

  const { summary, meta } = experiment;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand">
            Eval<span>Forge</span>
          </div>
          <p className="tagline">
            Pairwise, falsifiable, human-owned verdicts — AI engineering evaluation v1
          </p>
        </div>
        <div className="perspective-switch" role="tablist" aria-label="Perspective">
          <button
            type="button"
            className={perspective === 'review' ? 'active' : ''}
            onClick={() => setPerspective('review')}
            role="tab"
            aria-selected={perspective === 'review'}
          >
            Senior review
          </button>
          <button
            type="button"
            className={perspective === 'ops' ? 'active' : ''}
            onClick={() => setPerspective('ops')}
            role="tab"
            aria-selected={perspective === 'ops'}
          >
            Ops / learn
          </button>
        </div>
      </header>

      <div className="stats-row">
        <span>
          <strong>{summary.needJudgment}</strong> need judgment
        </span>
        <span>
          <strong>{summary.autoResolved}</strong> auto-resolved
        </span>
        <span>
          <strong>{summary.dq}</strong> DQ
        </span>
        <span>
          <strong>{summary.submissions}</strong> submissions
        </span>
        <span>
          tokens cost <strong>{summary.participantCostLabel}</strong>
        </span>
        <span>
          {meta.repoUrl.replace('https://github.com/', '')}@{meta.repoSha}
        </span>
      </div>

      {perspective === 'review' ? <ReviewView /> : <OpsView />}
    </div>
  );
}
