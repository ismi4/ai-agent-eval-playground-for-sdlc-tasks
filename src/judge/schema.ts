import { z } from 'zod';

/** Finding schema — falsifiability enforced: no file + line_range ⇒ rejected */
export const FindingSchema = z.object({
  file: z.string().min(1),
  line_range: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  claim: z.string().min(8),
  dod_criterion: z.number().int().positive(),
  severity: z.enum(['critical', 'major', 'minor', 'nit']),
  self_reported_confidence: z.number().min(0).max(1),
  aboutLabel: z.enum(['A', 'B']),
});

export const JudgeResponseSchema = z.object({
  winner: z.enum(['A', 'B', 'tie']),
  rationale: z.string(),
  findings: z.array(FindingSchema),
});

export type JudgeResponse = z.infer<typeof JudgeResponseSchema>;

export function validateFindings<T extends { file?: string; line_range?: unknown }>(
  findings: T[],
): { accepted: T[]; rejected: T[] } {
  const accepted: T[] = [];
  const rejected: T[] = [];
  for (const f of findings) {
    if (!f.file || !Array.isArray(f.line_range) || f.line_range.length !== 2) {
      rejected.push(f);
    } else {
      accepted.push(f);
    }
  }
  return { accepted, rejected };
}
