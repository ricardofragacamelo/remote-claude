import { posix } from 'node:path';

import type { Scheduler } from '@application/shared';
import type { CancelScheduled } from '@application/shared';
import type { IdGenerator } from '@domain/shared';
import { parseDuration, WorkflowWatchLimitError } from '@domain/workflow';
import type { WorkflowTrigger } from '@domain/workflow';
import type { FolderChange, FolderWatch, FolderWatcher } from './ports/folder-watcher.port';
import type { WorkflowActivations, WorkflowNotices } from './ports/workflow-activations.port';
import type { IndexedWorkflow, TriggerIndex } from './trigger-index';
import type { WorkflowTriggers } from './workflow-triggers';

/** The window a folder's changes are gathered in when the workflow does not say (D-09). */
export const DEFAULT_DEBOUNCE_MS = 5_000;

/** The most paths one fact of a folder carries; past it, the first ones and `truncated` (S-246). */
export const MAX_CHANGES = 1_000;

/** One folder being watched for one workflow, and what it gathered since the last fact. */
interface Watched {
  readonly entry: IndexedWorkflow;
  readonly folder: string;
  watch: FolderWatch | null;
  readonly gathered: Map<string, FolderChange['change']>;
  flush: CancelScheduled | null;
}

/**
 * The trigger `files.changed` (plan 32, B-48, D-09): one watch per workflow that is on, started and
 * stopped as it is turned on, off or deleted — and again at boot —, alive with no connection open
 * (S-251). A burst of changes becomes **one** fact after the debounce (S-245), with at most
 * {@link MAX_CHANGES} paths. A folder that goes away tells the owner and is watched again when it
 * comes back (S-247). Past the ceiling of the installation, an activation is refused (S-248).
 */
export class FolderTriggers implements WorkflowActivations {
  private readonly watched = new Map<string, Watched>();

  constructor(
    private readonly index: TriggerIndex,
    private readonly watcher: FolderWatcher,
    private readonly triggers: WorkflowTriggers,
    private readonly scheduler: Scheduler,
    private readonly ids: IdGenerator,
    private readonly notices: WorkflowNotices,
    private readonly maxWatchers: number,
  ) {}

  admit(workflowId: string, trigger: WorkflowTrigger): void {
    if (
      trigger.on === 'files.changed' &&
      !this.watched.has(workflowId) &&
      this.watched.size >= this.maxWatchers
    ) {
      throw new WorkflowWatchLimitError(this.maxWatchers);
    }
  }

  async changed(workflowId: string): Promise<void> {
    this.stop(workflowId);
    const entry = this.index.entry(workflowId);
    if (entry?.definition.trigger.on === 'files.changed') {
      this.start(entry);
    }
    return Promise.resolve();
  }

  /** Watches every folder of the workflows that are on — at boot. */
  startAll(): void {
    for (const entry of this.index.entriesFor('files.changed')) {
      if (!this.watched.has(entry.workflowId)) {
        this.start(entry);
      }
    }
  }

  /** Watches again every folder that went away — the sweep (S-247). */
  rearm(): number {
    let rearmed = 0;
    for (const watched of this.watched.values()) {
      if (watched.watch === null) {
        watched.watch = this.open(watched);
        rearmed += 1;
      }
    }
    return rearmed;
  }

  /** How many folders are being watched. */
  get count(): number {
    return this.watched.size;
  }

  private start(entry: IndexedWorkflow): void {
    const watched: Watched = {
      entry,
      folder: String(entry.definition.trigger.fields['workspace']),
      watch: null,
      gathered: new Map(),
      flush: null,
    };
    this.watched.set(entry.workflowId, watched);
    watched.watch = this.open(watched);
  }

  private open(watched: Watched): FolderWatch {
    return this.watcher.watch(
      watched.folder,
      (changes) => {
        this.gather(watched, changes);
      },
      () => {
        this.lost(watched);
      },
    );
  }

  private stop(workflowId: string): void {
    const watched = this.watched.get(workflowId);
    if (watched !== undefined) {
      watched.watch?.close();
      watched.flush?.();
      this.watched.delete(workflowId);
    }
  }

  private gather(watched: Watched, changes: readonly FolderChange[]): void {
    const globs = watched.entry.definition.trigger.fields['paths'];
    const wanted = Array.isArray(globs) ? globs.map(String) : null;
    for (const change of changes) {
      if (wanted === null || wanted.some((glob) => posix.matchesGlob(change.path, glob))) {
        watched.gathered.set(change.path, change.change);
      }
    }
    if (watched.gathered.size > 0 && watched.flush === null) {
      const debounce = watched.entry.definition.trigger.fields['debounce'];
      const delay =
        typeof debounce === 'string'
          ? (parseDuration(debounce) ?? DEFAULT_DEBOUNCE_MS)
          : DEFAULT_DEBOUNCE_MS;
      watched.flush = this.scheduler.after(delay, () => {
        void this.emit(watched);
      });
    }
  }

  private async emit(watched: Watched): Promise<void> {
    watched.flush = null;
    const all = [...watched.gathered].map(([path, change]) => ({ path, change }));
    watched.gathered.clear();
    await this.triggers.onFact({
      on: 'files.changed',
      eventId: this.ids.next(),
      userId: watched.entry.userId,
      depth: 0,
      workflowId: watched.entry.workflowId,
      data: {
        workspace: watched.folder,
        changes: all.slice(0, MAX_CHANGES),
        truncated: all.length > MAX_CHANGES,
      },
    });
  }

  private lost(watched: Watched): void {
    watched.watch?.close();
    watched.watch = null;
    this.notices.watchLost(watched.entry.userId, watched.entry.workflowId, watched.folder);
  }
}

/** Several listeners of the activations, heard in order: the index first, then what reads it. */
export class Activations implements WorkflowActivations {
  constructor(
    private readonly index: TriggerIndex,
    private readonly others: readonly WorkflowActivations[],
  ) {}

  admit(workflowId: string, trigger: WorkflowTrigger): void {
    for (const other of this.others) {
      other.admit(workflowId, trigger);
    }
  }

  async changed(workflowId: string): Promise<void> {
    await this.index.changed(workflowId);
    for (const other of this.others) {
      await other.changed(workflowId);
    }
  }
}
