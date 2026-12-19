import type {
  ActivationPeriod,
  ActivationRecord,
  ActiveWorkflow,
  HeldTrigger,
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
  readonly template?: string | null;
  versions: StoredVersion[];
  active: ActivationRecord | null;
  last: ActivationRecord | null;
  deleted: boolean;
  readonly createdAt: Date;
  updatedAt: Date;
}

/** The workflows in memory — the use cases' tests, without a database. */
export class InMemoryWorkflowRepository implements WorkflowRepository {
  readonly entries = new Map<string, Entry>();
  readonly settings = new Map<string, boolean>();
  /** Every time a version was on, oldest first (plan 42, B-08). */
  readonly periods = new Map<
    string,
    { -readonly [K in keyof ActivationPeriod]: ActivationPeriod[K] }[]
  >();
  held = 0;

  create(
    workflow: { id: string; userId: string; name: string; template?: string | null },
    version: NewVersion,
  ): Promise<StoredWorkflow> {
    this.entries.set(workflow.id, {
      ...workflow,
      versions: [{ ...version, workflowId: workflow.id, number: 1 }],
      active: null,
      last: null,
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

  findTemplate(userId: string, template: string): Promise<StoredWorkflow | null> {
    const entry = [...this.entries.values()].find(
      (candidate) =>
        candidate.userId === userId && candidate.template === template && !candidate.deleted,
    );
    return Promise.resolve(entry === undefined ? null : this.view(entry.id));
  }

  list(userId: string): Promise<readonly WorkflowListing[]> {
    return Promise.resolve(
      [...this.entries.values()]
        .filter((entry) => entry.userId === userId && !entry.deleted && entry.template == null)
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

  /** The runs each version had, by workflow — what a test sets (plan 36, S-91). */
  readonly runCounts = new Map<string, ReadonlyMap<number, number>>();

  runsByVersion(workflowId: string): Promise<ReadonlyMap<number, number>> {
    return Promise.resolve(this.runCounts.get(workflowId) ?? new Map());
  }

  version(workflowId: string, number: number): Promise<StoredVersion | null> {
    return Promise.resolve(
      this.entries.get(workflowId)?.versions.find((version) => version.number === number) ?? null,
    );
  }

  versionById(versionId: string): Promise<StoredVersion | null> {
    for (const entry of this.entries.values()) {
      const found = entry.versions.find((version) => version.id === versionId);
      if (found !== undefined) {
        return Promise.resolve(found);
      }
    }
    return Promise.resolve(null);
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
    const entry = this.entries.get(workflowId) as Entry;
    entry.active = {
      version: activation.version,
      contentHash: activation.contentHash,
      activatedAt: activation.activatedAt,
      activatedBy: activation.activatedBy,
      ...(activation.locale === undefined ? {} : { locale: activation.locale }),
    };
    entry.last = entry.active;
    const periods = this.periods.get(workflowId) ?? [];
    this.close(periods, activation.activatedAt, 'replaced');
    periods.push({
      version: activation.version,
      activatedAt: activation.activatedAt,
      deactivatedAt: null,
      reason: null,
    });
    this.periods.set(workflowId, periods);
    return Promise.resolve();
  }

  deactivate(workflowId: string, at: Date, _by: string, reason: string): Promise<boolean> {
    const entry = this.entries.get(workflowId) as Entry;
    const was = entry.active !== null;
    entry.active = null;
    this.close(this.periods.get(workflowId) ?? [], at, reason);
    return Promise.resolve(was);
  }

  activations(workflowId: string): Promise<readonly ActivationPeriod[]> {
    return Promise.resolve([...(this.periods.get(workflowId) ?? [])].reverse());
  }

  private close(
    periods: { deactivatedAt: Date | null; reason: string | null }[],
    at: Date,
    reason: string,
  ): void {
    for (const period of periods) {
      if (period.deactivatedAt === null) {
        period.deactivatedAt = at;
        period.reason = reason;
      }
    }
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

  heldCount(userId: string): Promise<number> {
    return Promise.resolve(
      this.held + this.heldTriggers.filter((held) => held.userId === userId).length,
    );
  }

  readonly heldTriggers: HeldTrigger[] = [];

  activeWorkflows(): Promise<readonly ActiveWorkflow[]> {
    return Promise.resolve(
      [...this.entries.keys()].flatMap((id) => {
        const active = this.activeOf(id);
        return active === null ? [] : [active];
      }),
    );
  }

  activeWorkflow(workflowId: string): Promise<ActiveWorkflow | null> {
    return Promise.resolve(this.activeOf(workflowId));
  }

  hold(trigger: HeldTrigger): Promise<'held' | 'duplicate'> {
    if (
      this.heldTriggers.some(
        (held) => held.workflowId === trigger.workflowId && held.eventId === trigger.eventId,
      )
    ) {
      return Promise.resolve('duplicate');
    }
    this.heldTriggers.push(trigger);
    return Promise.resolve('held');
  }

  heldCountOf(workflowId: string): Promise<number> {
    return Promise.resolve(
      this.heldTriggers.filter((held) => held.workflowId === workflowId).length,
    );
  }

  heldOf(userId: string): Promise<readonly HeldTrigger[]> {
    return Promise.resolve(this.heldTriggers.filter((held) => held.userId === userId));
  }

  releaseHeld(id: string): Promise<boolean> {
    const index = this.heldTriggers.findIndex((held) => held.id === id);
    if (index < 0) {
      return Promise.resolve(false);
    }
    this.heldTriggers.splice(index, 1);
    return Promise.resolve(true);
  }

  dropHeldOf(workflowId: string): Promise<number> {
    const before = this.heldTriggers.length;
    this.heldTriggers.splice(
      0,
      before,
      ...this.heldTriggers.filter((held) => held.workflowId !== workflowId),
    );
    return Promise.resolve(before - this.heldTriggers.length);
  }

  dropExpiredHeld(now: Date): Promise<number> {
    const before = this.heldTriggers.length;
    this.heldTriggers.splice(
      0,
      before,
      ...this.heldTriggers.filter((held) => held.expiresAt >= now),
    );
    return Promise.resolve(before - this.heldTriggers.length);
  }

  private activeOf(workflowId: string): ActiveWorkflow | null {
    const entry = this.entries.get(workflowId);
    const version = entry?.versions.find((candidate) => candidate.number === entry.active?.version);
    if (entry === undefined || entry.deleted || version === undefined) {
      return null;
    }
    return {
      id: entry.id,
      userId: entry.userId,
      name: entry.name,
      version,
      locale: entry.active?.locale ?? null,
    };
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
      lastActivation: entry.last,
    };
  }
}
