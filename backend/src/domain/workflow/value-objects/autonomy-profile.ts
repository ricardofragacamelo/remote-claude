/**
 * Who decides each kind of thing in a run (plan 34, B-22; proposal §9.7) — the table as data, in
 * three profiles, `balanced` by default (D-20). A workflow names a profile, and may write some of its
 * lines over (`autonomy: { profile: balanced, plans: human }`).
 */
export const AUTONOMY_PROFILES = ['supervised', 'balanced', 'autonomous'] as const;

export type AutonomyProfileName = (typeof AUTONOMY_PROFILES)[number];

/**
 * What each line may say. The lines that **never leave the person** — the planner's list, a tool
 * outside the rules, the budget — have one value only: they are written here, and no workflow writes
 * them over.
 */
export const AUTONOMY_CHOICES = {
  planner: ['human'],
  questions: ['human', 'responder'],
  plans: ['human', 'reviewer', 'reviewerThenHuman'],
  needsDecision: ['human', 'humanNonBlocking', 'responder'],
  verification: ['human', 'fix', 'fixAndRetry'],
  toolPermission: ['human'],
  restart: ['human', 'once'],
  budget: ['human'],
} as const;

export type AutonomyLine = keyof typeof AUTONOMY_CHOICES;

export type AutonomyChoice<L extends AutonomyLine> = (typeof AUTONOMY_CHOICES)[L][number];

/** The lines a workflow may write over: the others are the person's, always. */
export const AUTONOMY_WRITABLE: readonly AutonomyLine[] = [
  'questions',
  'plans',
  'needsDecision',
  'verification',
  'restart',
];

type Table = { readonly [L in AutonomyLine]: AutonomyChoice<L> };

const PROFILES: Readonly<Record<AutonomyProfileName, Table>> = {
  supervised: {
    planner: 'human',
    questions: 'human',
    plans: 'human',
    needsDecision: 'human',
    verification: 'human',
    toolPermission: 'human',
    restart: 'human',
    budget: 'human',
  },
  balanced: {
    planner: 'human',
    questions: 'responder',
    plans: 'reviewerThenHuman',
    needsDecision: 'humanNonBlocking',
    verification: 'fix',
    toolPermission: 'human',
    restart: 'human',
    budget: 'human',
  },
  autonomous: {
    planner: 'human',
    questions: 'responder',
    plans: 'reviewer',
    needsDecision: 'responder',
    verification: 'fixAndRetry',
    toolPermission: 'human',
    restart: 'once',
    budget: 'human',
  },
};

/** A workflow's profile, with the lines it wrote over. */
export interface AutonomyTable {
  readonly profile: AutonomyProfileName;
  readonly lines: Table;
  /** The lines the workflow wrote, not the profile. */
  readonly overridden: readonly AutonomyLine[];
}

/** The table a profile says, unchanged. */
export function profileTable(profile: AutonomyProfileName): AutonomyTable {
  return { profile, lines: PROFILES[profile], overridden: [] };
}

function isProfile(value: unknown): value is AutonomyProfileName {
  return typeof value === 'string' && (AUTONOMY_PROFILES as readonly string[]).includes(value);
}

function isChoice(line: AutonomyLine, value: unknown): boolean {
  return typeof value === 'string' && (AUTONOMY_CHOICES[line] as readonly string[]).includes(value);
}

/**
 * The table of the workflow's `autonomy` (S-137): a profile's name, or the profile and the lines it
 * writes over. Absent, `balanced`. What the schema refuses — an unknown profile, line or value —
 * never gets here; read defensively anyway, it falls back to the profile.
 */
export function autonomyOf(raw: unknown): AutonomyTable {
  if (raw === undefined || raw === null) {
    return profileTable('balanced');
  }
  if (isProfile(raw)) {
    return profileTable(raw);
  }
  const record = typeof raw === 'object' ? (raw as Readonly<Record<string, unknown>>) : {};
  const base = profileTable(isProfile(record['profile']) ? record['profile'] : 'balanced');
  const overridden = AUTONOMY_WRITABLE.filter((line) => isChoice(line, record[line]));
  const lines = { ...base.lines };
  for (const line of overridden) {
    (lines as Record<AutonomyLine, string>)[line] = record[line] as string;
  }
  return { profile: base.profile, lines, overridden };
}

/**
 * Who decides [line] in this run. Every choice is someone now: the responder and the reviewer of
 * plan 35 answer what the profile gives them (plan 35, B-18).
 */
export function decides<L extends AutonomyLine>(table: AutonomyTable, line: L): AutonomyChoice<L> {
  return table.lines[line];
}
