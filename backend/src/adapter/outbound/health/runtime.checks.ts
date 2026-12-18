import { HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type {
  GatewayCensus,
  HealthCheck,
  MailConfiguration,
  PushConfiguration,
  SessionCensus,
} from '@application/diagnostics';
import type { HealthAddendum, HealthOutcome } from '@domain/diagnostics';

/**
 * `sessions` (plan 18, B-25): the live sessions against the ceiling the RAM gave at boot (plan 05,
 * D-01) — at the ceiling, `warn` with the ceiling and the use, because the next session will be
 * refused; one below, `ok` (S-95). Everybody sees the totals; each user their own count; the
 * operator who holds how many (D-09).
 */
export class SessionsHealthCheck implements HealthCheck {
  readonly id = 'sessions';
  readonly category = 'resources';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly census: SessionCensus) {}

  run(): Promise<HealthOutcome> {
    const live = this.census.size();
    const limit = this.census.capacity;
    const bySubject = countBy(this.census.owners());
    const owned = new Map<string, HealthAddendum>(
      [...bySubject].map(([subject, mine]) => [subject, { details: { mine } }]),
    );
    const outcome = {
      params: { live, limit },
      details: { live, limit },
      operator: {
        details: {
          perSessionMegabytes: Math.round(this.census.perSessionBytes / 1024 ** 2),
          bySubject: Object.fromEntries(bySubject),
        },
      },
      owned,
    };

    return Promise.resolve(
      live >= limit
        ? { ...outcome, status: 'warn', reason: 'HEALTH_SESSIONS_AT_LIMIT' }
        : { ...outcome, status: 'ok', messageKey: 'diagnostics.check.sessions' },
    );
  }
}

function countBy(subjects: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const subject of subjects) {
    counts.set(subject, (counts.get(subject) ?? 0) + 1);
  }
  return counts;
}

/** `gateway` (plan 18, B-25): the sockets open, and the sessions they are attached to. */
export class GatewayHealthCheck implements HealthCheck {
  readonly id = 'gateway';
  readonly category = 'server';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly gateway: GatewayCensus) {}

  run(): Promise<HealthOutcome> {
    const census = this.gateway.census();

    return Promise.resolve({
      status: 'ok',
      messageKey: 'diagnostics.check.gateway',
      params: { connections: census.connections },
      operator: { details: { ...census } },
    });
  }
}

/**
 * `push` (plan 18, B-25): whether the credential the configuration points at is there and reads —
 * without it, a phone is never told of a permission waiting (S-96). Everything else works.
 */
export class PushHealthCheck implements HealthCheck {
  readonly id = 'push';
  readonly category = 'mobile';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly push: PushConfiguration) {}

  async run(): Promise<HealthOutcome> {
    return (await this.push.isConfigured())
      ? { status: 'ok', messageKey: 'diagnostics.check.push' }
      : { status: 'warn', reason: 'HEALTH_PUSH_UNCONFIGURED' };
  }
}

/**
 * `mail` (plan 37, B-07, S-40): whether the SMTP server is set and its password file reads — without
 * connecting to it on every reading. Not set is neutral (`skipped`): mail is optional, and nothing
 * else depends on it; set with a password that does not read is `fail`, because every workflow that
 * mails then fails at the step.
 */
export class MailHealthCheck implements HealthCheck {
  readonly id = 'mail';
  readonly category = 'server';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly mail: MailConfiguration) {}

  async run(): Promise<HealthOutcome> {
    const readiness = await this.mail.readiness();
    if (readiness === 'off') {
      return { status: 'skipped', messageKey: 'diagnostics.check.mailOff' };
    }
    return readiness === 'ready'
      ? { status: 'ok', messageKey: 'diagnostics.check.mail' }
      : { status: 'fail', reason: 'HEALTH_MAIL_PASSWORD_UNREADABLE' };
  }
}
