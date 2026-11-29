import { json, Router } from 'express';
import type { Request, Response } from 'express';
import type { INestApplication } from '@nestjs/common';

import { PUSH_READINESS } from '@application/auth';
import type { PushReadiness } from '@application/auth';
import { ALLOWLIST_INSPECTOR, IDENTITY_PROBE } from '@application/diagnostics';
import type { AllowlistInspector, IdentityProbe } from '@application/diagnostics';
import { DATABASE_PROBE } from '@application/health';
import type { DatabaseProbe } from '@application/health';
import { EngineRegistry } from '@application/session';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** Where the suite reaches the knobs of the diagnostics — on the scripted entry point only. */
export const DIAGNOSTICS_DOOR_PATH = '/e2e/diagnostics';

/**
 * The dependencies a check of the health can be made to find out of reach, one at a time (plan 18,
 * B-34, S-121, S-157): the database, the allowlist file, the default agent's CLI, the push credential
 * and the identity provider.
 */
export const FAULTS = ['database', 'allowlist', 'agent', 'push', 'identity'] as const;

export type Fault = (typeof FAULTS)[number];

/** The most lines one burst writes — a typo in a spec never fills the disk of the machine. */
const BURST_MAX_LINES = 20_000;

/** The widest filler line: under the buffer's ceiling per line (16 KB), so none of them is cut. */
const FILLER_MAX_BYTES = 15_000;

/** A tag names one burst in its lines — what a spec searches for, so it reads only its own. */
const BURST_TAG = /^[a-z0-9-]{1,64}$/;

/** What one burst writes. */
interface Burst {
  readonly tag: string;
  /** `info` lines of `op` `e2e.burst`, numbered and tagged — what a follow filtered to them receives. */
  readonly lines: number;
  /** `debug` lines of `op` `e2e.filler`, written first, wide enough to push the older lines out. */
  readonly fillerLines: number;
  readonly fillerBytes: number;
}

/**
 * The knobs of plan 18's end-to-end suite, served beside the product by the scripted entry point:
 *
 * - `PUT /health-faults` — `{ failing: Fault[] }` — makes each named dependency answer as if it were
 *   gone, until the next `PUT`; `GET /health-faults` answers which are. Nothing of the product is
 *   replaced: the check runs, reads its port and judges — only the port's answer is the fake's, the way
 *   a database that stopped answers `SELECT 1`. No container of the stack is ever stopped, so a spec
 *   never waits on Docker (B-34).
 * - `POST /log-burst` — writes a burst through the product's own logger, synchronously: `fillerLines`
 *   wide `debug` lines that push what came before out of the buffer — the `gap` of a follow — and then
 *   `lines` numbered `info` lines, the load a follow has to carry to the screen (B-33, S-119).
 *
 * Only `scripted-main.ts` mounts it: the product's entry point has no way to reach any of this.
 */
export function diagnosticsDoor(app: INestApplication): Router {
  const faults = new Set<Fault>();
  const logger = app.get<Logger>(LOGGER, { strict: false });
  faultable(app, faults);

  const router = Router();
  router.use(json());

  router.get('/health-faults', (_request: Request, response: Response) => {
    response.json({ failing: [...faults] });
  });

  router.put('/health-faults', (request: Request, response: Response) => {
    const failing = (request.body as { failing?: unknown }).failing;

    if (!Array.isArray(failing) || !failing.every(isFault)) {
      response.status(400).json({ error: `failing must list some of ${FAULTS.join(', ')}` });
      return;
    }

    faults.clear();
    failing.forEach((fault) => faults.add(fault));
    logger.info(
      { op: 'e2e.healthFaults', layer: 'adapter', failing },
      'the suite changed which dependencies answer as gone',
    );
    response.json({ failing: [...faults] });
  });

  router.post('/log-burst', (request: Request, response: Response) => {
    const burst = burstOf(request.body);

    if (burst === null) {
      response.status(400).json({
        error: 'tag is a short slug; lines, fillerLines and fillerBytes are bounded integers',
      });
      return;
    }

    writeBurst(logger, burst);
    response.status(201).json(burst);
  });

  return router;
}

function isFault(value: unknown): value is Fault {
  return typeof value === 'string' && (FAULTS as readonly string[]).includes(value);
}

function boundedInteger(value: unknown, max: number): number | null {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max
    ? (value as number)
    : null;
}

function burstOf(body: unknown): Burst | null {
  const raw = (body ?? {}) as Record<string, unknown>;
  const lines = boundedInteger(raw['lines'], BURST_MAX_LINES);
  const fillerLines = boundedInteger(raw['fillerLines'], BURST_MAX_LINES);
  const fillerBytes = boundedInteger(raw['fillerBytes'], FILLER_MAX_BYTES);
  const tag = raw['tag'];

  return typeof tag !== 'string' ||
    !BURST_TAG.test(tag) ||
    lines === null ||
    fillerLines === null ||
    fillerBytes === null
    ? null
    : { tag, lines, fillerLines, fillerBytes };
}

/** The burst, in one go: nothing else runs on the event loop until the last line is written. */
function writeBurst(logger: Logger, burst: Burst): void {
  const padding = 'x'.repeat(burst.fillerBytes);

  for (let index = 1; index <= burst.fillerLines; index += 1) {
    logger.debug({ op: 'e2e.filler', layer: 'adapter', index, padding }, 'e2e filler line');
  }

  for (let index = 1; index <= burst.lines; index += 1) {
    logger.info(
      { op: 'e2e.burst', layer: 'adapter', tag: burst.tag, index, of: burst.lines },
      `e2e burst ${burst.tag} line ${String(index)} of ${String(burst.lines)}`,
    );
  }
}

/**
 * Puts each faultable port behind the switch: while its fault is on, it answers what the real
 * dependency answers once it is gone; otherwise it is the product's port, untouched.
 */
function faultable(app: INestApplication, faults: ReadonlySet<Fault>): void {
  const database = app.get<DatabaseProbe>(DATABASE_PROBE, { strict: false });
  const reachable = database.isReachable.bind(database);
  database.isReachable = () => (faults.has('database') ? Promise.resolve(false) : reachable());

  const allowlist = app.get<AllowlistInspector>(ALLOWLIST_INSPECTOR, { strict: false });
  const inspect = allowlist.inspect.bind(allowlist);
  allowlist.inspect = () =>
    faults.has('allowlist')
      ? Promise.resolve({
          readable: false,
          roots: [],
          problems: ['the end-to-end suite made the allowlist file unreadable'],
        })
      : inspect();

  const push = app.get<PushReadiness>(PUSH_READINESS, { strict: false });
  const configured = push.isConfigured.bind(push);
  push.isConfigured = () => (faults.has('push') ? Promise.resolve(false) : configured());

  const identity = app.get<IdentityProbe>(IDENTITY_PROBE, { strict: false });
  const probe = identity.probe.bind(identity);
  identity.probe = async () => {
    const answer = await probe();
    return faults.has('identity') ? { ...answer, reachable: false, keysAgeMs: null } : answer;
  };

  // The default agent, as `describe()` says it once its CLI is gone: no version to report.
  const agent = app.get(EngineRegistry, { strict: false }).default;
  const describe = agent.describe.bind(agent);
  agent.describe = async () => {
    const description = await describe();
    return faults.has('agent') ? { ...description, version: null } : description;
  };
}
