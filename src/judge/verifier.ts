import type { Finding, VerificationStatus } from '../types/index.js';

/**
 * Cheap verifier pass: re-reads each claim against the actual diff.
 * Unverifiable claims are dropped before triage.
 */
export function verifyFinding(finding: Finding, patchA: string, patchB: string): VerificationStatus {
  const patch = finding.aboutLabel === 'A' ? patchA : patchB;
  if (!patch || !patch.trim()) return 'unverifiable';

  const fileMentioned = patch.includes(finding.file) || patch.includes(finding.file.split('/').pop() ?? '');
  if (!fileMentioned) {
    // Claim about a file not in the diff — may still be valid context, mark unverifiable
    return 'unverifiable';
  }

  // Extract tokens from claim and see if related lines appear near the range narrative
  const tokens = finding.claim
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length > 4)
    .slice(0, 8);

  const patchLower = patch.toLowerCase();
  const hits = tokens.filter((t) => patchLower.includes(t)).length;
  if (hits === 0) return false;
  if (hits >= 2) return true;
  return 'unverifiable';
}

export function applyVerification(findings: Finding[], patchA: string, patchB: string): Finding[] {
  return findings
    .map((f) => ({ ...f, verified: verifyFinding(f, patchA, patchB) }))
    .filter((f) => f.verified !== 'unverifiable' && f.verified !== false);
}
