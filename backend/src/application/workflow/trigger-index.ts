import { buildDefinition } from '@domain/workflow';
import type { WorkflowDefinition } from '@domain/workflow';
import type { ActiveWorkflow, WorkflowRepository } from './ports/workflow.repository';
import type { WorkflowInstallation } from './ports/workflow-installation.port';

/** A workflow that is on, as the triggers read it: its owner, the version that runs and what it says. */
export interface IndexedWorkflow {
  readonly workflowId: string;
  readonly userId: string;
  readonly name: string;
  readonly versionId: string;
  readonly version: number;
  readonly definition: WorkflowDefinition;
  /** The language of the activation in force (plan 37, D-28) — `null` when none was said. */
  readonly locale?: string | null;
}

/**
 * The workflows that are on, by the `on` of their trigger (plan 32, B-17) — in memory, built at boot
 * from the active versions and kept as they are turned on, off or deleted, with no restart (S-76). A
 * version that no longer passes the validation is not in it (S-75).
 */
export class TriggerIndex {
  private readonly byId = new Map<string, IndexedWorkflow>();

  constructor(
    private readonly workflows: WorkflowRepository,
    private readonly installation: WorkflowInstallation,
  ) {}

  async load(): Promise<void> {
    this.byId.clear();
    for (const active of await this.workflows.activeWorkflows()) {
      this.put(active);
    }
  }

  async changed(workflowId: string): Promise<void> {
    this.byId.delete(workflowId);
    const active = await this.workflows.activeWorkflow(workflowId);
    if (active !== null) {
      this.put(active);
    }
  }

  /** The workflows a fact of [on] may start. */
  entriesFor(on: string): readonly IndexedWorkflow[] {
    return [...this.byId.values()].filter((entry) => entry.definition.trigger.on === on);
  }

  entry(workflowId: string): IndexedWorkflow | null {
    return this.byId.get(workflowId) ?? null;
  }

  /** The active workflow of [userId] called [name] — what a `workflow.run` step names (B-28). */
  named(userId: string, name: string): IndexedWorkflow | null {
    return (
      [...this.byId.values()].find((entry) => entry.userId === userId && entry.name === name) ??
      null
    );
  }

  private put(active: ActiveWorkflow): void {
    const parsed = active.version.parsed;
    if (!active.version.valid || parsed === null) {
      return;
    }
    const { definition } = buildDefinition(parsed, {
      home: this.installation.home,
      ceilings: this.installation.ceilings,
    });
    this.byId.set(active.id, {
      workflowId: active.id,
      userId: active.userId,
      name: active.name,
      versionId: active.version.id,
      locale: active.locale ?? null,
      version: active.version.number,
      definition,
    });
  }
}
