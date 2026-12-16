/** One invalid field, as the backend reported it. */
export interface AppErrorDetail {
  readonly field: string;
  readonly rule: string;
}

/**
 * A failure, in the shape the UI reacts to.
 *
 * The component branches on `code` and renders `t(messageKey, params)`. It never switches on an
 * HTTP status — that is transport, and it stops existing at this line.
 * See docs/architecture/shared/04-errors-and-http.md.
 */
export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly messageKey: string,
    readonly traceId: string,
    readonly params: Readonly<Record<string, unknown>> = {},
    readonly details: readonly AppErrorDetail[] = [],
  ) {
    super(`${code} (${traceId})`);
    this.name = 'AppError';
  }
}

/** What the backend sends when something fails. */
interface WireError {
  error?: {
    code?: unknown;
    messageKey?: unknown;
    traceId?: unknown;
    params?: unknown;
    details?: unknown;
  };
}

/** Bad gateway, unavailable, gateway timeout — what a proxy answers with nobody behind it. */
const GATEWAY_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

/**
 * The backend's error envelope as an `AppError`.
 *
 * Anything that does not look like the envelope — a proxy's HTML error page, a truncated body —
 * still has to become something the UI can show, so it becomes the unexpected error with whatever
 * trace we do have.
 *
 * [status] is what the HTTP answer came with, when there was one: a gateway status with no envelope
 * was said by what stands in front of the backend — it never got there, and that is what the person
 * reads, not that something broke.
 */
export function toAppError(body: unknown, fallbackTraceId: string, status?: number): AppError {
  const wire = (body as WireError | null)?.error;

  if (wire === undefined || typeof wire.code !== 'string' || typeof wire.messageKey !== 'string') {
    return withoutEnvelope(fallbackTraceId, status);
  }

  return new AppError(
    wire.code,
    wire.messageKey,
    typeof wire.traceId === 'string' ? wire.traceId : fallbackTraceId,
    isRecord(wire.params) ? wire.params : {},
    Array.isArray(wire.details) ? (wire.details as AppErrorDetail[]) : [],
  );
}

/** What an answer that is not the envelope means: nobody behind the gateway, or the unexpected. */
function withoutEnvelope(traceId: string, status: number | undefined): AppError {
  return status !== undefined && GATEWAY_STATUSES.has(status)
    ? toTransportError(traceId)
    : new AppError('INTERNAL_ERROR', 'common.error.unexpected', traceId);
}

/** A failure with no response at all: the network, or a timeout. */
export function toTransportError(traceId: string): AppError {
  return new AppError('NETWORK_UNREACHABLE', 'common.error.offline', traceId);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
