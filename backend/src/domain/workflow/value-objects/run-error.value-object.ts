/**
 * The errors a run of plan 32 raises (proposal §11.3; plan 32, B-23). Plan 34 adds its own
 * (`verificationFailed`, `noProgress`) to the same shape — the client draws a kind it does not know
 * generically.
 */
export const RUN_ERROR_KINDS = [
  'sessionFailed',
  'invalidOutput',
  'permissionDenied',
  'limitExceeded',
  'timeout',
  'interrupted',
  'noCapacity',
  'deliveryFailed',
  'definitionChanged',
  // Plan 34: the command of the project said no — its exit code, never its text (B-12).
  'verificationFailed',
  // Plan 34: the same failure twice, or a `repeat` whose work left does not shrink (B-14).
  'noProgress',
  // Plan 35: the answer did not fit the question asked, and the request went to the person (B-11).
  'invalidAnswer',
] as const;

export type RunErrorKind = (typeof RUN_ERROR_KINDS)[number];

/** The sentence of each kind — written out, so the catalogues can prove every one is translated. */
export const RUN_ERROR_MESSAGES: Readonly<Record<RunErrorKind, string>> = {
  sessionFailed: 'workflow.runError.sessionFailed',
  invalidOutput: 'workflow.runError.invalidOutput',
  permissionDenied: 'workflow.runError.permissionDenied',
  limitExceeded: 'workflow.runError.limitExceeded',
  timeout: 'workflow.runError.timeout',
  interrupted: 'workflow.runError.interrupted',
  noCapacity: 'workflow.runError.noCapacity',
  deliveryFailed: 'workflow.runError.deliveryFailed',
  definitionChanged: 'workflow.runError.definitionChanged',
  verificationFailed: 'workflow.runError.verificationFailed',
  noProgress: 'workflow.runError.noProgress',
  invalidAnswer: 'workflow.runError.invalidAnswer',
};

/** The remediations this plan applies. The others of the catalogue are offered once a plan brings them. */
export const PLAN_32_REMEDIATIONS = [
  'retry',
  'stop',
  'raiseLimitAndContinue',
  'resumeConversation',
  'resumeWithOldVersion',
] as const;

export type Remediation = (typeof PLAN_32_REMEDIATIONS)[number];

/**
 * The remediation plan 37 brings (D-17): `ignoreAndContinue` — the step that could not deliver is
 * `skipped`, with its reason, and the run goes on by its `next`, as a skipped batch does.
 */
export const PLAN_37_REMEDIATIONS = ['ignoreAndContinue'] as const;

/**
 * What each kind offers by default, in the order of the proposal's catalogue. Only the ones a plan
 * applies are offered ({@link offeredRemediations}); `stop` is always among them, so an error is
 * never a dead end.
 */
export const DEFAULT_REMEDIATIONS: Readonly<Record<RunErrorKind, readonly string[]>> = {
  sessionFailed: ['retry', 'resumeConversation', 'takeOver', 'stop'],
  invalidOutput: ['retry', 'retryWithGuidance', 'skipItem'],
  permissionDenied: ['grantRuleAndRetry', 'retryWithGuidance', 'skipItem', 'takeOver'],
  limitExceeded: ['raiseLimitAndContinue', 'stop'],
  timeout: ['retry', 'skipItem', 'stop'],
  interrupted: ['resumeConversation', 'retry', 'stop'],
  noCapacity: ['retry'],
  deliveryFailed: ['retry', 'ignoreAndContinue'],
  definitionChanged: ['resumeWithOldVersion', 'editAndResume', 'stop'],
  verificationFailed: [
    'retryWithGuidance',
    'retry',
    'skipItem',
    'takeOver',
    'resumeFrom',
    'editAndResume',
    'stop',
  ],
  invalidAnswer: ['stop'],
  noProgress: ['retryWithGuidance', 'skipItem', 'takeOver', 'resumeFrom', 'editAndResume', 'stop'],
};

/** The limits a `limitExceeded` names in `params.limit`. */
export type ExceededLimit = 'maxCostUsd' | 'timeout' | 'maxSessions' | 'maxVisits';

/** An error of a run, in the one shape every step uses (§11.3). */
export interface RunError {
  readonly kind: RunErrorKind;
  readonly messageKey: string;
  readonly params: Readonly<Record<string, string | number | boolean>>;
  /** The excerpt that explains it — text, never markup, never a prompt. */
  readonly details: string | null;
  readonly log: string | null;
  readonly diagnosis: Readonly<Record<string, unknown>> | null;
  readonly remediations: readonly string[];
  /** Whether it still waits for a remediation. */
  readonly open: boolean;
}

/** What decides which remediations an error offers. */
export interface RemediationContext {
  /** The remediations the installation applies. */
  readonly available: readonly string[];
  /** What the step restricts them to, when it does (§11.3). */
  readonly allowed: readonly string[] | null;
  /** Whether the conversation of the failed step can be opened again — a conversation, and `resume`. */
  readonly canResume: boolean;
  /**
   * Whether the failed step runs inside a batch: `false` takes "skip the batch" away from a step
   * that has none (plan 34, D-98); absent, nothing is taken away.
   */
  readonly inBatch?: boolean;
}

/** The remediations an error of [kind] offers in [context]: the default, narrowed; `stop` last, always. */
export function offeredRemediations(
  kind: RunErrorKind,
  context: RemediationContext,
): readonly string[] {
  const offered = DEFAULT_REMEDIATIONS[kind].filter(
    (remediation) =>
      context.available.includes(remediation) &&
      (context.allowed === null || context.allowed.includes(remediation)) &&
      (remediation !== 'resumeConversation' || context.canResume) &&
      (remediation !== 'skipItem' || context.inBatch !== false) &&
      remediation !== 'stop',
  );
  return [...offered, 'stop'];
}

/**
 * What a `diagnose` said of an error (plan 34, B-15): the probable cause and what points to it, how
 * sure, the remediation it suggests — one the error offers, or none (S-80) — and the guidance a
 * person may send as it is.
 */
export interface RunDiagnosis {
  readonly probableCause: string;
  readonly evidence: readonly string[];
  readonly confidence: 'high' | 'medium' | 'low';
  readonly suggestedRemediation: string | null;
  readonly guidance: string;
}

/** What the engine knows of an error when it raises one. */
export interface RunErrorDraft {
  readonly kind: RunErrorKind;
  readonly params?: Readonly<Record<string, string | number | boolean>>;
  readonly details?: string | null;
  /** The log of the run that explains it — a verification's (plan 34). */
  readonly log?: string | null;
  readonly diagnosis?: RunDiagnosis | null;
}

/** An open error of [draft], with its message key and the remediations [context] offers. */
export function runError(draft: RunErrorDraft, context: RemediationContext): RunError {
  const remediations = offeredRemediations(draft.kind, context);
  return {
    kind: draft.kind,
    messageKey: RUN_ERROR_MESSAGES[draft.kind],
    params: draft.params ?? {},
    details: draft.details ?? null,
    log: draft.log ?? null,
    diagnosis: diagnosisWithin(draft.diagnosis ?? null, remediations),
    remediations,
    open: true,
  };
}

/** [diagnosis] with a suggestion only when the error offers it (S-80) — the rest of it stays. */
function diagnosisWithin(
  diagnosis: RunDiagnosis | null,
  offered: readonly string[],
): Readonly<Record<string, unknown>> | null {
  if (diagnosis === null) {
    return null;
  }
  const suggested = diagnosis.suggestedRemediation;
  return {
    ...diagnosis,
    suggestedRemediation: suggested !== null && offered.includes(suggested) ? suggested : null,
  };
}

/** [error], closed — remedied, or the run it belonged to ended. */
export function closedError(error: RunError): RunError {
  return { ...error, open: false };
}

/** Reads an error back from what the timeline keeps; `null` for anything that is not one. */
export function runErrorOf(raw: Readonly<Record<string, unknown>> | null): RunError | null {
  if (raw === null || typeof raw['kind'] !== 'string' || !Array.isArray(raw['remediations'])) {
    return null;
  }
  return raw as unknown as RunError;
}
