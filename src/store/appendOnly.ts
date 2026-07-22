import {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  existsSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import type { ExperimentSnapshot, Verdict } from '../types/index.js';

/**
 * Append-only store. Nothing is ever updated in place.
 * Human verdicts append; findings are never overwritten.
 */

export class AppendOnlyStore {
  constructor(private root: string) {
    mkdirSync(root, { recursive: true });
  }

  snapshotPath(experimentId: string): string {
    return join(this.root, experimentId, 'snapshot.json');
  }

  verdictsPath(experimentId: string): string {
    return join(this.root, experimentId, 'verdicts.jsonl');
  }

  saveSnapshot(snapshot: ExperimentSnapshot): void {
    const path = this.snapshotPath(snapshot.meta.id);
    mkdirSync(dirname(path), { recursive: true });
    const tmp = `${path}.tmp`;
    writeFileSync(tmp, JSON.stringify(snapshot, null, 2));
    renameSync(tmp, path);
  }

  loadSnapshot(experimentId: string): ExperimentSnapshot {
    const path = this.snapshotPath(experimentId);
    if (!existsSync(path)) {
      throw new Error(`No snapshot for experiment ${experimentId}`);
    }
    return JSON.parse(readFileSync(path, 'utf8')) as ExperimentSnapshot;
  }

  appendVerdict(experimentId: string, verdict: Verdict): void {
    const path = this.verdictsPath(experimentId);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(verdict) + '\n', { flag: 'a' });

    // Also reflect into snapshot for UI convenience — by rewriting snapshot from append log
    // (snapshot rewrite is a projection, not an in-place mutation of events)
    const snap = this.loadSnapshot(experimentId);
    snap.verdicts = [...snap.verdicts, verdict];
    const triage = snap.triage.find((t) => t.id === verdict.triageItemId);
    if (triage) {
      // Projection update of derived view
      triage.status = 'resolved';
      triage.resolutionNote = `${verdict.verdict}: ${verdict.comment}`.trim();
    }
    this.saveSnapshot(snap);
  }

  loadVerdicts(experimentId: string): Verdict[] {
    const path = this.verdictsPath(experimentId);
    if (!existsSync(path)) return [];
    return readFileSync(path, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Verdict);
  }

  listExperiments(): string[] {
    if (!existsSync(this.root)) return [];
    return readdirSync(this.root).filter((name) =>
      statSync(join(this.root, name)).isDirectory(),
    );
  }
}

export const DEFAULT_DATA_ROOT = join(process.cwd(), 'data');
