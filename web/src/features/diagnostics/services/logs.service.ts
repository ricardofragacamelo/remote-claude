import {
  isDiagnosticsCapabilitiesPayload,
  isDiagnosticsLogFacetsPayload,
  isDiagnosticsLogLevelPayload,
  isDiagnosticsLogPagePayload,
  isDiagnosticsLogTracePayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { filterQuery } from '../lib/log-filter';
import type {
  LogCapabilities,
  LogFacets,
  LogFilter,
  LogLevelState,
  LogPage,
  LogTrace,
} from '../types/logs';

/** How many lines a page of the screen asks for — a screenful many times over, well under the 1 000 the route allows. */
export const LOG_PAGE_LIMIT = 500;

/** Where a page starts: the newest lines, or those before or after a cursor. */
export type PageAnchor =
  { readonly before: string } | { readonly after: string } | Readonly<Record<string, never>>;

/**
 * An answer that is not the shape the contract promises becomes the unexpected error, with where it
 * came from as its trace — never a crash further down, in a component that trusted it.
 */
function checked<T>(payload: unknown, guard: (value: unknown) => value is T, origin: string): T {
  if (!guard(payload)) {
    throw new AppError('INTERNAL_ERROR', 'common.error.unexpected', origin);
  }

  return payload;
}

/**
 * Whether the caller operates this installation — and, for an operator, the backend's level and
 * what its buffer holds (plan 18, B-04). The one route of the logs open to everybody signed in.
 *
 * @throws {import('@/shared/api/errors').AppError} never a raw `Response`
 */
export async function fetchLogCapabilities(): Promise<LogCapabilities> {
  const payload = await api.get<unknown>('/diagnostics/capabilities');
  return checked(payload, isDiagnosticsCapabilitiesPayload, 'diagnostics-capabilities-shape');
}

/**
 * One page of the backend's log, oldest first — the newest lines, or those on one side of a cursor.
 *
 * @throws {import('@/shared/api/errors').AppError} `FORBIDDEN` for somebody who does not operate;
 *   `INVALID_INPUT` for a filter or a cursor the backend refuses
 */
export async function fetchLogPage(filter: LogFilter, anchor: PageAnchor = {}): Promise<LogPage> {
  const payload = await api.get<unknown>(
    `/diagnostics/logs${filterQuery(filter, { ...anchor, limit: LOG_PAGE_LIMIT })}`,
  );
  return checked(payload, isDiagnosticsLogPagePayload, 'diagnostics-logs-shape');
}

/** The modules, operations and levels of the lines `filter` matches, each with a count. */
export async function fetchLogFacets(filter: LogFilter): Promise<LogFacets> {
  const payload = await api.get<unknown>(`/diagnostics/logs/facets${filterQuery(filter)}`);
  return checked(payload, isDiagnosticsLogFacetsPayload, 'diagnostics-facets-shape');
}

/** Every line the buffer holds of one `traceId`, and its edges of I/O — empty for an unknown one. */
export async function fetchLogTrace(traceId: string): Promise<LogTrace> {
  const payload = await api.get<unknown>(`/diagnostics/logs/traces/${encodeURIComponent(traceId)}`);
  return checked(payload, isDiagnosticsLogTracePayload, 'diagnostics-trace-shape');
}

/** A file the export became: its bytes, and the name the backend gave it — the period in it. */
export interface LogExportFile {
  readonly blob: Blob;
  readonly name: string;
}

/** The name in a `content-disposition`, or `null` when it carries none. */
export function dispositionName(header: string | null): string | null {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header ?? '')?.[1];

  try {
    if (encoded !== undefined) {
      return decodeURIComponent(encoded);
    }
  } catch (error) {
    // Not a name the browser can decode: the plain one says the same, in ASCII.
    logger.debug({ op: 'diagnostics.export', err: String(error) }, 'export name undecodable');
  }

  return /filename="([^"]+)"/i.exec(header ?? '')?.[1] ?? null;
}

/**
 * The lines of `filter` as a file of JSON lines (plan 18, B-22, D-07) — the export the backend
 * writes to the trail before the first byte. A cut export says so in its last line.
 *
 * @throws {import('@/shared/api/errors').AppError} `SERVICE_UNAVAILABLE` when the trail is down —
 *   nothing is exported then
 */
export async function exportLogs(filter: LogFilter): Promise<LogExportFile> {
  const response = await api.bytes(`/diagnostics/logs/export${filterQuery(filter)}`);

  return {
    blob: response.blob,
    name: dispositionName(response.header('content-disposition')) ?? 'backend-log.ndjson',
  };
}

/** The backend's level in execution: what it is, what it was born with, since when and by whom. */
export async function fetchLogLevel(): Promise<LogLevelState> {
  const payload = await api.get<unknown>('/diagnostics/log-level');
  return checked(payload, isDiagnosticsLogLevelPayload, 'diagnostics-level-shape');
}

/** The backend at `level`, with no deadline — until "back to configured" or a restart (D-06). */
export async function changeLogLevel(level: LogLevelState['current']): Promise<LogLevelState> {
  const payload = await api.put<unknown>('/diagnostics/log-level', { level });
  return checked(payload, isDiagnosticsLogLevelPayload, 'diagnostics-level-shape');
}

/** The backend back at `LOG_LEVEL`. */
export async function revertLogLevel(): Promise<LogLevelState> {
  const payload = await api.delete<unknown>('/diagnostics/log-level');
  return checked(payload, isDiagnosticsLogLevelPayload, 'diagnostics-level-shape');
}
