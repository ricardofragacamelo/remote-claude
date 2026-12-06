import type { ToolClassifiers } from '@application/engine';
import { assembleInvocation, disclosedInput } from '@domain/audit';
import type {
  AuditVerdict,
  Invocation,
  InvocationDecisionState,
  InvocationLine,
  InvocationOutcomeState,
} from '@domain/audit';
import { ConversationRef } from '@domain/engine';
import type { CanonicalTool } from '@domain/engine';
import type { PermissionOrigin, PermissionScope } from '@domain/permission';
import type { LiveSessionLookup } from './ports/audit-lookups';
import type { AuditInvocationReader, SessionOrigin } from './ports/audit-invocation.reader';

/** The call of an invocation, as the client draws it — never the engine's name to decide by. */
export type InvocationTool = Omit<CanonicalTool, 'changes'>;

/** What a verdict says, for the row and the story — every field `null` when there is none. */
export interface VerdictFields {
  readonly auto: boolean | null;
  readonly ruleId: string | null;
  readonly scope: PermissionScope | null;
  readonly resolvedFrom: PermissionOrigin | null;
  readonly deviceId: string | null;
}

/** How an invocation was decided, for the row and the story. */
export interface InvocationDecisionView extends VerdictFields {
  readonly state: InvocationDecisionState;
  readonly at: Date | null;
}

/** How an invocation ended, for the row and the story. */
export interface InvocationOutcomeView {
  readonly state: InvocationOutcomeState;
  readonly durationMs: number | null;
  readonly exitCode: number | null;
  readonly at: Date | null;
}

/** One invocation, as every reading shows it (plan 14, B-10). */
export interface InvocationView {
  /** The id of the anchor line — the permanent address of the invocation. */
  readonly id: string;
  readonly sessionId: string;
  readonly toolUseId: string | null;
  readonly tool: InvocationTool;
  /** The input as the screen may show it: a `file.read` keeps its path and window alone (S-41). */
  readonly input: Record<string, unknown>;
  readonly at: Date;
  readonly folder: string | null;
  /** Whether the folder was recorded with the line, or comes from the session's origin (S-23). */
  readonly folderRecorded: boolean;
  readonly conversation: ConversationRef | null;
  readonly promptId: string | null;
  readonly decision: InvocationDecisionView;
  readonly outcome: InvocationOutcomeView;
  readonly partial: boolean;
  readonly traceId: string | null;
}

/** What turning lines into a view needs. */
export interface InvocationViewing {
  readonly classifiers: ToolClassifiers;
  readonly live: LiveSessionLookup;
}

/** The lines of one invocation, assembled with what is live right now. */
export function invocationOf(
  lines: readonly InvocationLine[],
  live: LiveSessionLookup,
): Invocation {
  const first = lines[0]?.entry;
  const sessionId = first?.sessionId.value ?? '';
  const toolUseId = first?.toolUseId ?? null;

  return assembleInvocation(lines, {
    live: live.isLive(sessionId),
    awaiting: toolUseId !== null && live.awaiting(sessionId).has(toolUseId),
  });
}

/**
 * One invocation, as the client receives it.
 *
 * The call is classified from the line that carries the input — the `recorded` one, or the decision
 * when the retention took it; the `concluded` line has none. The kind recorded with the line wins over
 * a classification made today: the trail says what was, not what this build would call it.
 */
export function invocationView(
  invocation: Invocation,
  viewing: InvocationViewing,
  origin: SessionOrigin | null,
): InvocationView {
  const anchor = invocation.anchor.entry;
  const source = (invocation.recorded ?? invocation.decision ?? invocation.anchor).entry;
  const input = source.input.value;
  const link = invocation.link;
  const folder = link.workspacePath ?? origin?.folder ?? null;
  const classified = viewing.classifiers.classify(
    link.engine,
    source.toolName,
    input,
    folder ?? '',
  );
  const tool: InvocationTool = {
    kind: source.toolKind ?? classified.kind,
    label: classified.label,
    subject: classified.subject,
    origin: classified.origin,
  };

  return {
    id: anchor.id,
    sessionId: anchor.sessionId.value,
    toolUseId: anchor.toolUseId,
    tool,
    input: disclosedInput(tool, input),
    at: anchor.at,
    folder,
    folderRecorded: link.workspacePath !== null,
    conversation: conversationOf(link, origin),
    promptId: link.promptId,
    decision: decisionViewOf(invocation),
    outcome: outcomeViewOf(invocation),
    partial: invocation.partial,
    traceId: invocation.anchor.traceId,
  };
}

function conversationOf(
  link: Invocation['link'],
  origin: SessionOrigin | null,
): ConversationRef | null {
  if (link.engine !== null && link.conversationId !== null) {
    return ConversationRef.parse(link.engine, link.conversationId);
  }

  return origin === null ? null : ConversationRef.parse(origin.engine, origin.conversationId);
}

/** What no verdict says: nobody was asked, or nobody answered yet. */
const NO_VERDICT: VerdictFields = {
  auto: null,
  ruleId: null,
  scope: null,
  resolvedFrom: null,
  deviceId: null,
};

function decisionViewOf(invocation: Invocation): InvocationDecisionView {
  const decided = invocation.decision?.entry;
  if (decided === undefined) {
    return { state: invocation.decisionState, ...NO_VERDICT, at: null };
  }

  return { state: invocation.decisionState, ...verdictFields(decided.verdict), at: decided.at };
}

/** The verdict a decision line carries — every field `null` on one written before it was kept. */
export function verdictFields(verdict: AuditVerdict | null): VerdictFields {
  if (verdict === null) {
    return NO_VERDICT;
  }

  return {
    auto: verdict.auto,
    ruleId: verdict.ruleId,
    scope: verdict.scope,
    resolvedFrom: verdict.resolvedFrom,
    deviceId: verdict.resolvedByDeviceId ?? null,
  };
}

function outcomeViewOf(invocation: Invocation): InvocationOutcomeView {
  const concluded = invocation.concluded?.entry;
  const outcome = concluded?.outcome;
  if (concluded === undefined || outcome == null) {
    return { state: invocation.outcomeState, durationMs: null, exitCode: null, at: null };
  }

  return {
    state: invocation.outcomeState,
    durationMs: outcome.durationMs,
    exitCode: outcome.exitCode,
    at: concluded.at,
  };
}

/**
 * Invocations turned into what the client sees, the ones older than the recorded folder placed by
 * their session's origin — read once for all of them (the timeline, the export).
 */
export async function placedViews(
  invocations: readonly Invocation[],
  reader: Pick<AuditInvocationReader, 'originsOf'>,
  viewing: InvocationViewing,
): Promise<InvocationView[]> {
  const unplaced = invocations.flatMap((invocation) =>
    invocation.link.workspacePath === null ? [invocation.anchor.entry.sessionId.value] : [],
  );
  const origins: ReadonlyMap<string, SessionOrigin> =
    unplaced.length === 0 ? new Map() : await reader.originsOf([...new Set(unplaced)]);

  return invocations.map((invocation) =>
    invocationView(
      invocation,
      viewing,
      origins.get(invocation.anchor.entry.sessionId.value) ?? null,
    ),
  );
}
