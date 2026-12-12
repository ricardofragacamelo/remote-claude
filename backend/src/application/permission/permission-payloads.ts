import { canonicalToolPayload, interactionPayload } from '@application/session';
import { toolKindKey } from '@domain/engine';
import { reachesFor } from '@domain/permission';
import type { CanonicalTool } from '@domain/engine';
import type {
  Interaction,
  PermissionDecision,
  PermissionOrigin,
  PermissionRecommendation,
  PermissionRequest,
  PermissionResolution,
  PermissionVia,
  QuestionAnswer,
  WorkflowAnswerer,
} from '@domain/permission';

/** One answer, as the contract's `QuestionAnswer` carries it: the free answer absent when there is none. */
export type AnswerPayload = {
  readonly questionId: string;
  readonly selected: readonly string[];
  readonly other?: string;
};

/**
 * A settled request, as the contract's `permission.resolved` describes it.
 *
 * Typed rather than a bag of fields because two channels send it — the event every watching
 * connection receives, and the HTTP answer a deep link revalidates against — and a client that
 * branches on one of them must never find the other spelled differently. A type alias and not an
 * interface, so it still fits the `Record` a broadcast frame carries.
 */
export type ResolvedPermissionPayload = {
  readonly requestId: string;
  readonly decision: PermissionDecision;
  readonly auto: boolean;

  /** Who answered, when somebody did — or whose rule answered, when a rule did. */
  readonly resolvedBy?: string;
  readonly resolvedFrom?: PermissionOrigin;

  /** The tool call it was about — what puts the decision on that tool's line, even when nobody was asked. */
  readonly toolUseId?: string;

  /** Why nobody was asked, when nobody was: a rule, or Permitir tudo. */
  readonly via?: PermissionVia;

  /** What the person answered, when the request was a question (plan 24, D-14). */
  readonly answers?: readonly AnswerPayload[];

  /** The workflow that answered, when `via` is `workflow` (plan 35, D-01). */
  readonly answeredBy?: AnswererPayload;
};

/** A workflow, as the contract's `WorkflowAnswerer` carries it: the run and step absent when unknown. */
export type AnswererPayload = {
  readonly workflowId: string;
  readonly workflowName: string;
  readonly runId?: string;
  readonly step?: string;
};

/** The contract's `WorkflowAnswerer` of [answerer]. */
export function answererPayload(answerer: WorkflowAnswerer): AnswererPayload {
  return {
    workflowId: answerer.workflowId,
    workflowName: answerer.workflowName,
    ...(answerer.runId === null ? {} : { runId: answerer.runId }),
    ...(answerer.step === null ? {} : { step: answerer.step }),
  };
}

/** The contract's `PermissionRecommendation` of [recommendation]. */
export function recommendationPayload(
  recommendation: PermissionRecommendation,
): Readonly<Record<string, unknown>> {
  return {
    ...(recommendation.answers === undefined
      ? {}
      : { answers: answersPayload(recommendation.answers) }),
    ...(recommendation.decision === undefined ? {} : { decision: recommendation.decision }),
    ...(recommendation.why === null ? {} : { why: recommendation.why }),
    confidence: recommendation.confidence,
  };
}

/**
 * A request that came back from a workflow, as the contract's `permission.handedOver` describes it
 * (plan 35, D-02): why, what the workflow would have answered, the person's deadline — and, in a
 * conflict, who wanted it.
 */
export function handedOverPayload(
  request: PermissionRequest,
  conflict: readonly WorkflowAnswerer[] = [],
): Readonly<Record<string, unknown>> {
  const recommendation = request.recommendation;
  return {
    requestId: request.id,
    reason: request.handedOverReason,
    expiresAt: request.expiresAt.toISOString(),
    ...(recommendation === null ? {} : { recommendation: recommendationPayload(recommendation) }),
    ...(conflict.length === 0 ? {} : { conflict: conflict.map(answererPayload) }),
  };
}

/**
 * A request, as the contract's `permission.requested` describes it.
 *
 * `title` is a key rather than a sentence, and `description` is what the call is about — the
 * command line, the path being written, the URL — read from its canonical subject. Between them the client has everything it needs to say what is
 * being asked, in the language of whoever is holding the device, and the server has sent no prose
 * (docs/architecture/shared/02-i18n.md).
 *
 * One function for every channel that describes a pending request — the frame that asks, the
 * replay a reconnecting client is owed, and the HTTP revalidation a push opens — because the
 * second copy is the one that drifts.
 *
 * @param ruleLifetimeMs how long a `project` or `always` rule granted from this question would
 *   live — the installation's default, which the screen shows before anybody chooses
 */
export function requestedPayload(
  request: PermissionRequest,
  ruleLifetimeMs: number,
): Readonly<Record<string, unknown>> {
  const common = {
    requestId: request.id,
    // The contract requires it; the engine does not always give one, and an empty string is a
    // truthful "there was none" where a missing field would break a required one.
    toolUseId: request.toolUseId ?? '',
    ...canonicalToolPayload(request.tool, request.input),
    title: `permission.tool.${toolKindKey(request.tool.kind)}`,
    riskHint: request.riskHint,
    expiresAt: request.expiresAt.toISOString(),
  };

  const handledBy = request.handledBy;
  // While a workflow answers it, the card says so — and stays answerable (plan 35, B-05).
  const handled = handledBy === null ? {} : { handledBy: answererPayload(handledBy) };
  // Once back from a workflow, the card says why and what it would have answered — for a client that
  // missed the event: a reconnection, a push opened later.
  const reason = request.handedOverReason;
  const recommended = request.recommendation;
  const back =
    reason === null
      ? {}
      : {
          handedOver: {
            reason,
            ...(recommended === null ? {} : { recommendation: recommendationPayload(recommended) }),
          },
        };

  return request.interaction === null
    ? { ...common, ...permissionFields(request, ruleLifetimeMs) }
    : { ...common, ...interactionFields(request.interaction), ...handled, ...back };
}

/** What asking leave to run a tool adds: the detail, refusal first, the scopes and the reaches. */
function permissionFields(
  request: PermissionRequest,
  ruleLifetimeMs: number,
): Readonly<Record<string, unknown>> {
  const detail = detailOf(request.tool);

  return {
    ...(detail === null ? {} : { description: detail }),
    // The UI pre-selects refusal, because silence never authorises.
    defaultToNo: true,
    suggestions: suggestionsFor(request, ruleLifetimeMs),
    // What a rule left by this answer may reach — computed here, and chosen by the client by name
    // only (plan 23, B-10). Every scope but `once` takes it.
    reaches: reachesFor(request.tool, request.projectPath),
  };
}

/**
 * The one line a card shows of what the call is about, from its subject: the command, else the
 * path, else the pattern searched, else the URL — or nothing, when none says anything. Never the raw
 * input (plan 28, B-31).
 */
function detailOf({ subject }: CanonicalTool): string | null {
  const said = [subject.command, subject.paths?.[0], subject.pattern, subject.url];

  return said.find((value) => value !== undefined && value !== '') ?? null;
}

/**
 * What a question or a plan adds: what it asks, and nothing to authorise (plan 24, B-06; plan 28,
 * B-20).
 *
 * No `description` — the interaction is what a screen draws. No scope and no reach: answering leaves
 * no rule (D-09), and no rule may answer one. Refusal first only on a plan: a question is answered,
 * and the focus goes to the first option (D-10).
 */
function interactionFields(interaction: Interaction): Readonly<Record<string, unknown>> {
  return {
    defaultToNo: interaction.kind === 'plan',
    suggestions: [],
    reaches: [],
    interaction: interactionPayload(interaction),
  };
}

/** Answers as the contract carries them: by question, the free answer absent when there is none. */
export function answersPayload(answers: readonly QuestionAnswer[]): readonly AnswerPayload[] {
  return answers.map((answer) => ({
    questionId: answer.questionId,
    selected: [...answer.selected],
    ...(answer.other === null ? {} : { other: answer.other }),
  }));
}

/**
 * The scopes a screen may offer for this request.
 *
 * `project` and `always` carry **what the rule would be** — the `exact` pattern and how long it
 * would live — because the screen has to say it in full before anybody chooses, and a client that
 * derived either would be a second matcher or a hard-coded number
 * ([D-12](../../../../docs/plans/03-rules-and-audit/decisions.md#d-12--o-alcance-vem-na-pergunta)).
 * The other reaches, and their patterns, travel in `reaches`; `pattern` stays for a client that
 * does not read them, and is absent when there is no `exact` reach.
 *
 * They are left out when the invocation has no reach at all: the answer would be refused (S-58),
 * and offering what the server refuses is worse than not offering it. `project` also needs a
 * project, which a request with no workspace does not have.
 */
function suggestionsFor(
  request: PermissionRequest,
  ruleLifetimeMs: number,
): readonly Readonly<Record<string, unknown>>[] {
  const reaches = reachesFor(request.tool, request.projectPath);
  const ephemeral = [
    { scope: 'once', labelKey: 'permission.scope.once' },
    { scope: 'session', labelKey: 'permission.scope.session' },
  ];

  if (reaches.length === 0) {
    return ephemeral;
  }

  const exact = reaches.find((reach) => reach.reach === 'exact')?.patterns[0];
  const rule = { ...(exact === undefined ? {} : { pattern: exact }), lifetimeMs: ruleLifetimeMs };

  return [
    ...ephemeral,
    ...(request.projectPath === null
      ? []
      : [{ scope: 'project', labelKey: 'permission.scope.project', ...rule }]),
    { scope: 'always', labelKey: 'permission.scope.always', ...rule },
  ];
}

/**
 * How a request was settled, as the contract's `permission.resolved` describes it.
 *
 * The optional fields are **absent** rather than `null` when there is nothing to say: the schema
 * types them as strings, and a generated client refuses a `null` where it expects one.
 */
export function resolvedPayload(
  request: Pick<PermissionRequest, 'id' | 'toolUseId'>,
  resolution: PermissionResolution,
): ResolvedPermissionPayload {
  return {
    requestId: request.id,
    decision: resolution.decision,
    auto: resolution.auto,
    ...(resolution.resolvedBy === null ? {} : { resolvedBy: resolution.resolvedBy.value }),
    ...(resolution.resolvedFrom === null ? {} : { resolvedFrom: resolution.resolvedFrom }),
    ...(request.toolUseId === null || request.toolUseId === ''
      ? {}
      : { toolUseId: request.toolUseId }),
    ...(resolution.via === undefined ? {} : { via: resolution.via }),
    ...(resolution.answers === undefined ? {} : { answers: answersPayload(resolution.answers) }),
    ...(resolution.answeredBy === undefined
      ? {}
      : { answeredBy: answererPayload(resolution.answeredBy) }),
  };
}
