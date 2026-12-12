import type { Envelope } from '@remote-claude/contracts';

import { toAppError } from '@/shared/api/errors';
import type { AppError } from '@/shared/api/errors';
import type { WsClient } from '@/shared/api/ws-client';
import { isRecord, readText as text } from '@/shared/lib/json';
import { readToolCall } from '@/shared/lib/tool-call';
import { readHandOver, readWorkflowRef } from './workflow-answer.service';
import type {
  PermissionDecision,
  PermissionOutcome,
  PermissionRequest,
  PermissionScope,
  Interaction,
  PlanInteraction,
  Question,
  QuestionAnswer,
  QuestionInteraction,
  QuestionOption,
  RiskHint,
  RuleOffer,
  RuleReach,
  RuleReachKind,
  ScopeSuggestion,
} from '../types/permission';

/** The frames of the permission round trip, by name. */
export const PERMISSION_FRAMES = {
  requested: 'permission.requested',
  resolve: 'permission.resolve',
  resolved: 'permission.resolved',
  extend: 'permission.extend',
  extended: 'permission.extended',
} as const;

/** What answering carries. `reason` is required on a refusal, by the contract and by the server. */
export interface Answer {
  readonly requestId: string;
  readonly frameId: string;
  readonly decision: PermissionDecision;
  readonly scope: PermissionScope;
  readonly reason: string | null;

  /** Which of the request's reaches the rules of `session`, `project` or `always` take. */
  readonly reach: RuleReachKind | null;

  /** The answers to a question; `null` on everything else (plan 24). */
  readonly answers: readonly QuestionAnswer[] | null;
}

/**
 * Answers a question the server is holding its agent loop open for.
 *
 * A **response** and not a command: `correlationId` names the request being answered, which is
 * what the kind of the frame exists to say.
 *
 * @returns the id of the answer's frame — what a refusal of it names — or `null` when it did not
 *   leave; a socket that is not ready silently sends nothing
 */
export function sendAnswer(client: WsClient, answer: Answer): string | null {
  return client.respond(
    PERMISSION_FRAMES.resolve,
    {
      requestId: answer.requestId,
      decision: answer.decision,
      scope: answer.scope,
      // A one-off leaves no rule, so it names no reach.
      ...(answer.reach === null || answer.scope === 'once' ? {} : { reach: answer.reach }),
      ...(answer.reason === null ? {} : { reason: answer.reason }),
      ...(answer.answers === null ? {} : { answers: answer.answers.map(wireAnswer) }),
    },
    answer.frameId,
  );
}

/** One answer as the contract carries it: the free answer absent when there is none. */
function wireAnswer(answer: QuestionAnswer): Readonly<Record<string, unknown>> {
  return {
    questionId: answer.questionId,
    selected: [...answer.selected],
    ...(answer.other === null ? {} : { other: answer.other }),
  };
}

/**
 * Asks for more time.
 *
 * The payload carries **only** the request: the increment and the ceiling come from the backend's
 * configuration, because our timeout is the only protection against a hung session and a client
 * that could choose that number could switch it off.
 */
export function sendExtension(client: WsClient, requestId: string): boolean {
  return client.command(PERMISSION_FRAMES.extend, { requestId });
}

/** The risks the contract carries. Anything else is read as the safest thing to assume: none. */
const RISKS = new Set<string>(['read', 'write', 'destructive']);

/** The scopes this build honours. A suggestion for any other is dropped rather than offered. */
const SCOPES = new Set<string>(['once', 'session', 'project', 'always']);

/** The scopes that leave a rule behind, and so cannot be offered without saying which. */
const PERSISTED = new Set<string>(['project', 'always']);

/**
 * The feature's model of a `permission.requested` frame, or `null` when it is not one.
 *
 * This is where the shape of the backend stops existing. A frame missing anything a person needs
 * in order to decide is **dropped**, not shown with a blank in it: a card that cannot say what it
 * is asking about is a card nobody can answer honestly.
 */
export function toRequest(frame: Envelope): PermissionRequest | null {
  const payload = frame.payload;

  return frame.type !== PERMISSION_FRAMES.requested || payload === undefined
    ? null
    : requestFromPayload(payload, frame.id);
}

/**
 * The feature's model of a `permission.requested` payload, answered as a response to the frame
 * `frameId` — empty when no frame delivered it yet: a pending request of another session, as the
 * decision box reads it (plan 31, D-02), takes its frame when answering attaches the session (D-26).
 */
export function requestFromPayload(
  payload: Readonly<Record<string, unknown>>,
  frameId: string,
): PermissionRequest | null {
  const required = readRequired(payload);
  const call = readToolCall(payload);

  if (required === null || call === null) {
    return null;
  }

  const { requestId, expiresAt, riskHint } = required;

  return {
    requestId,
    frameId,
    toolUseId: text(payload, 'toolUseId') ?? '',
    ...call,
    description: text(payload, 'description'),
    riskHint,
    // Absent reads as `true`. The safe default is not a convenience here: it is the rule.
    defaultToNo: payload['defaultToNo'] !== false,
    expiresAt,
    ...offersOf(payload),
    interaction: readInteraction(payload['interaction']),
    handledBy: readWorkflowRef(payload['handledBy']),
    handedOver: readHandOver(payload['handedOver']),
    isAnswering: false,
  };
}

/**
 * What a request asks beyond leave to run a tool — the questions or the plan —, or `null` for every
 * other request, and for a `kind` this build does not know: that one is drawn as the generic card.
 */
export function readInteraction(value: unknown): Interaction | null {
  if (!isRecord(value)) {
    return null;
  }

  if (value['kind'] === 'plan') {
    return planOf(value);
  }

  return value['kind'] === 'question' ? questionsOf(value) : null;
}

/** Whether a `permission.requested` asks a question of the agent — not leave, and not a plan. */
export function asksQuestion(payload: Readonly<Record<string, unknown>> | undefined): boolean {
  return readInteraction(payload?.['interaction'])?.kind === 'question';
}

/** The plan of a request: its markdown — empty when the server sent none — and where it was saved. */
function planOf(value: Readonly<Record<string, unknown>>): PlanInteraction {
  return { kind: 'plan', markdown: text(value, 'markdown') ?? '', path: text(value, 'path') };
}

/**
 * The questions of a request.
 *
 * It **fails closed**: a question this build cannot read whole — a field missing, fewer than two
 * options — is read as malformed, and the card offers only a refusal. Half a question shown is an
 * invitation to answer something the agent did not ask.
 */
function questionsOf(value: Readonly<Record<string, unknown>>): QuestionInteraction {
  const sent: unknown[] = Array.isArray(value['questions']) ? value['questions'] : [];
  // What is not an object, or not a whole question, is dropped — and the count then differs.
  const questions = sent.filter(isRecord).flatMap((entry): Question[] => {
    const question = readQuestion(entry);
    return question === null ? [] : [question];
  });
  const malformed =
    value['malformed'] === true || sent.length === 0 || questions.length !== sent.length;

  return { kind: 'question', malformed, questions: malformed ? [] : questions };
}

/** One question, or `null` when anything a person needs to answer it is missing. */
function readQuestion(entry: Readonly<Record<string, unknown>>): Question | null {
  const id = text(entry, 'id');
  const prompt = text(entry, 'prompt');
  const sent: unknown[] = Array.isArray(entry['options']) ? entry['options'] : [];
  const options = sent.filter(isRecord).flatMap((option): QuestionOption[] => {
    const label = text(option, 'label');
    return label === null ? [] : [optionOf(option, label)];
  });

  if (id === null || prompt === null || options.length < 2 || options.length !== sent.length) {
    return null;
  }

  return {
    id,
    header: typeof entry['header'] === 'string' ? entry['header'] : '',
    prompt,
    multiSelect: entry['multiSelect'] === true,
    options,
  };
}

/** One option with the label to answer it with — its description and its preview, when it has them. */
function optionOf(entry: Readonly<Record<string, unknown>>, label: string): QuestionOption {
  return {
    label,
    description: typeof entry['description'] === 'string' ? entry['description'] : '',
    preview: text(entry, 'preview'),
  };
}

/** The answers a `permission.resolved` carries, or `null` when it carries none. */
export function readAnswers(value: unknown): readonly QuestionAnswer[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  return value.flatMap((entry): QuestionAnswer[] => {
    if (!isRecord(entry)) {
      return [];
    }

    const questionId = text(entry, 'questionId');
    const selected = entry['selected'];

    return questionId === null || !Array.isArray(selected)
      ? []
      : [
          {
            questionId,
            selected: selected.filter((label): label is string => typeof label === 'string'),
            other: text(entry, 'other'),
          },
        ];
  });
}

/** The reaches this build knows. One it does not is dropped, never offered. */
const REACHES = new Set<string>(['exact', 'prefix', 'tool']);

/**
 * The scopes and the reaches of a request, read together because each needs the other: a
 * persisted scope is offered only with something to persist.
 *
 * A server that does not send `reaches` is read as offering the one reach it always had — the
 * `exact` pattern of the persisted suggestions — so the card behaves as it did (plan 23, S-80).
 */
function offersOf(
  payload: Readonly<Record<string, unknown>>,
): Pick<PermissionRequest, 'reaches' | 'suggestions'> {
  const sent = Array.isArray(payload['reaches']) ? readReaches(payload['reaches']) : null;
  const read = readSuggestions(payload['suggestions'], sent !== null && sent.length > 0);
  const exact = read.find((suggestion) => suggestion.rule?.pattern != null)?.rule?.pattern;
  const reaches = sent ?? (exact == null ? [] : [{ reach: 'exact' as const, patterns: [exact] }]);

  return {
    reaches,
    // Without a reach, a persisted scope would leave nothing behind: it is not offered.
    suggestions: read.filter((suggestion) => suggestion.rule === null || reaches.length > 0),
  };
}

function readReaches(value: readonly unknown[]): RuleReach[] {
  return value.flatMap((entry): RuleReach[] => {
    if (!isRecord(entry)) {
      return [];
    }

    const reach = text(entry, 'reach');
    const patterns = entry['patterns'];

    if (
      reach === null ||
      !REACHES.has(reach) ||
      !Array.isArray(patterns) ||
      patterns.length === 0 ||
      !patterns.every((pattern) => typeof pattern === 'string')
    ) {
      return [];
    }

    return [{ reach: reach as RuleReachKind, patterns: patterns as string[] }];
  });
}

/** What a request cannot be answered without. */
interface RequiredFields {
  readonly requestId: string;
  readonly expiresAt: string;
  readonly riskHint: RiskHint;
}

/** The fields a person needs in order to decide, or `null` when any is missing or unknown. */
function readRequired(payload: Readonly<Record<string, unknown>>): RequiredFields | null {
  const requestId = text(payload, 'requestId');
  // Required by the contract and checked here, even though the card names the request by its kind:
  // a frame missing it is a frame from something that is not this protocol.
  const title = text(payload, 'title');
  const expiresAt = text(payload, 'expiresAt');
  const riskHint = text(payload, 'riskHint');

  if (
    requestId === null ||
    title === null ||
    expiresAt === null ||
    riskHint === null ||
    !RISKS.has(riskHint)
  ) {
    return null;
  }

  return { requestId, expiresAt, riskHint: riskHint as RiskHint };
}

/**
 * The refusal of an answer of ours — one that arrived after the deadline had refused the request
 * (`PERMISSION_REQUEST_EXPIRED`), or after another device had answered it — or `null` when the frame
 * is not that (plan 09, S-61).
 */
export function answerRefusalOf(frame: Envelope, answerId: string): AppError | null {
  return frame.kind === 'error' && frame.correlationId === answerId
    ? toAppError({ error: frame.payload }, frame.traceId ?? answerId)
    : null;
}

/** The clients the contract names as where an answer came from. */
const ORIGINS = new Set<string>(['web', 'mobile']);

/**
 * The feature's model of a `permission.resolved` frame, or `null` when it is not one.
 *
 * The frame names only the request: which tool it was about is the request's, and the store fills it
 * in from the card it settles — a request a rule settled was never put to anybody, and has none.
 */
export function toOutcome(frame: Envelope): PermissionOutcome | null {
  const payload = frame.payload;

  if (frame.type !== PERMISSION_FRAMES.resolved || payload === undefined) {
    return null;
  }

  const requestId = text(payload, 'requestId');
  const decision = text(payload, 'decision');

  if (requestId === null || (decision !== 'allow' && decision !== 'deny')) {
    return null;
  }

  const resolvedFrom = text(payload, 'resolvedFrom');

  return {
    requestId,
    decision,
    auto: payload['auto'] === true,
    resolvedBy: text(payload, 'resolvedBy'),
    resolvedFrom: resolvedFrom !== null && ORIGINS.has(resolvedFrom) ? resolvedFrom : null,
    via: viaOf(text(payload, 'via')),
    // The tool it was about, when the server said — a request a rule settled was never asked here,
    // and this is the only way its tool's line learns how it ended (plan 10, B-20).
    toolUseId: text(payload, 'toolUseId'),
    answeredHere: false,
    // The questions are the card's, and the store fills them in from it; the answers are the frame's.
    interaction: null,
    answers: readAnswers(payload['answers']),
    answeredBy: readWorkflowRef(payload['answeredBy']),
  };
}

/** What answered without asking, as far as this build knows it. Anything else is no answer at all. */
const VIAS: readonly NonNullable<PermissionOutcome['via']>[] = [
  'rule',
  'allowAll',
  'readOnly',
  'sessionPolicy',
  'rulesOnly',
  'workflow',
];

function viaOf(value: string | null): PermissionOutcome['via'] {
  return VIAS.find((via) => via === value) ?? null;
}

/** The new deadline of a `permission.extended` frame, or `null` when it is not one. */
export function toExtension(
  frame: Envelope,
): { readonly requestId: string; readonly expiresAt: string } | null {
  return deadlineIn(frame, PERMISSION_FRAMES.extended);
}

/** The request and its new deadline a frame of [type] carries — `null` when it is not one. */
export function deadlineIn(
  frame: Envelope,
  type: string,
): { readonly requestId: string; readonly expiresAt: string } | null {
  const payload = frame.payload;
  if (frame.type !== type || payload === undefined) {
    return null;
  }
  const requestId = text(payload, 'requestId');
  const expiresAt = text(payload, 'expiresAt');
  return requestId === null || expiresAt === null ? null : { requestId, expiresAt };
}

/**
 * @param patternless whether a persisted scope may arrive without its `exact` pattern — when the
 *   server sends `reaches`, the patterns travel there
 */
function readSuggestions(value: unknown, patternless: boolean): readonly ScopeSuggestion[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry): ScopeSuggestion[] => {
    if (!isRecord(entry)) {
      return [];
    }

    const scope = text(entry, 'scope');
    const labelKey = text(entry, 'labelKey');

    // A scope this build cannot honour is dropped rather than offered: the server would refuse it,
    // and a button that always fails is worse than one that is not there.
    if (scope === null || labelKey === null || !SCOPES.has(scope)) {
      return [];
    }

    if (!PERSISTED.has(scope)) {
      return [{ scope: scope as PermissionScope, labelKey, rule: null }];
    }

    // "Don't ask again" without saying about what, or for how long, is the button the plan's R-02
    // is about. A persisted scope that arrives without its rule is not offered at all (S-67).
    const rule = readRuleOffer(entry, patternless);
    return rule === null ? [] : [{ scope: scope as PermissionScope, labelKey, rule }];
  });
}

function readRuleOffer(
  entry: Readonly<Record<string, unknown>>,
  patternless: boolean,
): RuleOffer | null {
  const pattern = text(entry, 'pattern');
  const lifetimeMs = entry['lifetimeMs'];

  return (pattern === null && !patternless) ||
    typeof lifetimeMs !== 'number' ||
    !Number.isInteger(lifetimeMs) ||
    lifetimeMs <= 0
    ? null
    : { pattern, lifetimeMs };
}
