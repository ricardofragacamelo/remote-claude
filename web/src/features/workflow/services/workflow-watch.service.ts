import type {
  Envelope,
  WorkflowRunItem,
  WorkflowRunRemediation,
  WorkflowRunStep,
  WorkflowRunSummary,
} from '@remote-claude/contracts';
import {
  isWorkflowDefinitionChangedPayload,
  isWorkflowItemUpdatedPayload,
  isWorkflowRemediationAppliedPayload,
  isWorkflowRunImportedPayload,
  isWorkflowRunUpdatedPayload,
  isWorkflowStepUpdatedPayload,
  isWorkflowWatchingPayload,
} from '@remote-claude/contracts';

import { wsClient } from '@/shared/api/ws';
import { openNumberedStream } from '@/shared/api/numbered-stream';
import type { SubscriptionTransport } from '@/shared/api/socket-subscriptions';

/** What the screens hear from the live runs (plan 32, B-30). */
export interface WorkflowWatchListener {
  onRun(run: WorkflowRunSummary): void;
  onStep(runId: string, step: WorkflowRunStep): void;
  onRemediation(runId: string, remediation: WorkflowRunRemediation): void;
  /** A batch of a run was added or moved (plan 34, B-09). */
  onItem(runId: string, item: WorkflowRunItem): void;
  /** A workflow of the user changed — the list is read again, and that workflow (plan 36, S-89). */
  onDefinition(workflowId: string | null): void;
  /** A run was imported, here or on another screen (plan 33, B-19, S-112) — the lists read again. */
  onImported(run: WorkflowRunSummary): void;
  /** A frame was lost, or the socket came back: what is open is read again by its route. */
  onStale(): void;
}

/** The frame of the watch, handed to [listener] — an error raised is heard by its run's update. */
function deliver(frame: Envelope, listener: WorkflowWatchListener): void {
  const payload = frame.payload;
  // By its type first: an imported run's frame has the shape of a change of a run.
  if (frame.type === 'workflow.runImported' && isWorkflowRunImportedPayload(payload)) {
    listener.onImported(payload.run);
  } else if (isWorkflowRunUpdatedPayload(payload)) {
    listener.onRun(payload.run);
  } else if (isWorkflowStepUpdatedPayload(payload)) {
    listener.onStep(payload.runId, payload.step);
  } else if (isWorkflowRemediationAppliedPayload(payload)) {
    listener.onRemediation(payload.runId, payload.remediation);
  } else if (frame.type === 'workflow.itemUpdated' && isWorkflowItemUpdatedPayload(payload)) {
    listener.onItem(payload.runId, payload.item);
  } else if (isWorkflowDefinitionChangedPayload(payload)) {
    listener.onDefinition(payload.workflowId);
  }
}

const EVENTS = new Set([
  'workflow.runUpdated',
  'workflow.stepUpdated',
  'workflow.errorRaised',
  'workflow.remediationApplied',
  'workflow.itemUpdated',
  'workflow.definitionChanged',
  'workflow.runImported',
]);

/**
 * Watches every run of the caller on the socket — **one** watch for the whole app: the `seq` of the
 * workflow watches is the connection's, so one watch is how a hole in it means a lost frame (S-186).
 * No replay: a watch taken again — the socket came back — says what is open is stale (S-157); and so
 * does the first one, since the screens read the runs by their routes before it existed — a run that
 * moved in between would otherwise stay as read (plan 37, D-64).
 *
 * @returns what stops watching
 */
export function watchWorkflows(
  listener: WorkflowWatchListener,
  transport: SubscriptionTransport = wsClient,
): () => void {
  return openNumberedStream(
    {
      open: 'workflow.watch',
      close: 'workflow.unwatch',
      idField: 'watchId',
      staleOnOpen: true,
      acknowledgement: (frame) =>
        isWorkflowWatchingPayload(frame.payload) ? frame.payload.watchId : null,
      eventOf: (frame) => {
        const watchId = (frame.payload as { watchId?: unknown } | undefined)?.watchId;
        return EVENTS.has(frame.type) && typeof watchId === 'string' ? watchId : null;
      },
      onEvent: (frame) => {
        deliver(frame, listener);
      },
      onStale: () => {
        listener.onStale();
      },
    },
    transport,
  );
}
