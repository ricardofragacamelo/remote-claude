import { overlayRun, WorkflowRunNotFoundError } from '@domain/workflow';
import type { RunOverlay, RunTrace } from '@domain/workflow';
import type { WorkflowRepository } from './ports/workflow.repository';
import type { StoredRun, WorkflowRunRepository } from './ports/workflow-run.repository';
import type { WorkflowValidator } from './validate-workflow';
import type { WorkflowGraphs, WorkflowGraphView } from './workflow-graphs';

/** A run drawn on the flow of the version it ran (plan 36, B-22). */
export interface RunGraph {
  readonly runId: string;
  readonly workflowId: string | null;
  readonly version: number;
  readonly versions: readonly number[];
  readonly imported: boolean;
  readonly graph: WorkflowGraphView;
  readonly overlay: RunOverlay;
  readonly items: readonly {
    readonly loop: string;
    readonly index: number;
    readonly label: string | null;
    readonly status: string;
  }[];
}

/** What a drawing of a run tells the log (plan 36, B-22): ids, state and sizes — never a value. */
export interface RunGraphObserver {
  overlaid(drawn: {
    readonly runId: string;
    readonly version: number;
    readonly status: string;
    readonly item: number | null;
    readonly nodes: number;
    readonly executions: number;
  }): void;
}

/** The runs that ended: no step of theirs is where the run is any more. */
const FINISHED = new Set(['succeeded', 'failed', 'stopped', 'interrupted']);

function errorOf(entry: StoredRun['steps'][number]): RunTrace['entries'][number]['openError'] {
  const error = entry.error;
  if (error === null || error['open'] !== true) {
    return null;
  }
  const offered = error['remediations'];
  return {
    remediations: Array.isArray(offered) ? offered.map(String) : [],
  };
}

/** The record of a run as far as the drawing needs it. */
function traceOf(run: StoredRun): RunTrace {
  const position = run.position;
  const step = position === null ? undefined : position['step'];
  const item = position === null ? undefined : position['item'];
  return {
    finished: FINISHED.has(run.status),
    succeeded: run.status === 'succeeded',
    position:
      typeof step === 'string' ? { step, item: typeof item === 'number' ? item : null } : null,
    entries: run.steps.map((entry) => ({
      seq: entry.seq,
      step: entry.step,
      item: entry.item?.index ?? null,
      status: entry.status,
      waitingFor: entry.waitingFor,
      openError: errorOf(entry),
    })),
    items: run.items.map((each) => ({
      loop: each.loop,
      index: each.index,
      label: each.label,
      status: each.status,
    })),
  };
}

/**
 * The graph of a run (plan 36, B-22; D-14): the version it runs in — the newer one after an
 * `editAndResume` (S-112), the loose version of an imported run (S-130) — drawn, with the state of
 * each node for the batch asked or the current one. Only the caller's: somebody else's is `404`, as
 * one that does not exist (S-113).
 */
export class WorkflowRunGraphs {
  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly workflows: WorkflowRepository,
    private readonly validator: WorkflowValidator,
    private readonly graphs: WorkflowGraphs,
    private readonly observer: RunGraphObserver,
  ) {}

  /** @throws {WorkflowRunNotFoundError} none of the caller's, or its version does not read */
  async of(runId: string, userId: string, item: number | null): Promise<RunGraph> {
    const run = await this.runs.read(runId, userId);
    const version = run === null ? null : await this.workflows.versionById(run.versionId);
    const read = version === null ? null : this.validator.read(version.source);
    if (run === null || read === null) {
      throw new WorkflowRunNotFoundError(runId);
    }
    const graph = this.graphs.of({ ...read, issues: [] });
    const trace = traceOf(run);
    const overlay = overlayRun(graph, trace, item);
    this.observer.overlaid({
      runId: run.id,
      version: run.version,
      status: run.status,
      item: overlay.item,
      nodes: graph.nodes.length,
      executions: run.steps.length,
    });
    return {
      runId: run.id,
      workflowId: run.workflowId,
      version: run.version,
      versions: [run.version],
      imported: run.origin === 'imported',
      graph,
      overlay,
      items: trace.items,
    };
  }
}
