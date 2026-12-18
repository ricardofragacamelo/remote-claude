import {
  DeliveryLedger,
  EmailSendAction,
  WebhookCallAction,
  WorkflowActionRegistry,
  WorkflowBootRecovery,
  WorkflowRunExecutor,
  WorkflowRunRemediations,
  WORKFLOW_REMEDIATIONS,
} from '@application/workflow';
import type { RunMarkdown, StoredRun, WorkflowTrailEntry } from '@application/workflow';
import { DocumentTranslator } from '@shared/i18n/document-translator';
import { InMemoryWorkflowDeliveries } from '../fakes/in-memory-mail';
import { SequentialIds } from '../fakes/sequential-ids';
import { WORKFLOW_OWNER } from '../builders/workflow.builder';
import {
  ClockScheduler,
  FakeRunSessions,
  RecordedRunEvents,
  ScriptedAction,
  settle,
} from './engine-harness';
import { FakeWorkflowMail } from './fake-workflow-mail';
import { FakeWebhookAllowlist, FakeWebhookCaller } from './fake-webhooks';
import { triggerHarness } from './trigger-harness';
import { CEILINGS } from './workflows';

/**
 * The engine with the real `email.send` (plan 37, B-06) and `webhook.call` (F2): the mail, the
 * webhooks and the deliveries over memory, a scripted `notify` for the steps around them, the
 * remediations of the installation and the boot recovery. `restart()` is a new process over the same
 * memory: a new executor, a new ledger, another instance — what a crash and a boot leave.
 */
export function mailHarness() {
  const mail = new FakeWorkflowMail();
  const webhooks = new FakeWebhookAllowlist();
  const caller = new FakeWebhookCaller();
  const base = triggerHarness({ mail, webhooks });
  const scheduler = new ClockScheduler(base.clock);
  const deliveries = new InMemoryWorkflowDeliveries();
  const trail: WorkflowTrailEntry[] = [];
  const record = { record: (entry: WorkflowTrailEntry) => Promise.resolve(void trail.push(entry)) };
  const reports = { of: () => Promise.resolve('# Run report') } as unknown as RunMarkdown;
  let process = 0;

  function boot() {
    process += 1;
    const notify = new ScriptedAction('notify');
    const events = new RecordedRunEvents();
    const ledger = new DeliveryLedger({
      store: deliveries,
      ids: new SequentialIds(`01JDELIVERY${String(process)}`),
      now: () => base.clock.now(),
      sleep: (ms) => scheduler.advance(ms),
      instance: `process-${String(process)}`,
      random: () => 0.5,
    });
    const email = new EmailSendAction({
      mail,
      ledger,
      runs: reports,
      text: new DocumentTranslator(),
      trail: record,
      clock: base.clock,
    });
    const webhook = new WebhookCallAction({
      caller,
      allowlist: webhooks,
      ledger,
      trail: record,
      clock: base.clock,
    });
    const registry = new WorkflowActionRegistry([notify, email, webhook]);
    const executor = new WorkflowRunExecutor(
      base.runs,
      base.workflows,
      registry,
      base.installation,
      new FakeRunSessions(),
      events,
      base.clock,
      scheduler,
      WORKFLOW_REMEDIATIONS,
    );
    const remediations = new WorkflowRunRemediations(
      base.runs,
      executor,
      base.ids,
      base.clock,
      CEILINGS,
      record,
    );
    const recovery = new WorkflowBootRecovery(base.runs, executor, base.clock);
    return { notify, events, email, webhook, executor, remediations, recovery };
  }

  let current = boot();

  /** A workflow of [text] turned on and run by hand, taken as far as it goes. */
  async function run(text: string): Promise<string> {
    const workflowId = await base.active(text);
    const started = await base.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web', 'pt-BR');
    const runId = started.runId as string;
    await current.executor.advance(runId);
    await settle();
    return runId;
  }

  async function read(runId: string): Promise<StoredRun> {
    return (await base.runs.read(runId, null)) as StoredRun;
  }

  return {
    ...base,
    mail,
    webhooks,
    caller,
    deliveries,
    trail,
    scheduler,
    run,
    read,
    get engine() {
      return current;
    },
    /** A new process over the same memory, as after a crash. */
    restart() {
      current = boot();
      return current;
    },
  };
}
