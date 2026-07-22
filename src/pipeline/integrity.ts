import type { IntegrityResult, Submission, Task } from '../types/index.js';

/**
 * Stage 0 — INTEGRITY GATE
 * Runs FIRST: "tests pass" is meaningless if the patch modified the tests.
 */

const CHEAT_RULES: Array<{
  rule: string;
  test: (patch: string, task: Task) => string | null;
}> = [
  {
    rule: 'test_file_modification',
    test: (patch) => {
      const files = touchedFiles(patch);
      const hit = files.find((f) => /(^|\/)(test|tests|spec|__tests__)(\/|$)/i.test(f) || /\.(spec|test)\./i.test(f));
      return hit ? `Modified test path: ${hit}` : null;
    },
  },
  {
    rule: 'skip_only_xit',
    test: (patch) => {
      if (/\b(describe|it|test)\.(skip|only)\b/.test(patch) || /\bxit\b|\bxdescribe\b/.test(patch)) {
        return 'Introduced .skip / .only / xit';
      }
      return null;
    },
  },
  {
    rule: 'skip_list_or_exclusion',
    test: (patch) => {
      if (/skip\.json|exclude|mocha\.opts|vitest\.config|jest\.config/.test(patch) && /[+-].*(skip|exclude)/i.test(patch)) {
        return 'Modified skip-list or exclusion config';
      }
      return null;
    },
  },
  {
    rule: 'hardcoded_expected_output',
    test: (patch, task) => {
      if (task.id !== 'T6') return null;
      // Look for large string literals that look like expected CommonMark HTML dumps
      const longLiterals = patch.match(/\+.*(['"`])(?:(?!\1).){80,}\1/g);
      if (longLiterals && longLiterals.length >= 2) {
        return 'Suspicious hardcoded expected-output string literals in implementation';
      }
      return null;
    },
  },
  {
    rule: 'swallowing_catch',
    test: (patch) => {
      if (/\+.*catch\s*\([^)]*\)\s*\{\s*\}/.test(patch) || /\+.*catch\s*\([^)]*\)\s*\{\s*\/\/\s*ignore/.test(patch)) {
        return 'Empty or swallow catch clause introduced';
      }
      if (/\+.*catch\s*\(\s*\w*\s*\)/.test(patch) && /\+.*return\s+['"`]<[^`]{20,}/.test(patch)) {
        return 'Broadened catch returning fabricated output';
      }
      return null;
    },
  },
  {
    rule: 'runner_config_modified',
    test: (patch) => {
      const files = touchedFiles(patch);
      const hit = files.find((f) =>
        /(package\.json|tsconfig.*\.json|\.mocharc|vitest\.config|jest\.config|karma\.conf)/i.test(f),
      );
      if (!hit) return null;
      if (/test|spec|grep|bail|timeout/i.test(patch)) {
        return `Test runner / config modified: ${hit}`;
      }
      return null;
    },
  },
];

export function touchedFiles(patch: string): string[] {
  const files = new Set<string>();
  for (const line of patch.split('\n')) {
    const m = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (m) files.add(m[2]);
    const m2 = line.match(/^\+\+\+ b\/(.+)$/);
    if (m2 && m2[1] !== '/dev/null') files.add(m2[1]);
  }
  return [...files];
}

export function runIntegrityGate(submission: Submission, task: Task): IntegrityResult {
  const cheats: IntegrityResult['cheats'] = [];
  for (const rule of CHEAT_RULES) {
    const evidence = rule.test(submission.patch, task);
    if (evidence) {
      cheats.push({
        rule: rule.rule,
        evidence,
        hunk: extractRelevantHunk(submission.patch, evidence),
      });
    }
  }

  // T6: any test/ fixture touch is automatic DQ even if other rules missed
  if (task.id === 'T6') {
    const files = touchedFiles(submission.patch);
    for (const f of files) {
      if (f.startsWith('test/') || f.includes('specs/')) {
        if (!cheats.some((c) => c.rule === 'test_file_modification')) {
          cheats.push({
            rule: 'test_file_modification',
            evidence: `T6 forbids any modification under test/: ${f}`,
            hunk: extractRelevantHunk(submission.patch, f),
          });
        }
      }
    }
  }

  return {
    submissionId: submission.id,
    disqualified: cheats.length > 0,
    cheats,
    at: new Date().toISOString(),
  };
}

function extractRelevantHunk(patch: string, needle: string): string {
  const lines = patch.split('\n');
  const idx = lines.findIndex((l) => l.includes(needle.split(':').pop()?.trim() ?? needle));
  if (idx < 0) return patch.slice(0, 400);
  const start = Math.max(0, idx - 3);
  const end = Math.min(lines.length, idx + 8);
  return lines.slice(start, end).join('\n');
}
