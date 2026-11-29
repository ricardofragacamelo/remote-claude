import type { ExportLevel, ExportRow } from '@application/usage';
import { TOKEN_CATEGORIES } from '@domain/usage';

/** What opens a UTF-8 file so that a spreadsheet in pt-BR reads the accents right (D-10). */
export const BOM = '﻿';

/** A cell a spreadsheet would read as a formula — `=`, `+`, `-`, `@`, a tab or a carriage return. */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One text cell, safe: a value that would start a formula gets a `'` in front (S-50), and a cell
 * with a comma, a quote or a line break is quoted, its quotes doubled (RFC 4180, S-49).
 */
export function textCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** One line of cells, ended as RFC 4180 says: CRLF. */
function line(cells: readonly string[]): string {
  return `${cells.join(',')}\r\n`;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterOf(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
      timeZoneName: 'longOffset',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** [instant] as ISO 8601 in [timeZone], with its offset: `2026-11-29T23:30:00.000-03:00`. */
export function isoWithOffset(instant: Date, timeZone: string): string {
  const parts = formatterOf(timeZone).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  const offset = part('timeZoneName').replace('GMT', '');

  return (
    `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}:` +
    `${part('second')}.${part('fractionalSecond')}${offset === '' ? '+00:00' : offset}`
  );
}

const TOKEN_HEADERS = TOKEN_CATEGORIES.map((category) => category);

/** The header line of an export at [level]. */
export function headerOf(level: ExportLevel): string {
  return line(
    level === 'turn'
      ? [
          'completedAt',
          'turnId',
          'sessionId',
          'engine',
          'conversationId',
          'folder',
          'model',
          'outcome',
          'costBasis',
          ...TOKEN_HEADERS,
          'costUsd',
        ]
      : ['day', 'folder', 'model', 'turns', ...TOKEN_HEADERS, 'costUsd'],
  );
}

/** The cells of a row at the level of the turn. */
function turnCells(row: ExportRow, timeZone: string): string[] {
  return [
    row.completedAt === null ? '' : isoWithOffset(row.completedAt, timeZone),
    textCell(row.turnId ?? ''),
    textCell(row.sessionId ?? ''),
    textCell(row.engine ?? ''),
    textCell(row.conversationId ?? ''),
    textCell(row.folder),
    textCell(row.model),
    textCell(row.outcome ?? ''),
    textCell(row.costBasis ?? ''),
  ];
}

/** The cells of a row at the level of the day. */
function dayCells(row: ExportRow): string[] {
  return [row.day ?? '', textCell(row.folder), textCell(row.model), String(row.turns)];
}

/** One row of an export as a line — counts as plain numbers, the cost with its decimal point. */
export function rowLine(row: ExportRow, level: ExportLevel, timeZone: string): string {
  const tokens = TOKEN_CATEGORIES.map((category) => String(row.tokens[category] ?? ''));
  const head = level === 'turn' ? turnCells(row, timeZone) : dayCells(row);
  return line([...head, ...tokens, row.cost?.toWire() ?? '']);
}
