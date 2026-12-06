import type { InvocationView } from '@application/audit';
import { toInvocationDto } from './audit-timeline.dto';

/** The columns of the CSV, in order. */
export const CSV_COLUMNS = [
  'at',
  'id',
  'sessionId',
  'folder',
  'kind',
  'tool',
  'decision',
  'outcome',
  'durationMs',
  'exitCode',
  'input',
] as const;

/** A cell a spreadsheet would read as a formula — `=`, `+`, `-`, `@`, a tab or a CR first (S-130). */
const FORMULA = /^[=+\-@\t\r]/;

/** One cell of the CSV: neutralised against formulas, quoted when it has to be. */
export function csvCell(value: string | number | null): string {
  const text = value === null ? '' : String(value);
  const safe = FORMULA.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The header line of the CSV. */
export function csvHeader(): string {
  return `${CSV_COLUMNS.join(',')}\r\n`;
}

/** One invocation as a line of CSV — the input, as JSON, in its cell. */
export function csvLine(view: InvocationView): string {
  const cells = [
    view.at.toISOString(),
    view.id,
    view.sessionId,
    view.folder,
    view.tool.kind,
    view.tool.origin.native,
    view.decision.state,
    view.outcome.state,
    view.outcome.durationMs,
    view.outcome.exitCode,
    JSON.stringify(view.input),
  ];
  return `${cells.map(csvCell).join(',')}\r\n`;
}

/** One invocation as a line of JSON Lines — the same invocation the list's page carries. */
export function jsonLine(view: InvocationView): string {
  return `${JSON.stringify(toInvocationDto(view))}\n`;
}
