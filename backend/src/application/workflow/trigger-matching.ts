import { evaluateCondition, WHERE_SHORTCUTS } from '@domain/workflow';
import type { ConditionNote, PatternMatcher, WorkflowTrigger } from '@domain/workflow';
import type { TriggerFact } from './trigger-fact';

type Data = Readonly<Record<string, unknown>>;

/** What a trigger's `where` decided, and the comparisons that were false for a reason worth logging. */
export interface TriggerMatch {
  readonly matches: boolean;
  readonly notes: readonly ConditionNote[];
}

function sessionOf(data: Data): Data | null {
  const session = data['session'];
  return typeof session === 'object' && session !== null ? (session as Data) : null;
}

/** Whether [folder] is [workspace] or under it (§6.4: the folder and its subfolders). */
function inside(folder: unknown, workspace: string): boolean {
  const root = workspace.replace(/\/+$/, '');
  return typeof folder === 'string' && (folder === root || folder.startsWith(`${root}/`));
}

/** The shortcuts of a `where`: the folder, who opened the session (`any` when absent — D-16), the kind. */
function shortcutsHold(where: Data, data: Data): boolean {
  const session = sessionOf(data);
  const folder = session?.['workspace'] ?? data['workspace'];
  if (typeof where['workspace'] === 'string' && !inside(folder, where['workspace'])) {
    return false;
  }
  const origin = where['session.origin'] ?? 'any';
  if (origin !== 'any' && session?.['origin'] !== origin) {
    return false;
  }
  return where['kind'] === undefined || where['kind'] === data['kind'];
}

/**
 * Whether [trigger] reacts to [fact] (plan 32, B-17): the same `on`, the shortcuts of `where`, and the
 * rest of it as a condition over `trigger.*`. A comparison that could not be made is false, never an
 * exception — it comes back as a note to log.
 */
export function triggerMatches(
  trigger: WorkflowTrigger,
  fact: TriggerFact,
  matcher: PatternMatcher,
): TriggerMatch {
  if (trigger.on !== fact.on) {
    return { matches: false, notes: [] };
  }
  const where = trigger.where ?? {};
  // The assistant of the editor never sets a workflow off — whatever the trigger asks (plan 38, S-13).
  if (sessionOf(fact.data)?.['origin'] === 'builder' || !shortcutsHold(where, fact.data)) {
    return { matches: false, notes: [] };
  }
  const condition = Object.fromEntries(
    Object.entries(where).filter(([key]) => !WHERE_SHORTCUTS.has(key)),
  );
  if (Object.keys(condition).length === 0) {
    return { matches: true, notes: [] };
  }
  const outcome = evaluateCondition(condition, fact.data, matcher);
  return { matches: outcome.value, notes: outcome.notes };
}
