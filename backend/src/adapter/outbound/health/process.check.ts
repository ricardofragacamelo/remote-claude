import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import v8 from 'node:v8';

import { HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type { HealthCheck } from '@application/diagnostics';
import type { HealthOutcome } from '@domain/diagnostics';
import { ownPackageVersion } from '../diag/installation-versions.reader';

/** Above this, the event loop answers late enough for a person to feel it (D-39). */
export const EVENT_LOOP_DELAY_WARN_MS = 200;

/** Above this share of the heap's ceiling, the next allocation may be the one that kills it (D-39). */
export const HEAP_WARN_RATIO = 0.9;

/** A delay of the histogram, in ms — `0` before it sampled anything (it answers `NaN` then). */
export function millisOf(nanoseconds: number): number {
  return Number.isNaN(nanoseconds) ? 0 : nanoseconds / 1e6;
}

/** What the process says of itself now. */
export interface ProcessReading {
  readonly version: string;
  readonly node: string;
  readonly uptimeSeconds: number;
  readonly pid: number;
  readonly rssBytes: number;
  readonly heapUsedBytes: number;
  readonly heapLimitBytes: number;
  /** The 99th percentile of the event loop's delay since the previous reading, in ms. */
  readonly eventLoopDelayMs: number;
}

/** How a reading is taken — injectable, so a test states the numbers. */
export type ProcessReader = () => ProcessReading;

/**
 * The real process: its versions, its memory, and the event loop's delay — a histogram sampled from
 * the moment it is built and reset at every reading, so a reading says "since the last check".
 */
export function nodeProcessReader(
  declared: string | null = ownPackageVersion(fileURLToPath(import.meta.url)).version,
): ProcessReader {
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  const version = declared ?? 'unknown';

  return () => {
    const memory = process.memoryUsage();
    const eventLoopDelayMs = millisOf(delay.percentile(99));
    delay.reset();

    return {
      version,
      node: process.versions.node,
      uptimeSeconds: Math.round(process.uptime()),
      pid: process.pid,
      rssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      heapLimitBytes: v8.getHeapStatistics().heap_size_limit,
      eventLoopDelayMs: Math.round(eventLoopDelayMs),
    };
  };
}

/**
 * `process` (plan 18, B-25): the versions of the backend and of Node, how long it has been up, its
 * memory and the event loop's delay. `warn` above the limits, with no reason of the catalogue: there
 * is nothing to configure, and the details say which. The pid and the memory are the operator's
 * (D-09).
 */
export class ProcessHealthCheck implements HealthCheck {
  readonly id = 'process';
  readonly category = 'server';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly read: ProcessReader) {}

  run(): Promise<HealthOutcome> {
    const reading = this.read();
    const strained =
      reading.eventLoopDelayMs > EVENT_LOOP_DELAY_WARN_MS ||
      reading.heapUsedBytes > reading.heapLimitBytes * HEAP_WARN_RATIO;
    const { version, node, uptimeSeconds, ...machine } = reading;

    return Promise.resolve({
      status: strained ? 'warn' : 'ok',
      messageKey: strained ? 'diagnostics.check.processStrained' : 'diagnostics.check.process',
      params: { version, node },
      details: { version, node, uptimeSeconds },
      operator: { details: machine },
    });
  }
}
