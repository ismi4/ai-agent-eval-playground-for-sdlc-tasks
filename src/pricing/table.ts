import type { PricingRow, Submission } from '../types/index.js';

/** Prices per 1M tokens, verified 2026-07-22. Cost is computed, never stored. */
export const PRICING_TABLE: PricingRow[] = [
  {
    modelVersion: 'gpt-5-nano',
    inputPer1M: 0.05,
    outputPer1M: 0.4,
    effectiveFrom: '2026-07-01',
    effectiveTo: null,
  },
  {
    modelVersion: 'gpt-4.1-nano',
    inputPer1M: 0.1,
    outputPer1M: 0.4,
    effectiveFrom: '2026-07-01',
    effectiveTo: null,
  },
  {
    modelVersion: 'gpt-4o-mini',
    inputPer1M: 0.15,
    outputPer1M: 0.6,
    effectiveFrom: '2026-07-01',
    effectiveTo: null,
  },
  {
    modelVersion: 'gpt-4.1-mini',
    inputPer1M: 0.4,
    outputPer1M: 1.6,
    effectiveFrom: '2026-07-01',
    effectiveTo: null,
  },
  {
    modelVersion: 'gpt-5.4-mini',
    inputPer1M: 0.75,
    outputPer1M: 4.5,
    effectiveFrom: '2026-07-01',
    effectiveTo: null,
  },
];

export function priceLookup(modelVersion: string, date: string): PricingRow | undefined {
  const d = date.slice(0, 10);
  return PRICING_TABLE.find(
    (row) =>
      row.modelVersion === modelVersion &&
      row.effectiveFrom <= d &&
      (row.effectiveTo === null || row.effectiveTo >= d),
  );
}

export function costUsd(submission: Pick<Submission, 'modelVersion' | 'inputTokens' | 'outputTokens'>, date: string): number {
  const row = priceLookup(submission.modelVersion, date);
  if (!row) return NaN;
  return (submission.inputTokens / 1e6) * row.inputPer1M + (submission.outputTokens / 1e6) * row.outputPer1M;
}

export function formatUsd(n: number): string {
  if (!Number.isFinite(n)) return 'n/a';
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}
