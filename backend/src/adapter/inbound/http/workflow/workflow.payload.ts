import type { ClaimingWorkflow, RunGraph } from '@application/workflow';
import type {
  WorkflowCheck,
  WorkflowDryRun,
  WorkflowDetailPayload,
  WorkflowGraph,
  WorkflowListPayload,
  WorkflowOutline,
  WorkflowRunGraph,
  WorkflowSummary,
  WorkflowVersion,
  WorkflowVersionHead,
  WorkflowVersionListPayload,
} from '@remote-claude/contracts';

import { outlineOf } from '@application/workflow';
import type { DryRunResult } from '@domain/workflow';
import type {
  LocatedIssue,
  ScheduleView,
  StoredVersion,
  ActivationRecord,
  StoredWorkflow,
  WorkflowCheckResult,
  WorkflowGraphView,
  WorkflowList,
} from '@application/workflow';

/** The `on` of the trigger a version says — what a list shows. */
function triggerOf(version: StoredVersion): string {
  const trigger = version.parsed?.['trigger'];
  const on =
    typeof trigger === 'object' && trigger !== null
      ? (trigger as Record<string, unknown>)['on']
      : undefined;
  return typeof on === 'string' ? on : '';
}

/** The issues of a check, as the contract says them — also a proposal's (plan 38). */
export function toIssuesPayload(found: readonly LocatedIssue[]): WorkflowCheck['errors'] {
  return found.map((issue) => ({ ...issue, params: { ...issue.params } }));
}

/** The outline as the contract says it (the `type` of an input is one the schema took). */
function outline(version: Pick<StoredVersion, 'valid' | 'parsed'>): WorkflowOutline | null {
  return outlineOf(version) as WorkflowOutline | null;
}

/** What a dry-run came to, as the contract says it (plan 36, B-20). */
export function toDryRunPayload(result: DryRunResult): WorkflowDryRun {
  return {
    status: result.status,
    path: result.path.map((step) => ({
      ...step,
      errors: step.errors.map((error) => ({ ...error, params: { ...error.params } })),
    })),
    pending:
      result.pending === null
        ? null
        : { ...result.pending, options: result.pending.options.map((option) => ({ ...option })) },
    end: result.end,
    reason: result.reason,
    edges: [...result.edges],
    batches: result.batches.map((batch) => ({ loop: batch.loop, labels: [...batch.labels] })),
  };
}

/** A graph placed, as the contract says it (plan 36, B-03). */
export function toGraphPayload(graph: WorkflowGraphView): WorkflowGraph {
  return {
    nodes: graph.nodes.map((node) => ({
      ...node,
      params: { ...node.params },
      capabilities: [...node.capabilities],
      position: { ...node.position },
      errors: toIssuesPayload(node.errors),
      lines: node.lines === null ? null : { ...node.lines },
    })),
    edges: graph.edges.map((edge) => ({ ...edge, points: edge.points.map((at) => ({ ...at })) })),
    groups: graph.groups.map((group) => ({ ...group, children: [...group.children] })),
    width: graph.width,
    height: graph.height,
    layoutDegraded: graph.layoutDegraded,
    collapsed: graph.collapsed,
    sketch: graph.sketch === true,
    direction: graph.direction,
    notes: graph.notes.map((note) => ({ ...note })),
  };
}

/** A run drawn on its flow, as the contract says it (plan 36, B-22). */
export function toRunGraphPayload(run: RunGraph): WorkflowRunGraph {
  return {
    runId: run.runId,
    workflowId: run.workflowId,
    version: run.version,
    versions: [...run.versions],
    imported: run.imported,
    graph: toGraphPayload(run.graph),
    states: run.overlay.states.map((state) => ({ ...state, seqs: [...state.seqs] })),
    edges: run.overlay.edges.map((edge) => ({ ...edge })),
    items: run.items.map((item) => ({
      ...item,
      status: item.status as WorkflowRunGraph['items'][number]['status'],
    })),
    item: run.overlay.item,
    current: run.overlay.current,
    errors: run.overlay.errors.map((error) => ({
      ...error,
      remediations: [...error.remediations],
    })),
  };
}

/** The graph, when there is one to carry — the field is an addition, absent when nobody drew it (R-09). */
function withGraph(graph: WorkflowGraphView | null | undefined): { graph?: WorkflowGraph | null } {
  if (graph === undefined) {
    return {};
  }
  return { graph: graph === null ? null : toGraphPayload(graph) };
}

/** What the validation found, as the contract says it — with its graph when one was drawn (plan 36). */
export function toCheckPayload(
  check: WorkflowCheckResult,
  graph?: WorkflowGraphView | null,
): WorkflowCheck {
  return {
    valid: check.valid,
    errors: toIssuesPayload(check.errors),
    warnings: toIssuesPayload(check.warnings),
    outline: check.valid && check.raw !== null ? outline({ valid: true, parsed: check.raw }) : null,
    ...withGraph(graph),
  };
}

export function toVersionHead(version: StoredVersion): WorkflowVersionHead {
  return {
    number: version.number,
    contentHash: version.contentHash,
    valid: version.valid,
    origin: version.origin,
    importedFileName: version.importedFileName,
    createdAt: version.createdAt.toISOString(),
    createdBy: version.createdBy,
  };
}

export function toVersionPayload(
  version: StoredVersion,
  graph?: WorkflowGraphView | null,
): WorkflowVersion {
  return {
    ...withGraph(graph),
    head: toVersionHead(version),
    source: version.source,
    format: version.format,
    check: {
      valid: version.valid,
      errors: toIssuesPayload(version.errors),
      warnings: toIssuesPayload(version.warnings),
      outline: outline(version),
    },
  };
}

/** An activation as the detail carries it. */
function activationPayload(activation: ActivationRecord | null): WorkflowDetailPayload['active'] {
  return activation === null
    ? null
    : {
        version: activation.version,
        contentHash: activation.contentHash,
        activatedAt: activation.activatedAt.toISOString(),
        activatedBy: activation.activatedBy,
      };
}

/**
 * @param schedule when the active version fires (plan 37, B-14): `null` for none — absent from an
 *   answer that does not read it
 */
export function toDetailPayload(
  workflow: StoredWorkflow,
  graph?: WorkflowGraphView | null,
  schedule?: ScheduleView | null,
): WorkflowDetailPayload {
  return {
    id: workflow.id,
    name: workflow.name,
    latest: toVersionPayload(workflow.latest, graph),
    active: activationPayload(workflow.active),
    lastActivation: activationPayload(workflow.lastActivation),
    outline: outline(workflow.latest),
    ...(schedule === undefined ? {} : { schedule }),
  };
}

/** The workflows [workflowId] conflicted with, last time (plan 35, D-11) — none by default. */
export type ConflictsOf = (workflowId: string) => readonly ClaimingWorkflow[];

const NO_CONFLICT: ConflictsOf = () => [];

/**
 * @param schedules when each active version fires (plan 37, B-14), by workflow — `null` for one with
 *   none; absent from every summary when not given
 */
export function toListPayload(
  list: WorkflowList,
  conflictsOf: ConflictsOf = NO_CONFLICT,
  schedules?: ReadonlyMap<string, ScheduleView>,
): WorkflowListPayload {
  return {
    items: list.items.map((item): WorkflowSummary => ({
      ...conflictsWith(conflictsOf(item.id)),
      ...(schedules === undefined ? {} : { schedule: schedules.get(item.id) ?? null }),
      id: item.id,
      name: item.name,
      trigger: triggerOf(item.latest),
      latestVersion: item.latest.number,
      activeVersion: item.active?.number ?? null,
      valid: item.latest.valid,
      activeValid: item.active?.valid ?? null,
      lastRun:
        item.lastRun === null
          ? null
          : {
              id: item.lastRun.id,
              status: item.lastRun.status,
              startedAt: item.lastRun.startedAt?.toISOString() ?? null,
            },
      updatedAt: item.updatedAt.toISOString(),
    })),
    paused: list.paused,
    held: list.held,
  };
}

export function toVersionListPayload(
  versions: readonly StoredVersion[],
  active: number | null,
  runs: ReadonlyMap<number, number> = new Map(),
): WorkflowVersionListPayload {
  return {
    items: versions.map((version) => ({
      ...toVersionHead(version),
      runs: runs.get(version.number) ?? 0,
    })),
    activeVersion: active,
  };
}

/** The `conflictsWith` of a summary — absent when there was no conflict. */
function conflictsWith(conflicts: readonly ClaimingWorkflow[]): {
  readonly conflictsWith?: readonly ClaimingWorkflow[];
} {
  return conflicts.length === 0 ? {} : { conflictsWith: [...conflicts] };
}
