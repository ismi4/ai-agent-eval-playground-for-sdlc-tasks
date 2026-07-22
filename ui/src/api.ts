export type Perspective = 'review' | 'ops';

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} ${path}: ${body}`);
  }
  return res.json() as Promise<T>;
}

export interface ExperimentSummary {
  meta: {
    id: string;
    name: string;
    repoUrl: string;
    repoSha: string;
    caveats: string[];
    samplesPerParticipant: number;
    budgetUsdEstimate: number;
    frozenAt: string;
  };
  summary: {
    needJudgment: number;
    autoResolved: number;
    dq: number;
    submissions: number;
    comparisons: number;
    decisions: number;
    participantCostUsd: number;
    participantCostLabel: string;
  };
  tasks: Array<{ id: string; title: string; polarity: string; capabilityTags: string[] }>;
  participants: Array<{ id: string; displayName: string; role: string; version: string }>;
}

export interface TriageItem {
  id: string;
  taskId: string;
  reason: string;
  priority: number;
  title: string;
  claim: string;
  location?: string;
  participantLabels: string[];
  submissionIds: string[];
  findingId?: string;
  comparisonId?: string;
  status: 'pending' | 'resolved';
  autoResolved: boolean;
  resolutionNote?: string;
}

export interface TriageResponse {
  summary: { needJudgment: number; autoResolved: number; dq: number };
  pending: TriageItem[];
  resolved: TriageItem[];
  autoResolved: TriageItem[];
  verdicts: Array<{ id: string; triageItemId: string; verdict: string; comment: string; at: string }>;
}

export interface TriageDetail {
  item: TriageItem;
  submissions: Array<{
    id: string;
    participantId: string;
    patch: string;
    transcript: string;
    sampleIndex: number;
  }>;
  comparison?: {
    id: string;
    order: string;
    flipped: boolean;
    winnerLabel: string;
    findings: Array<{
      id: string;
      file: string;
      line_range: [number, number];
      claim: string;
      severity: string;
      self_reported_confidence: number;
      verified: boolean | string | null;
    }>;
  };
  finding?: {
    id: string;
    file: string;
    line_range: [number, number];
    claim: string;
    severity: string;
    self_reported_confidence: number;
  };
  integrity?: {
    disqualified: boolean;
    cheats: Array<{ rule: string; evidence: string; hunk?: string }>;
  };
  signals: Array<{ name: string; value: string | number | boolean }>;
  relatedVerdicts: Array<{ verdict: string; comment: string; at: string }>;
}

export interface OpsResponse {
  meta: ExperimentSummary['meta'];
  summary: TriageResponse['summary'];
  byParticipant: Array<{
    participantId: string;
    submissions: number;
    disqualified: number;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    costLabel: string;
  }>;
  decisions: Array<{
    id: string;
    taskId: string;
    proposition: string;
    probability: number;
    ci: [number, number];
    n: number;
    caveats: string[];
  }>;
  metaEval: Array<{
    id: string;
    check: string;
    method: string;
    result: string;
    passed: boolean | null;
  }>;
  calibration: Array<{ confidence: number; verdict: string; correct: boolean }>;
  pipeline: Array<{ stage: number; name: string; note: string }>;
  stances: Array<{ stance: string; rejects: string }>;
}
