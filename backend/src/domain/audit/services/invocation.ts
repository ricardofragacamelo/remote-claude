import type { AuditEntry, AuditLink, ToolOutcomeStatus } from '../entities/audit-entry.entity';

/** Where the decision of an invocation stands (plan 14, D-05). */
export type InvocationDecisionState = 'notAsked' | 'awaiting' | 'allowed' | 'denied';

/**
 * Where the outcome of an invocation stands (plan 14, D-05, D-16): the status of its `concluded` line,
 * or — without one — what that absence means:
 *
 * - `notRun`: refused by a decision, so it never ran;
 * - `pending`: a question about it is still open, so it has not run yet;
 * - `running`: its session is alive, and the tool still runs;
 * - `notConcluded`: its session ended before the outcome — a crash, a restart;
 * - `notRecorded`: written before the trail kept outcomes.
 */
export type InvocationOutcomeState =
  ToolOutcomeStatus | 'notRun' | 'pending' | 'running' | 'notConcluded' | 'notRecorded';

/** One line of the trail, with what the reader knows beside the entry. */
export interface InvocationLine {
  readonly seq: number;
  readonly entry: AuditEntry;
  readonly traceId: string | null;
}

/** What the reader asks the live sessions about one invocation, at the moment it reads. */
export interface InvocationLiveness {
  /** Its session is running in this process. */
  readonly live: boolean;
  /** A question about it is open right now. */
  readonly awaiting: boolean;
}

/** One invocation: its lines put together, and what they mean (plan 14, D-02, D-05). */
export interface Invocation {
  /** The oldest line that survived — the `recorded` one, unless the retention took it (S-30). */
  readonly anchor: InvocationLine;
  readonly recorded: InvocationLine | null;
  readonly decision: InvocationLine | null;
  readonly concluded: InvocationLine | null;
  /** Every line, in the order of the story: recorded → decided → concluded (S-13). */
  readonly steps: readonly InvocationLine[];
  readonly decisionState: InvocationDecisionState;
  readonly outcomeState: InvocationOutcomeState;
  /** Part of it passed the ninety days: the `recorded` line is gone and the rest stayed. */
  readonly partial: boolean;
  /** Where it was born, from whichever line says it. */
  readonly link: AuditLink;
}

/** The place of each kind of line in the story. */
const STORY_ORDER: Readonly<Record<AuditEntry['decision'], number>> = {
  recorded: 0,
  allowed: 1,
  denied: 1,
  concluded: 2,
};

/**
 * The lines of one invocation, put together.
 *
 * The story is told in its logical order whatever the order the lines were written in: the decision is
 * written without being waited on, and the outcome can land first (S-13). Nothing here reads a clock
 * or a session — what is live comes in, measured by the caller at the moment it reads.
 *
 * @param lines every line of the invocation the reader found — at least one
 * @throws {Error} when there is no line at all
 */
export function assembleInvocation(
  lines: readonly InvocationLine[],
  liveness: InvocationLiveness,
): Invocation {
  const bySeq = [...lines].sort((a, b) => a.seq - b.seq);
  const anchor = bySeq[0];
  if (anchor === undefined) {
    throw new Error('an invocation has at least one line');
  }

  const recorded = lineOf(bySeq, (decision) => decision === 'recorded');
  const decision = lineOf(bySeq, (value) => value === 'allowed' || value === 'denied');
  const concluded = lineOf(bySeq, (value) => value === 'concluded');
  const steps = [...bySeq].sort(
    (a, b) => STORY_ORDER[a.entry.decision] - STORY_ORDER[b.entry.decision] || a.seq - b.seq,
  );

  return {
    anchor,
    recorded,
    decision,
    concluded,
    steps,
    decisionState: decisionStateOf(decision, liveness),
    outcomeState: outcomeStateOf({ recorded, decision, concluded }, liveness),
    partial: recorded === null && anchor.entry.toolUseId !== null,
    link: linkOf([recorded, concluded, decision]),
  };
}

function lineOf(
  lines: readonly InvocationLine[],
  matches: (decision: AuditEntry['decision']) => boolean,
): InvocationLine | null {
  return lines.findLast((line) => matches(line.entry.decision)) ?? null;
}

function decisionStateOf(
  decision: InvocationLine | null,
  liveness: InvocationLiveness,
): InvocationDecisionState {
  if (decision !== null) {
    return decision.entry.decision === 'allowed' ? 'allowed' : 'denied';
  }

  return liveness.awaiting ? 'awaiting' : 'notAsked';
}

function outcomeStateOf(
  lines: {
    readonly recorded: InvocationLine | null;
    readonly decision: InvocationLine | null;
    readonly concluded: InvocationLine | null;
  },
  liveness: InvocationLiveness,
): InvocationOutcomeState {
  const outcome = lines.concluded?.entry.outcome;
  if (outcome != null) {
    return outcome.status;
  }

  if (lines.decision?.entry.decision === 'denied') {
    return 'notRun';
  }

  if (lines.recorded?.entry.tracksOutcome !== true) {
    return 'notRecorded';
  }

  if (liveness.awaiting) {
    return 'pending';
  }

  return liveness.live ? 'running' : 'notConcluded';
}

/** The link of an invocation: each field from the first line that has it. */
function linkOf(lines: readonly (InvocationLine | null)[]): AuditLink {
  const links = lines.flatMap((line) => (line === null ? [] : [line.entry.link]));
  const first = <K extends keyof AuditLink>(key: K): AuditLink[K] =>
    links.find((link) => link[key] !== null)?.[key] ?? null;

  return {
    workspacePath: first('workspacePath'),
    engine: first('engine'),
    conversationId: first('conversationId'),
    promptId: first('promptId'),
  };
}
