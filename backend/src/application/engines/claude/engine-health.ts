import { ENGINE_HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type {
  EngineHealthExtension,
  EngineLabel,
  EngineLogin,
  HealthCheck,
} from '@application/diagnostics';
import type { EngineHealthReason, HealthOutcome } from '@domain/diagnostics';
import { accountStateOf, claudeHealthFixKey } from '@domain/engines/claude';
import type { ClaudeInstallationCatalog } from './installation-catalog';
import type { InstallationFacts } from './ports/installation.ports';

/**
 * `claude.installation` (plan 18, B-26, D-17): what only Claude has, in the engine's own group of the
 * report — the SDK and the CLI it pins, the `claude` on `PATH` and whether it differs, and the
 * configuration directory the CLI reads (`CLAUDE_CONFIG_DIR` set to nothing is no
 * `CLAUDE_CONFIG_DIR` at all, as plan 04 fixed). Where the CLI and that directory are is the
 * operator's. Read without spawning a session: the facts keep what `claude --version` said.
 */
export class ClaudeInstallationHealthCheck implements HealthCheck {
  readonly id = 'claude.installation';
  readonly category = 'engine';
  readonly timeoutMs = ENGINE_HEALTH_CHECK_TIMEOUT_MS;

  constructor(
    readonly engine: EngineLabel,
    private readonly facts: InstallationFacts,
    private readonly cliDirectory: string | null,
  ) {}

  async run(): Promise<HealthOutcome> {
    const pathCli = await this.facts.pathCli();
    const sdk = this.facts.agentSdk.version ?? '';
    const cli = this.facts.bundledCli.version ?? '';

    return {
      status: 'ok',
      messageKey: 'engines.claude.health.installation',
      params: { sdk, cli },
      details: {
        sdk: this.facts.agentSdk,
        cli: this.facts.bundledCli,
        pathCli: {
          ...pathCli,
          differs: pathCli.version !== null && cli !== '' && pathCli.version !== cli,
        },
        configDirFromEnvironment: this.facts.configDir.fromEnvironment,
      },
      operator: {
        details: { cliDirectory: this.cliDirectory, configDir: this.facts.configDir.path },
      },
    };
  }
}

/**
 * What the Claude extension adds to the health of the installation (plan 18, B-26, D-15): the "what
 * to do" of the core's neutral reasons, in Claude's words; the login as plan 13's diagnostic reads it
 * — the last answer the installation gave, never a probe of its own, so a check that runs every
 * minute spends nothing (S-135); and its own check.
 */
export function claudeEngineHealth(
  engine: EngineLabel,
  catalog: Pick<ClaudeInstallationCatalog, 'latest'>,
  facts: InstallationFacts,
  cliDirectory: string | null,
): EngineHealthExtension {
  return {
    engine: engine.id,
    fixKeyOf: (reason: EngineHealthReason) => claudeHealthFixKey(reason),
    login: (): Promise<EngineLogin> => {
      const latest = catalog.latest();
      return Promise.resolve(
        latest === null ? 'unknown' : accountStateOf(latest.initialization.account),
      );
    },
    checks: [new ClaudeInstallationHealthCheck(engine, facts, cliDirectory)],
  };
}
