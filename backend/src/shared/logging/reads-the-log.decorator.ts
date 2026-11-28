import { SetMetadata } from '@nestjs/common';

/** Where a route says it serves the backend's own log. */
export const READS_THE_LOG = Symbol('readsTheLog');

/**
 * This route serves lines of the backend's own log (plan 18, B-10, R-02): **who reads the log does
 * not log what it read**. The I/O log of the route keeps its metadata — the path with the filter and
 * the cursors, how many lines went, the status, the `durationMs` — and never the text of the search,
 * which may be the very thing being looked for, nor the lines served: those would go into the buffer,
 * the next read would serve them again, and the log would grow by reading itself (S-25).
 */
export const ReadsTheLog = (): MethodDecorator => SetMetadata(READS_THE_LOG, true);
