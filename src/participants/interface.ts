import type { Participant, Submission, Task } from '../types/index.js';

/**
 * Participant contract from the v1 brief.
 * Rule: all participants in a single Decision must share kind.
 */
export interface ParticipantSolver extends Participant {
  solve(task: Task): Promise<Submission>;
}

export type { Participant, Submission, Task };
