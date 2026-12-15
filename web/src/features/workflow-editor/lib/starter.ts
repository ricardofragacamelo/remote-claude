import { parse } from 'yaml';

import { logger } from '@/shared/logging/logger';

/** The name the starters give the session a step talks to — the backend's `STARTER_SESSION`. */
export const STARTER_SESSION = 'work';

/** The names of the `session.start` steps of [text], in its order — a quick read, never a parse failure. */
function sessionSteps(text: string): string[] {
  try {
    const value: unknown = parse(text);
    const steps =
      typeof value === 'object' && value !== null
        ? (value as Record<string, unknown>)['steps']
        : null;
    if (typeof steps !== 'object' || steps === null) {
      return [];
    }
    return Object.entries(steps as Record<string, unknown>)
      .filter(
        ([, step]) =>
          typeof step === 'object' &&
          step !== null &&
          (step as Record<string, unknown>)['action'] === 'session.start',
      )
      .map(([name]) => name);
  } catch (error) {
    // A text that does not parse has no session to name: the starter keeps its own.
    logger.debug({ op: 'workflowEditor.starter', err: error }, 'text not read for its sessions');
    return [];
  }
}

/**
 * The fields a new step is born with (plan 39, D-07): the action's starter read as a map, with the
 * session it talks to named after the last `session.start` of the text when there is one. Empty when
 * the starter is empty or is not a map.
 */
export function starterFields(text: string, starter: string): Readonly<Record<string, unknown>> {
  let fields: unknown;
  try {
    fields = starter === '' ? {} : parse(starter);
  } catch (error) {
    // The catalogue's starter is checked by the backend's own test; a broken one adds a bare step.
    logger.warn(
      { op: 'workflowEditor.starter', err: error },
      'a starter of the catalogue did not read',
    );
    return {};
  }
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) {
    return {};
  }
  const record = fields as Record<string, unknown>;
  const session = sessionSteps(text).at(-1);
  return record['session'] === STARTER_SESSION && session !== undefined
    ? { ...record, session }
    : record;
}
