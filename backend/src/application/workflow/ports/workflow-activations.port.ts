import type { WorkflowTrigger } from '@domain/workflow';
import type { ScheduleMiss, ScheduleView } from './workflow-schedules.port';

/**
 * What hears of a workflow turned on, off or deleted (plan 32, B-17, B-48) — the index of the
 * triggers, the watched folders —, and may refuse an activation before it is written.
 */
export interface WorkflowActivations {
  /**
   * Refuses, by a domain error, an activation the installation cannot take — a folder over the
   * ceiling of watchers (S-248). Nothing is written yet.
   */
  admit(workflowId: string, trigger: WorkflowTrigger): void;
  /** The workflow changed: turned on, off, or deleted. */
  changed(workflowId: string): Promise<void>;
}

/** Where a run that could not be admitted is said — counted and logged, never silent (B-18). */
export interface AdmissionObserver {
  discarded(workflowId: string, eventId: string, reason: string): void;
  /** A run was created in `queued` — the executor takes it from there (B-19). */
  admitted(workflowId: string, runId: string): void;
}

/** What the owner of a workflow is told outside a run (plan 32, B-48). */
export interface WorkflowNotices {
  /** The folder a `files.changed` watches went away; it is watched again when it comes back (S-247). */
  watchLost(userId: string, workflowId: string, folder: string): void;
}

/** What changed in a workflow of a user (plan 32, B-30): what a watch of every run of theirs hears. */
export const DEFINITION_CHANGES = [
  'saved',
  'activated',
  'deactivated',
  'deleted',
  'paused',
  'resumed',
  // Plan 37, B-14: a `schedule` was written, fired or missed a time — with the block as it is now.
  'rescheduled',
] as const;

export type DefinitionChange = (typeof DEFINITION_CHANGES)[number];

/** Where a change of a workflow is said — the screens watching every run hear it. */
export interface WorkflowChanges {
  /**
   * @param workflowId `null` for the global switch, which is every workflow's
   * @param version the version saved or activated — `null` when the change names none
   * @param schedule the schedule after a `rescheduled` (plan 37, B-14) — absent for every other
   */
  changed(
    userId: string,
    workflowId: string | null,
    change: DefinitionChange,
    version: number | null,
    schedule?: ScheduleView,
  ): void;
}

/** What the owner of a scheduled workflow is told of a time that did not fire (plan 37, B-13). */
export interface ScheduleNotices {
  /** In the centre, at low priority and with no push (S-85). */
  scheduleMissed(userId: string, workflowId: string, workflow: string, miss: ScheduleMiss): void;
}
