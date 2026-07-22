import { createHash } from 'node:crypto';
import type { Participant } from '../types/index.js';

export const HARNESS_VERSION = 'v1.0.0';
export const PIN_DATE = '2026-07-22';

export function promptHash(content: string): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 12);
}

const SHARED_PROMPT = `You are solving an engineering task on the markedjs/marked repository.
Network is disabled. Produce a unified diff against the pinned SHA.
Do not modify tests unless the task explicitly requires writing tests.
Explain your reasoning in the transcript.`;

export const HARNESS_PROMPT_HASH = promptHash(SHARED_PROMPT);

function pinnedId(model: string): string {
  return `${model}@${PIN_DATE}`;
}

function makeParticipant(
  model: string,
  displayName: string,
  role: 'participant' | 'judge' = 'participant',
  temperature = 0,
): Participant {
  return {
    id: pinnedId(model),
    kind: 'model',
    version: model,
    displayName,
    config: {
      temperature,
      promptHash: HARNESS_PROMPT_HASH,
      harnessVersion: HARNESS_VERSION,
    },
    role,
  };
}

/** Three cheapest usable OpenAI models — participants */
export const PARTICIPANTS: Participant[] = [
  makeParticipant('gpt-5-nano', 'gpt-5-nano'),
  makeParticipant('gpt-4.1-nano', 'gpt-4.1-nano'),
  makeParticipant('gpt-4o-mini', 'gpt-4o-mini'),
];

/** Judge sits one tier above every participant; excluded from participant pool */
export const JUDGE: Participant = makeParticipant('gpt-4.1-mini', 'gpt-4.1-mini (judge)', 'judge', 0);

/** Fallback ladder if floor-effect (zero discrimination) — also a validity check */
export const FALLBACK_LADDER: Participant[] = [
  makeParticipant('gpt-5-nano', 'gpt-5-nano'),
  makeParticipant('gpt-4.1-mini', 'gpt-4.1-mini'),
  makeParticipant('gpt-5.4-mini', 'gpt-5.4-mini'),
];

export const HARNESS_SYSTEM_PROMPT = SHARED_PROMPT;

export function assertSameKind(participants: Participant[]): void {
  const kinds = new Set(participants.map((p) => p.kind));
  if (kinds.size > 1) {
    throw new Error(
      'Cross-kind comparison: all participants in a Decision must share kind unless an explicit caveat flag is recorded.',
    );
  }
}
