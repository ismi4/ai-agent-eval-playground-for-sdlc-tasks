/**
 * Evaluation environment contract (v1).
 * Network off is non-negotiable for reproducibility.
 */
export const HARNESS_ENV = {
  nodeImage: 'node:22-slim',
  network: 'disabled' as const,
  repo: 'markedjs/marked',
  output: ['unified-diff', 'transcript', 'token-counts', 'wall-clock'] as const,
  maxSuiteSeconds: 90,
};
