import type { SessionStarter } from '@domain/session';
/**
 * Who opened the session, as `session.started` says it (plan 32, B-16) — with the workflow, when the
 * assistant of the editor did (plan 38, B-05); the field is absent for every other session, and for an
 * assistant that writes a new workflow (plan 41, D-06).
 */
export function starterFields(starter: SessionStarter): {
  readonly origin: 'human' | 'workflow' | 'builder';
  readonly workflowRunId: string | null;
  readonly item: number | null;
  readonly workflowId?: string;
} {
  switch (starter.kind) {
    case 'workflow':
      return { origin: 'workflow', workflowRunId: starter.runId, item: starter.item };
    case 'builder':
      return {
        origin: 'builder',
        workflowRunId: null,
        item: null,
        ...(starter.workflowId === null ? {} : { workflowId: starter.workflowId }),
      };
    default:
      return { origin: 'human', workflowRunId: null, item: null };
  }
}
