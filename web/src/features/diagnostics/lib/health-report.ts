import type { TFunction } from 'i18next';

import type { LogCapabilities, LogEntry } from '../types/logs';
import type { HealthItem, HealthReport } from '../types/health';

/** What is put in the place of a secret the report would otherwise carry. */
export const REDACTED = '[REDACTED]';

/** Text shapes of a secret: a JWT, a bearer credential, and `token=`-like pairs. */
const SECRET_SHAPES: readonly (readonly [RegExp, string])[] = [
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, REDACTED],
  [/\b(Bearer)\s+[\w.~+/=-]+/gi, `$1 ${REDACTED}`],
  [
    /\b(access_token|refresh_token|id_token|token|secret|password|api[_-]?key)(["']?\s*[=:]\s*["']?)[^\s"'&,}]+/gi,
    `$1$2${REDACTED}`,
  ],
];

/**
 * The same redaction by shape the backend applies when a line is read (plan 18, B-13), applied once
 * more to the whole report before it leaves the screen (S-115): what the backend already redacted
 * stays redacted, and a shape that slipped into a field nobody expected does not get out.
 */
export function redactText(text: string): string {
  return SECRET_SHAPES.reduce((current, [shape, by]) => current.replace(shape, by), text);
}

/** What the report is made of — only what this person was sent. */
export interface ReportInput {
  readonly report: HealthReport;
  readonly capabilities: LogCapabilities | undefined;
  readonly versions: { readonly web: string; readonly backend: string | null };

  /** The last `warn+` lines of the backend — read for an operator only, ignored for anybody else. */
  readonly lines: readonly LogEntry[] | null;
  readonly generatedAt: Date;
}

/** The report as a document: versions, each check with its state and reason, and who asked. */
export interface DiagnosticReport {
  readonly generatedAt: string;
  readonly versions: { readonly web: string; readonly backend: string | null };
  readonly status: HealthReport['status'];
  readonly checkedAt: string;
  readonly operator: boolean;
  readonly capabilities: LogCapabilities | null;
  readonly checks: readonly Pick<
    HealthItem,
    'id' | 'category' | 'status' | 'reason' | 'messageKey' | 'params' | 'details'
  >[];
  readonly lines?: readonly LogEntry[];
}

/** Whether the person operates the installation — only then does a log line go in. */
function isOperator(input: ReportInput): boolean {
  return input.capabilities?.operator === true;
}

/**
 * The diagnostic report (plan 18, B-30): what goes with a request for help instead of a screenshot.
 * Built from what the backend already filtered by role — a root that is not this person's never
 * reached the screen —, with the log lines **only** for an operator.
 */
export function diagnosticReportOf(input: ReportInput): DiagnosticReport {
  const operator = isOperator(input);

  return {
    generatedAt: input.generatedAt.toISOString(),
    versions: input.versions,
    status: input.report.status,
    checkedAt: input.report.checkedAt,
    operator,
    capabilities: input.capabilities ?? null,
    checks: input.report.items.map(
      ({ id, category, status, reason, messageKey, params, details }) => ({
        id,
        category,
        status,
        ...(reason === undefined ? {} : { reason }),
        messageKey,
        params,
        ...(details === undefined ? {} : { details }),
      }),
    ),
    ...(operator && input.lines !== null ? { lines: input.lines } : {}),
  };
}

/** The report as JSON, redacted — what "download" saves. */
export function reportJson(report: DiagnosticReport): string {
  return redactText(JSON.stringify(report, null, 2));
}

/** One check as a line of the markdown: its state, its id, its reason, and what it says. */
function checkLine(t: TFunction, check: DiagnosticReport['checks'][number]): string {
  const reason = check.reason === undefined ? '' : ` (${check.reason})`;
  return `- **${check.status}** \`${check.id}\`${reason} — ${t(check.messageKey, check.params)}`;
}

/** The report as markdown, in the person's language, redacted — what "copy" puts on the clipboard. */
export function reportMarkdown(t: TFunction, report: DiagnosticReport): string {
  const lines = [
    `# ${t('diagnostics.report.heading')}`,
    '',
    t('diagnostics.report.generated', { at: report.generatedAt }),
    t('diagnostics.report.versions', {
      web: report.versions.web,
      backend: report.versions.backend ?? '—',
    }),
    t('diagnostics.report.summary', { status: report.status, at: report.checkedAt }),
    '',
    `## ${t('diagnostics.report.checks')}`,
    ...report.checks.map((check) => checkLine(t, check)),
  ];

  if (report.lines !== undefined) {
    lines.push('', `## ${t('diagnostics.report.lines')}`, '', '```');
    lines.push(
      ...report.lines.map((line) => `${line.time} ${line.level} ${line.op ?? ''} ${line.msg}`),
    );
    lines.push('```');
  }

  return redactText(lines.join('\n'));
}
