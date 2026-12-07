import type { EngineCapabilities } from '@domain/engine';
import type { EngineRegistry } from '@application/session';
import type { WorkflowInstallation } from '@application/workflow';
import type { PatternMatcher, WorkflowAvailability, WorkflowCeilings } from '@domain/workflow';

/**
 * What a workflow is checked against here (plan 32, B-09, B-10): the engines the session's registry
 * enables and what each can do, the ceilings of `RC_WORKFLOW_*`, and what this build runs.
 */
export class EngineRegistryWorkflowInstallation implements WorkflowInstallation {
  constructor(
    private readonly registry: EngineRegistry,
    readonly ceilings: WorkflowCeilings,
    readonly home: string,
    private readonly available: WorkflowAvailability,
    readonly matcher: PatternMatcher,
  ) {}

  engines(): ReadonlyMap<string, EngineCapabilities> {
    return new Map(this.registry.all.map((port) => [port.engine.value, port.capabilities]));
  }

  defaultEngine(): string {
    return this.registry.default.engine.value;
  }

  availability(): WorkflowAvailability {
    return this.available;
  }
}
