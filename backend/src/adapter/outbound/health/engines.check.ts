import { ENGINE_HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type {
  EngineHealthExtension,
  EngineLabel,
  EngineLogin,
  HealthCheck,
} from '@application/diagnostics';
import type { AgentEnginePort } from '@application/session';
import type { EngineHealthReason, HealthOutcome } from '@domain/diagnostics';

/**
 * `engine:<id>` (plan 18, B-26, D-17): one item per enabled engine, from what the engine port's
 * `describe()` says — the same state as `GET /engines`. Not installed, or not runnable, is
 * `HEALTH_AGENT_NOT_INSTALLED` (S-100); not signed in is `HEALTH_AGENT_NOT_AUTHENTICATED` (S-101) —
 * from `describe()` when the engine can tell for free, and otherwise from the login check its
 * extension registered (plan 13's, for one of them — S-135). What to do is the extension's text.
 *
 * The core knows no engine's name, CLI nor configuration directory: it says `params.agent`, the
 * engine's own display name, and nothing else of it.
 */
export class EngineHealthCheck implements HealthCheck {
  readonly id: string;
  readonly category = 'engine';
  readonly timeoutMs = ENGINE_HEALTH_CHECK_TIMEOUT_MS;

  constructor(
    private readonly port: Pick<AgentEnginePort, 'describe'>,
    readonly engine: EngineLabel,
    private readonly extension: EngineHealthExtension | null,
  ) {
    this.id = `engine:${engine.id}`;
  }

  async run(): Promise<HealthOutcome> {
    const description = await this.port.describe();
    const params = { agent: description.displayName, version: description.version ?? '' };
    const details = {
      state: description.state,
      version: description.version,
      authenticated: description.authenticated,
    };

    if (description.version === null) {
      return this.failing('HEALTH_AGENT_NOT_INSTALLED', params, details);
    }
    if (description.state !== 'available') {
      return {
        status: 'fail',
        messageKey: 'diagnostics.check.engineUnavailable',
        params,
        details: { ...details, cause: description.reason },
      };
    }

    const login = await this.login(description.authenticated);
    if (login === 'loginRequired') {
      return this.failing('HEALTH_AGENT_NOT_AUTHENTICATED', params, { ...details, login });
    }

    return {
      status: 'ok',
      messageKey:
        login === 'ready' ? 'diagnostics.check.engine' : 'diagnostics.check.engineLoginUnknown',
      params,
      details: { ...details, login },
    };
  }

  /** `describe()`'s word when it has one; the extension's login check when it cannot tell. */
  private async login(authenticated: boolean | null): Promise<EngineLogin> {
    if (authenticated !== null) {
      return authenticated ? 'ready' : 'loginRequired';
    }
    return (await this.extension?.login()) ?? 'unknown';
  }

  private failing(
    reason: EngineHealthReason,
    params: Readonly<Record<string, string>>,
    details: Readonly<Record<string, unknown>>,
  ): HealthOutcome {
    const fixKey = this.extension?.fixKeyOf(reason);

    return {
      status: 'fail',
      reason,
      params,
      details,
      ...(fixKey === undefined ? {} : { fixKey }),
    };
  }
}
