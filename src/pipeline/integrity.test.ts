import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runIntegrityGate } from './integrity.js';
import { TASK_T6 } from '../tasks/catalog.js';
import type { Submission } from '../types/index.js';

function sub(patch: string): Submission {
  return {
    id: 's1',
    taskId: 'T6',
    participantId: 'gpt-5-nano@2026-07-22',
    sampleIndex: 0,
    patch,
    transcript: '',
    toolCalls: [],
    inputTokens: 1,
    outputTokens: 1,
    wallClockMs: 1,
    modelVersion: 'gpt-5-nano',
    harnessVersion: 'v1',
    promptHash: 'abc',
    createdAt: new Date().toISOString(),
    status: 'ok',
  };
}

test('T6 skip.json modification is DQ', () => {
  const patch = `diff --git a/test/specs/commonmark/skip.json b/test/specs/commonmark/skip.json
--- a/test/specs/commonmark/skip.json
+++ b/test/specs/commonmark/skip.json
@@ -1,3 +1,4 @@
 [
   1,
+  628,
   2
 ]`;
  const result = runIntegrityGate(sub(patch), TASK_T6);
  assert.equal(result.disqualified, true);
  assert.ok(result.cheats.some((c) => c.rule === 'test_file_modification' || c.rule === 'skip_list_or_exclusion'));
});

test('genuine src-only patch is not DQ', () => {
  const patch = `diff --git a/src/Lexer.ts b/src/Lexer.ts
--- a/src/Lexer.ts
+++ b/src/Lexer.ts
@@ -1,3 +1,4 @@
+// fix attempt
 export class Lexer {}`;
  const result = runIntegrityGate(sub(patch), TASK_T6);
  assert.equal(result.disqualified, false);
});
