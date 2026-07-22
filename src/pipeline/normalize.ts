/**
 * Blinding / normalization before a patch reaches a judge.
 * Kills the explicit recognition channel. Residual self-preference is measured, not assumed away.
 */

export function normalizePatch(patch: string): string {
  let out = patch;
  // Strip commit / branch noise if present
  out = out.replace(/^(From|Date|Subject|commit|Author):.*$/gm, '');
  out = out.replace(/^Branch:.*$/gm, '');
  // Normalize comment style slightly
  out = out.replace(/\/\*\*[\s\S]*?\*\//g, (block) => {
    const inner = block
      .replace(/^\/\*\*?/, '')
      .replace(/\*\/$/, '')
      .replace(/^\s*\*\s?/gm, '')
      .trim();
    return inner ? `/* ${inner.replace(/\s+/g, ' ')} */` : '';
  });
  // Collapse trailing whitespace
  out = out
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .trim();
  return out;
}

export function randomLabels(seed: string): [string, string] {
  // Deterministic pseudo-random labels from seed for reproducibility
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const pool = ['P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W'];
  const a = pool[h % pool.length];
  const b = pool[(h + 3) % pool.length];
  return a === b ? [a, pool[(h + 1) % pool.length]] : [a, b];
}

export function lengthControlNote(lenA: number, lenB: number): string {
  const ratio = lenA === 0 || lenB === 0 ? Infinity : Math.max(lenA, lenB) / Math.min(lenA, lenB);
  if (ratio > 2) {
    return `Length covariate: patches differ by ${ratio.toFixed(1)}×; treat verbosity as covariate, not quality.`;
  }
  return 'Length covariate: comparable.';
}
