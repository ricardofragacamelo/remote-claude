import type { EngineCapabilities } from '@domain/engine';
import type { PatternMatcher, WorkflowAvailability, WorkflowCeilings } from '@domain/workflow';

/** What a workflow is checked against in this installation (plan 32, B-09, B-10). */
export interface WorkflowInstallation {
  /** The engines registered here, by id, with what each can do. */
  engines(): ReadonlyMap<string, EngineCapabilities>;
  /** The engine a session opens on when the workflow names none. */
  defaultEngine(): string;
  /** The ceilings of the installation (`RC_WORKFLOW_*`). */
  readonly ceilings: WorkflowCeilings;
  /** The home of the user the backend runs as — what `~` means. */
  readonly home: string;
  /** The actions and triggers with an executor here, and the plans whose fields it reads. */
  availability(): WorkflowAvailability;
  readonly matcher: PatternMatcher;
}
