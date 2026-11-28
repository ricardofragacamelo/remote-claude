import { HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type {
  AllowlistInspector,
  HealthCheck,
  IdentityProbe,
  InspectedRoot,
} from '@application/diagnostics';
import type { HealthAddendum, HealthOutcome } from '@domain/diagnostics';

/**
 * `allowlist` (plan 18, B-25): the file read again **now** — the running backend keeps the list it
 * loaded, and a file edited into nonsense since is what the next `SIGHUP` would refuse (S-93) — and
 * every root the backend runs with checked on the disk (S-94).
 *
 * A root that went missing names itself to whoever it is declared for and to the operator; anybody
 * else learns only that some root is missing, never which (D-09).
 */
export class AllowlistHealthCheck implements HealthCheck {
  readonly id = 'allowlist';
  readonly category = 'access';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly inspector: AllowlistInspector) {}

  async run(): Promise<HealthOutcome> {
    const inspection = await this.inspector.inspect();

    if (!inspection.readable) {
      return {
        status: 'fail',
        reason: 'HEALTH_ALLOWLIST_INVALID',
        operator: { details: { problems: inspection.problems } },
      };
    }

    const missing = inspection.roots.filter((root) => !root.present);
    if (missing.length === 0) {
      return {
        status: 'ok',
        messageKey: 'diagnostics.check.allowlist',
        params: { roots: inspection.roots.length },
      };
    }

    return {
      status: 'warn',
      reason: 'HEALTH_ALLOWLIST_ROOT_MISSING',
      params: { missing: missing.length },
      operator: { params: { names: missing.map((root) => root.path).join(', ') } },
      owned: ownedNames(missing),
    };
  }
}

/** Each user's own missing roots, by subject. */
function ownedNames(missing: readonly InspectedRoot[]): ReadonlyMap<string, HealthAddendum> {
  const bySubject = new Map<string, string[]>();
  for (const root of missing) {
    for (const user of root.users) {
      bySubject.set(user, [...(bySubject.get(user) ?? []), root.path]);
    }
  }

  return new Map(
    [...bySubject].map(([subject, paths]) => [subject, { params: { names: paths.join(', ') } }]),
  );
}

/**
 * `identity` (plan 18, B-25): the provider's discovery asked now, not the copy the backend keeps for
 * an hour (S-97). The issuer and the age of the signing keys are the operator's; the provider is never
 * named — only configured.
 */
export class IdentityHealthCheck implements HealthCheck {
  readonly id = 'identity';
  readonly category = 'access';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly identity: IdentityProbe) {}

  async run(): Promise<HealthOutcome> {
    const { reachable, issuer, keysAgeMs } = await this.identity.probe();
    const operator = {
      details: {
        issuer,
        keysAgeSeconds: keysAgeMs === null ? null : Math.round(keysAgeMs / 1_000),
      },
    };

    return reachable
      ? { status: 'ok', messageKey: 'diagnostics.check.identity', operator }
      : { status: 'fail', reason: 'HEALTH_IDENTITY_UNREACHABLE', operator };
  }
}
