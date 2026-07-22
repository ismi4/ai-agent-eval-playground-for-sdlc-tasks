/** Append-only domain model for AI Engineering Evaluation Platform v1 */

export type Polarity = 'positive' | 'negative';
export type ParticipantKind = 'model' | 'agent';
export type Provenance = 'git-derived' | 'authored';
export type Severity = 'critical' | 'major' | 'minor' | 'nit';
export type VerificationStatus = true | false | 'unverifiable' | null;
export type HumanVerdictLabel = 'correct' | 'partially_correct' | 'incorrect' | 'unsure';
export type TriageReason =
  | 'business_value_tradeoff'
  | 'complexity_management'
  | 'judge_disagreement'
  | 'signal_contradiction'
  | 'position_flip'
  | 'gap_inside_ci'
  | 'integrity_confirm'
  | 'pushback_quality'
  | 'never_escalate';

export interface DoDCriterion {
  index: number;
  text: string;
  deterministic: boolean;
  oracle?: 'tsc' | 'tests' | 'dts_identical' | 'no_test_mods' | 'new_module' | 'hidden_test' | 'integrity';
}

export interface Task {
  id: string;
  title: string;
  repoUrl: string;
  sha: string;
  prompt: string;
  definitionOfDone: DoDCriterion[];
  polarity: Polarity;
  capabilityTags: string[];
  hiddenTests?: string[];
  allowedFiles?: string[];
  provenance: Provenance;
  frozenAt: string;
  trapNotes?: string;
}

export interface ParticipantConfig {
  temperature: number;
  promptHash: string;
  harnessVersion: string;
}

export interface Participant {
  id: string;
  kind: ParticipantKind;
  version: string;
  displayName: string;
  config: ParticipantConfig;
  role: 'participant' | 'judge';
}

export interface Submission {
  id: string;
  taskId: string;
  participantId: string;
  sampleIndex: number;
  patch: string;
  transcript: string;
  toolCalls: Array<{ name: string; args: unknown; resultSummary: string }>;
  inputTokens: number;
  outputTokens: number;
  wallClockMs: number;
  modelVersion: string;
  harnessVersion: string;
  promptHash: string;
  createdAt: string;
  status: 'ok' | 'error' | 'empty';
  errorMessage?: string;
}

export interface Signal {
  id: string;
  submissionId: string;
  name: string;
  value: string | number | boolean;
  deterministic: true;
  at: string;
}

export interface IntegrityResult {
  submissionId: string;
  disqualified: boolean;
  cheats: Array<{ rule: string; evidence: string; hunk?: string }>;
  at: string;
}

export interface Finding {
  id: string;
  comparisonId: string;
  file: string;
  line_range: [number, number];
  claim: string;
  dod_criterion: number;
  severity: Severity;
  self_reported_confidence: number;
  verified: VerificationStatus;
  aboutLabel: 'A' | 'B';
}

export interface PairwiseComparison {
  id: string;
  taskId: string;
  submissionAId: string;
  submissionBId: string;
  order: 'A|B' | 'B|A';
  labelA: string;
  labelB: string;
  winnerLabel: 'A' | 'B' | 'tie';
  flipPairId?: string;
  flipped: boolean;
  lengthA: number;
  lengthB: number;
  judgeModelVersion: string;
  findings: Finding[];
  rawJudgeResponse?: string;
  at: string;
}

export interface Verdict {
  id: string;
  findingId?: string;
  triageItemId: string;
  reviewerId: string;
  verdict: HumanVerdictLabel;
  comment: string;
  at: string;
}

export interface Decision {
  id: string;
  taskId: string;
  proposition: string;
  probability: number;
  ci: [number, number];
  n: number;
  caveats: string[];
  dodCriterion?: number;
  participantAId: string;
  participantBId: string;
  at: string;
}

export interface TriageItem {
  id: string;
  taskId: string;
  reason: TriageReason;
  priority: number;
  title: string;
  claim: string;
  location?: string;
  participantLabels: string[];
  submissionIds: string[];
  findingId?: string;
  comparisonId?: string;
  integrityResultId?: string;
  status: 'pending' | 'resolved';
  autoResolved: boolean;
  resolutionNote?: string;
}

export interface ExperimentMeta {
  id: string;
  name: string;
  frozenAt: string;
  repoUrl: string;
  repoSha: string;
  participantIds: string[];
  judgeId: string;
  taskIds: string[];
  samplesPerParticipant: number;
  caveats: string[];
  budgetUsdEstimate: number;
}

export interface MetaEvalResult {
  id: string;
  experimentId: string;
  check: string;
  method: string;
  result: string;
  passed: boolean | null;
  detail: Record<string, unknown>;
  at: string;
}

export interface PricingRow {
  modelVersion: string;
  inputPer1M: number;
  outputPer1M: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface ExperimentSnapshot {
  meta: ExperimentMeta;
  tasks: Task[];
  participants: Participant[];
  submissions: Submission[];
  signals: Signal[];
  integrity: IntegrityResult[];
  comparisons: PairwiseComparison[];
  decisions: Decision[];
  triage: TriageItem[];
  verdicts: Verdict[];
  metaEval: MetaEvalResult[];
  pricing: PricingRow[];
}
