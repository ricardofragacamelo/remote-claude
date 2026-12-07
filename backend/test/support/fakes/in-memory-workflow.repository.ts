import type {
  ActivationRecord,
  NewVersion,
  RemovalOutcome,
  SaveOutcome,
  StoredVersion,
  StoredWorkflow,
  WorkflowListing,
  WorkflowRepository,
} from '@application/workflow';

interface Entry {
  readonly id: string;
  readonly userId: string;
  name: string;
  versions: StoredVersion[];
  active: ActivationRecord | null;
  deleted: boolean;
  readonly createdAt: Date;
  updatedAt: Date;
}

/** The workflows in memory — the use cases' tests, without a database. */
export class InMemoryWorkflowRepository implements WorkflowRepository {
  readonly entries = new Map<string, Entry>();
  readonly settings = new Map<string, boolean>();
  held = 0;

  create(
    workflow: { id: string; userId: string; name: string },
    version: NewVersion,
  ): Promise<StoredWorkflow> {
    this.entries.set(workflow.id, {
      ...workflow,
      versions: [{ ...version, workflowId: workflow.id, number: 1 }],
      active: null,
      deleted: false,
      createdAt: version.createdAt,
      updatedAt: version.createdAt,
    });
    return Promise.resolve(this.view(workflow.id));
  }

  find(workflowId: string, userId: string): Promise<StoredWorkflow | null> {
    const entry = this.entries.get(workflowId);
    return Promise.resolve(
      entry === undefined || entry.userId !== userId || entry.deleted
        ? null
        : this.view(workflowId),
    );
  }

  list(userId: string): Promise<readonly WorkflowListing[]> {
    return Promise.resolve(
      [...this.entries.values()]
        .filter((entry) => entry.userId === userId && !entry.deleted)
        .map((entry) => ({
          id: entry.id,
          name: entry.name,
          latest: entry.versions.at(-1) as StoredVersion,
          active:
            entry.versions.find((version) => version.number === entry.active?.version) ?? null,
          lastRun: null,
          updatedAt: entry.updatedAt,
        })),
    );
  }

  versions(workflowId: string): Promise<readonly StoredVersion[]> {
    return Promise.resolve([...(this.entries.get(workflowId)?.versions ?? [])].reverse());
  }

  version(workflowId: string, number: number): Promise<StoredVersion | null> {
    return Promise.resolve(
      this.entries.get(workflowId)?.versions.find((version) => version.number === number) ?? null,
    );
  }

  saveVersion(
    workflowId: string,
    expected: number | null,
    name: string,
    version: NewVersion,
  ): Promise<SaveOutcome> {
    const entry = this.entries.get(workflowId) as Entry;
    const latest = entry.versions.at(-1) as StoredVersion;
    if (expected !== null && latest.number !== expected) {
      return Promise.resolve({ kind: 'stale', current: latest });
    }
    if (latest.contentHash === version.contentHash) {
      return Promise.resolve({ kind: 'unchanged', workflow: this.view(workflowId) });
    }
    entry.versions.push({ ...version, workflowId, number: latest.number + 1 });
    entry.name = name;
    entry.updatedAt = version.createdAt;
    return Promise.resolve({ kind: 'created', workflow: this.view(workflowId) });
  }

  activate(workflowId: string, activation: { id: string } & ActivationRecord): Promise<void> {
    (this.entries.get(workflowId) as Entry).active = {
      version: activation.version,
      contentHash: activation.contentHash,
      activatedAt: activation.activatedAt,
      activatedBy: activation.activatedBy,
    };
    return Promise.resolve();
  }

  deactivate(workflowId: string): Promise<boolean> {
    const entry = this.entries.get(workflowId) as Entry;
    const was = entry.active !== null;
    entry.active = null;
    return Promise.resolve(was);
  }

  remove(workflowId: string): Promise<RemovalOutcome> {
    (this.entries.get(workflowId) as Entry).deleted = true;
    return Promise.resolve('hidden');
  }

  paused(userId: string): Promise<boolean> {
    return Promise.resolve(this.settings.get(userId) ?? false);
  }

  setPaused(userId: string, paused: boolean): Promise<void> {
    this.settings.set(userId, paused);
    return Promise.resolve();
  }

  heldCount(): Promise<number> {
    return Promise.resolve(this.held);
  }

  private view(workflowId: string): StoredWorkflow {
    const entry = this.entries.get(workflowId) as Entry;
    return {
      id: entry.id,
      userId: entry.userId,
      name: entry.name,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      latest: entry.versions.at(-1) as StoredVersion,
      active: entry.active,
    };
  }
}
