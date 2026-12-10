/**
 * The handoff note (plan 34, B-04, D-06; proposal §9.3): what every batch session gives back, with a
 * **fixed shape** whatever the format of the work — the next batches read its summary, `repeat` reads
 * `remaining`, and the person reads the whole of it in the record of the run.
 *
 * It is text the agent wrote. A field longer than its ceiling is cut, never refused — the note has to
 * arrive (S-15); what is refused is a note of the wrong shape (S-11) or with questions a person could
 * not answer (S-10).
 */

/** Where the batch stands, by the session's account. */
export const HANDOFF_STATUSES = ['done', 'partial', 'blocked'] as const;

export type HandoffStatus = (typeof HANDOFF_STATUSES)[number];

/** The ceilings of a note: of each text, and of each list. */
export const HANDOFF_BOUNDS = {
  summary: 4_000,
  text: 2_000,
  path: 1_000,
  label: 200,
  filesChanged: 500,
  decisionsTaken: 50,
  remaining: 100,
  openIssues: 50,
  questions: 4,
  optionsMin: 2,
  optionsMax: 4,
} as const;

/** One question of `needsDecision` — what becomes a structured decision. */
export interface HandoffQuestion {
  readonly question: string;
  readonly options: readonly { readonly label: string; readonly description: string | null }[];
  readonly recommended: string | null;
  readonly why: string | null;
}

/** A note, checked and cut to its ceilings. */
export interface Handoff {
  readonly status: HandoffStatus;
  readonly summary: string;
  readonly filesChanged: readonly string[];
  readonly decisionsTaken: readonly string[];
  readonly remaining: readonly string[];
  readonly openIssues: readonly string[];
  readonly needsDecision: readonly HandoffQuestion[];
}

const TEXT = { type: 'text' } as const;
const TEXTS = { type: 'list', of: 'text' } as const;

/**
 * The note in the short dialect of structured output (plan 32, B-25) — what `output: handoff` stands
 * for: turned into the JSON Schema the engine answers against, and checked again on this side, by the
 * same code as any `output.schema`.
 */
export const HANDOFF_DIALECT: Readonly<Record<string, unknown>> = {
  status: {
    type: 'enum',
    enum: [...HANDOFF_STATUSES],
    description: 'done — the batch is finished; partial — part of it; blocked — needs a decision.',
  },
  summary: { ...TEXT, description: 'What this batch did, in a few sentences.' },
  filesChanged: { ...TEXTS, description: 'The files this batch changed.' },
  decisionsTaken: { ...TEXTS, description: 'Decisions taken alone, for a person to review.' },
  remaining: {
    ...TEXTS,
    description: 'What is still left of the whole work, named as the work itself names it.',
  },
  openIssues: { ...TEXTS, description: 'Problems left open.' },
  needsDecision: {
    type: 'list',
    description: 'At most four questions only a person can answer, each with two to four options.',
    of: {
      type: 'object',
      fields: {
        question: TEXT,
        options: {
          type: 'list',
          of: {
            type: 'object',
            fields: { label: TEXT, description: { ...TEXT, optional: true } },
          },
        },
        recommended: { ...TEXT, optional: true },
        why: { ...TEXT, optional: true },
      },
    },
  },
};

/** Why a note that held its schema still cannot be used: where, and what it should have been. */
export interface HandoffProblem {
  readonly field: string;
  readonly expected: string;
}

type Raw = Readonly<Record<string, unknown>>;

function cut(text: unknown, max: number): string {
  const value = typeof text === 'string' ? text : '';
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function texts(list: unknown, count: number, max: number): string[] {
  return (Array.isArray(list) ? list : []).slice(0, count).map((entry) => cut(entry, max));
}

function optionalText(value: unknown, max: number): string | null {
  return typeof value === 'string' ? cut(value, max) : null;
}

function questionOf(raw: Raw): HandoffQuestion {
  const options = Array.isArray(raw['options']) ? (raw['options'] as Raw[]) : [];
  return {
    question: cut(raw['question'], HANDOFF_BOUNDS.text),
    options: options.map((option) => ({
      label: cut(option['label'], HANDOFF_BOUNDS.label),
      description: optionalText(option['description'], HANDOFF_BOUNDS.text),
    })),
    recommended: optionalText(raw['recommended'], HANDOFF_BOUNDS.label),
    why: optionalText(raw['why'], HANDOFF_BOUNDS.text),
  };
}

/** What a list of questions breaks: more than four, or one with fewer than two or more than four options. */
function questionsProblem(questions: readonly HandoffQuestion[]): HandoffProblem | null {
  if (questions.length > HANDOFF_BOUNDS.questions) {
    return { field: 'needsDecision', expected: 'atMost4' };
  }
  const broken = questions.findIndex(
    (question) =>
      question.options.length < HANDOFF_BOUNDS.optionsMin ||
      question.options.length > HANDOFF_BOUNDS.optionsMax,
  );
  return broken === -1
    ? null
    : { field: `needsDecision[${String(broken)}].options`, expected: 'twoToFour' };
}

/**
 * The note of [raw] — already checked against {@link HANDOFF_DIALECT} —, cut to its ceilings; or the
 * problem a person could not get past: questions out of bounds (S-10).
 */
export function handoffOf(raw: Raw): Handoff | HandoffProblem {
  const questions = (
    Array.isArray(raw['needsDecision']) ? (raw['needsDecision'] as Raw[]) : []
  ).map(questionOf);
  const problem = questionsProblem(questions);
  if (problem !== null) {
    return problem;
  }
  return {
    status: raw['status'] as HandoffStatus,
    summary: cut(raw['summary'], HANDOFF_BOUNDS.summary),
    filesChanged: texts(raw['filesChanged'], HANDOFF_BOUNDS.filesChanged, HANDOFF_BOUNDS.path),
    decisionsTaken: texts(
      raw['decisionsTaken'],
      HANDOFF_BOUNDS.decisionsTaken,
      HANDOFF_BOUNDS.text,
    ),
    remaining: texts(raw['remaining'], HANDOFF_BOUNDS.remaining, HANDOFF_BOUNDS.text),
    openIssues: texts(raw['openIssues'], HANDOFF_BOUNDS.openIssues, HANDOFF_BOUNDS.text),
    needsDecision: questions,
  };
}

/** Whether [value] is a note rather than the problem of one. */
export function isHandoff(value: Handoff | HandoffProblem): value is Handoff {
  return 'status' in value;
}

/**
 * A `blocked` note that asks nothing (S-09): accepted, and left to the autonomy profile to decide what
 * happens to the batch — there is no question to put to anybody.
 */
export function awaitsProfile(handoff: Handoff): boolean {
  return handoff.status === 'blocked' && handoff.needsDecision.length === 0;
}
