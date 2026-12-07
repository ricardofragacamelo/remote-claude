import type { SessionStarter } from '@domain/session';
/** Who opened the session, as `session.started` says it (plan 32, B-16). */
export function starterFields(starter: SessionStarter): {
  readonly origin: 'human' | 'workflow';
  readonly workflowRunId: string | null;
  readonly item: number | null;
} {
  return starter.kind === 'workflow'
    ? { origin: 'workflow', workflowRunId: starter.runId, item: starter.item }
    : { origin: 'human', workflowRunId: null, item: null };
}
