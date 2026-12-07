import { isRecord } from '@domain/shared';

/** The format this build writes and reads (proposal §17.5). */
export const WORKFLOW_FORMAT = 'remote-claude/workflow@1';

const OURS = /^remote-claude\/workflow@(\d+)$/;

/**
 * What the `format` of a text says, read **before** anything else (S-13): this one, a future one,
 * one that is not a workflow, none — or not a workflow at all, when the text is not a map.
 */
export type FormatVerdict =
  'current' | 'futureFormat' | 'unknownFormat' | 'missing' | 'notWorkflow';

/** The verdict on the format of a text that parsed. */
export function formatOf(value: unknown): FormatVerdict {
  if (!isRecord(value)) {
    return 'notWorkflow';
  }
  const format = value['format'];
  if (format === undefined) {
    return 'missing';
  }
  if (format === WORKFLOW_FORMAT) {
    return 'current';
  }
  const version = typeof format === 'string' ? OURS.exec(format)?.[1] : undefined;
  return version !== undefined && Number(version) > 1 ? 'futureFormat' : 'unknownFormat';
}
