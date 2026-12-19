import {
  FolderTriggers,
  HeldTriggers,
  WORKFLOW_AVAILABILITY,
  TriggerIndex,
  WorkflowAdmission,
  WorkflowDefinitions,
  WorkflowManualRuns,
  WorkflowTriggers,
  WorkflowValidator,
  Activations,
  ScheduleFiring,
  ScheduleTriggers,
} from '@application/workflow';
import type {
  DefinitionChange,
  ScheduleMiss,
  ScheduleView,
  WorkflowTrailEntry,
} from '@application/workflow';
import { cronerNextFire } from '@adapter/outbound/workflow/croner-next-fire';
import { InMemoryWorkflowSchedules } from '../fakes/in-memory-workflow-schedules';
import type { WebhookAllowlistSource, WorkflowMail } from '@application/workflow';
import type { FolderChange, FolderWatcher, WorkflowInstallation } from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { ALL_CAPABILITIES } from '../builders/session.builder';
import { WORKFLOW_NOW, WORKFLOW_OWNER } from '../builders/workflow.builder';
import { FixedClock } from '../fakes/fixed-clock';
import { InMemoryWorkflowRepository } from '../fakes/in-memory-workflow.repository';
import { InMemoryWorkflowRunRepository } from '../fakes/in-memory-workflow-run.repository';
import { CEILINGS, HOME } from './workflows';

/** A scheduler a test fires by hand. */
export class ManualScheduler {
  private tasks: { at: number; task: () => void; cancelled: boolean }[] = [];
  now = 0;

  after(delayMs: number, task: () => void): () => void {
    const entry = { at: this.now + delayMs, task, cancelled: false };
    this.tasks.push(entry);
    return () => {
      entry.cancelled = true;
    };
  }

  /** Moves the clock by [ms], running what fell due. */
  advance(ms: number): void {
    this.now += ms;
    const due = this.tasks.filter((entry) => entry.at <= this.now && !entry.cancelled);
    this.tasks = this.tasks.filter((entry) => !due.includes(entry));
    for (const entry of due) {
      entry.task();
    }
  }
}

/** A watcher a test drives: it says what changed, or that the folder went away. */
export class FakeFolderWatcher implements FolderWatcher {
  readonly open = new Map<
    string,
    { changes: (changes: readonly FolderChange[]) => void; lost: () => void }
  >();
  closed = 0;
  started = 0;

  watch(folder: string, onChanges: (changes: readonly FolderChange[]) => void, onLost: () => void) {
    this.started += 1;
    this.open.set(folder, { changes: onChanges, lost: onLost });
    return {
      close: () => {
        this.closed += 1;
        this.open.delete(folder);
      },
    };
  }

  change(folder: string, ...changes: FolderChange[]): void {
    this.open.get(folder)?.changes(changes);
  }

  lose(folder: string): void {
    this.open.get(folder)?.lost();
  }
}

export class Counter {
  private n = 0;
  next(): string {
    this.n += 1;
    return `id-${String(this.n).padStart(4, '0')}`;
  }
}

/** Every piece of the triggers, over memory — what a test of F3 drives. */
export function triggerHarness(
  options: {
    maxWatchers?: number;
    heldMax?: number;
    heldTtlMs?: number;
    ceilings?: typeof CEILINGS;
    /** The mail of the installation, for a workflow that sends one (plan 37). */
    mail?: WorkflowMail;
    /** The `webhooks:` section, for a workflow that calls one (plan 37, F2). */
    webhooks?: WebhookAllowlistSource;
    /** The cadence of the job of the schedules (plan 37, F3) — 30 s unless said. */
    tickMs?: number;
  } = {},
) {
  const ceilings = options.ceilings ?? CEILINGS;
  const clock = new FixedClock(WORKFLOW_NOW);
  const ids = new Counter();
  const workflows = new InMemoryWorkflowRepository();
  const runs = new InMemoryWorkflowRunRepository();
  const matcher = new Re2PatternMatcher();
  const installation: WorkflowInstallation = {
    engines: () => new Map([['claude', ALL_CAPABILITIES]]),
    defaultEngine: () => 'claude',
    ceilings,
    home: HOME,
    availability: () => WORKFLOW_AVAILABILITY,
    matcher,
  };
  const discarded: { workflowId: string; eventId: string; reason: string }[] = [];
  const lost: { userId: string; workflowId: string; folder: string }[] = [];
  const index = new TriggerIndex(workflows, installation);
  const admitted: string[] = [];
  const admission = new WorkflowAdmission(
    workflows,
    runs,
    ids,
    clock,
    ceilings,
    { max: options.heldMax ?? 20, ttlMs: options.heldTtlMs ?? 86_400_000 },
    {
      discarded: (workflowId, eventId, reason) => discarded.push({ workflowId, eventId, reason }),
      admitted: (_workflowId, runId) => admitted.push(runId),
    },
  );
  const triggers = new WorkflowTriggers(index, admission, matcher);
  const held = new HeldTriggers(workflows, index, admission, clock);
  const scheduler = new ManualScheduler();
  const watcher = new FakeFolderWatcher();
  const folders = new FolderTriggers(
    index,
    watcher,
    triggers,
    scheduler,
    ids,
    { watchLost: (userId, workflowId, folder) => lost.push({ userId, workflowId, folder }) },
    options.maxWatchers ?? 20,
  );
  const validator = new WorkflowValidator(
    new YamlWorkflowSourceReader(),
    new AjvWorkflowSchema(),
    installation,
    {
      allowed: () => Promise.resolve(true),
    },
    options.mail ?? null,
    options.webhooks ?? null,
  );
  // Plan 37, F3: the schedules — the zone of the server a test may move, what they told and wrote.
  const schedules = new InMemoryWorkflowSchedules();
  const zone = { value: 'UTC' };
  const changes: {
    userId: string;
    workflowId: string | null;
    change: DefinitionChange;
    version: number | null;
    schedule?: ScheduleView;
  }[] = [];
  const recordChange = {
    changed: (
      userId: string,
      workflowId: string | null,
      change: DefinitionChange,
      version: number | null,
      schedule?: ScheduleView,
    ) => {
      changes.push({ userId, workflowId, change, version, ...(schedule ? { schedule } : {}) });
    },
  };
  const missed: { userId: string; workflowId: string; workflow: string; miss: ScheduleMiss }[] = [];
  const trail: WorkflowTrailEntry[] = [];
  const scheduleTriggers = new ScheduleTriggers(
    index,
    schedules,
    { next: cronerNextFire, serverZone: () => zone.value },
    clock,
    workflows,
    recordChange,
  );
  const tick = { ms: options.tickMs ?? 30_000 };
  const firing = new ScheduleFiring({
    schedules,
    runs,
    index,
    triggers,
    workflows,
    next: cronerNextFire,
    clock,
    notices: {
      scheduleMissed: (userId, workflowId, workflow, miss) =>
        missed.push({ userId, workflowId, workflow, miss }),
    },
    trail: {
      record: (entry) => {
        trail.push(entry);
        return Promise.resolve();
      },
    },
    changes: recordChange,
    tickMs: () => tick.ms,
  });
  const definitions = new WorkflowDefinitions(
    workflows,
    validator,
    ids,
    clock,
    new Activations(index, [folders, scheduleTriggers]),
    held,
  );
  const manual = new WorkflowManualRuns(workflows, index, admission, ids, clock);

  /** A workflow of [text], created and turned on. */
  async function active(text: string, userId = WORKFLOW_OWNER): Promise<string> {
    const workflow = await definitions.create(userId, text);
    await definitions.activate(workflow.id, userId, 1, workflow.latest.contentHash);
    return workflow.id;
  }

  return {
    installation,
    ids,
    clock,
    workflows,
    runs,
    index,
    admission,
    triggers,
    held,
    folders,
    watcher,
    scheduler,
    definitions,
    validator,
    manual,
    discarded,
    lost,
    active,
    schedules,
    zone,
    changes,
    missed,
    trail,
    scheduleTriggers,
    firing,
    tick,
  };
}

/** A workflow text with [head] as its trigger and a notice as its one step. */
export function triggered(head: string, extra = '', name = 'W'): string {
  return `format: remote-claude/workflow@1\nname: ${name}\n${head}\n${extra}\nsteps:\n  tell: { action: notify, message: m }\n`;
}
