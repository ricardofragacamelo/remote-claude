import type { Provider } from '@nestjs/common';

import { CLAUDE_DISPLAY_NAME, CLAUDE_ENGINE } from '@adapter/outbound/engines/claude/claude-engine';
import { agentSdkDirectory } from '@adapter/outbound/engines/claude/cli-version';
import type { EngineHealthExtension } from '@application/diagnostics';
import {
  claudeEngineHealth,
  ClaudeInstallationCatalog,
  INSTALLATION_FACTS,
} from '@application/engines/claude';
import type { InstallationFacts } from '@application/engines/claude';

/** DI token of what the Claude extension adds to the health of the installation (plan 18, B-26). */
export const CLAUDE_ENGINE_HEALTH = Symbol('ClaudeEngineHealth');

/**
 * The Claude extension's health (plan 18, B-26, D-15, D-17): its own check, plan 13's login and the
 * "what to do" of the core's neutral reasons — from the installation module the extension already
 * has, never a second catalogue of its own.
 */
export const claudeHealthProviders: readonly Provider[] = [
  {
    provide: CLAUDE_ENGINE_HEALTH,
    inject: [ClaudeInstallationCatalog, INSTALLATION_FACTS],
    useFactory: (
      catalog: ClaudeInstallationCatalog,
      facts: InstallationFacts,
    ): EngineHealthExtension =>
      claudeEngineHealth(
        { id: CLAUDE_ENGINE, displayName: CLAUDE_DISPLAY_NAME },
        catalog,
        facts,
        agentSdkDirectory(),
      ),
  },
];
