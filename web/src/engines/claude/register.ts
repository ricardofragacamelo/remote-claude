import { Blocks, Bot, FolderCog, Gauge, Puzzle, Wrench } from 'lucide-react';

import { commandHosts } from '@/app/command-hosts';
import { NAVIGATION_POSITIONS, globalNavigation } from '@/app/global-navigation';
import {
  agentSettingsHref,
  agentSettingsSections,
  agentSettingsShortcuts,
  defaultsExtraFields,
} from '@/features/agent-settings';
import { engineHealthExtensions } from '@/features/diagnostics';
import { engineSettingTexts } from '@/features/installation-settings';
import { rulesHelpExtras } from '@/features/permission';
import { usagePanels } from '@/features/usage';
import { sensitiveFiles } from '@/shared/lib/sensitive-files';
import { AccountSection } from './components/AccountSection';
import { ClaudeShortcuts } from './components/ClaudeShortcuts';
import { InstallationSection } from './components/InstallationSection';
import { UsageSection } from './components/UsageSection';
import { ProbeAction, probeHelp } from './diagnostics';
import { useOutputStyle } from './hooks/useOutputStyle';
import { claudeEnvText } from './lib/env-setting-texts';
import {
  accountSectionHelp,
  installationSectionHelp,
  outputStyleHelp,
  pluginsSectionHelp,
  projectSectionHelp,
  rulesSectionHelp,
  skillsSectionHelp,
  usageSectionHelp,
} from './lib/claude-engine-help';
import { PluginsSection, ProjectSection, SkillsSection } from './settings';
import {
  claudeUsageHelp,
  RATE_LIMITS_PANEL_ID,
  RateLimitsPanel,
  SubscriptionNotice,
} from './usage';

/** The engine this extension is — never read outside this folder (ADR-025). */
const ENGINE = 'claude';

/**
 * Puts Claude's extension in the places of the core it fills (plan 28, B-36, B-38): its own sections
 * of the engine settings screen (account, installation, plugins, skills; the `.claude/` of a project
 * still to come), the output style it adds to the core's defaults form, its place in the global
 * navigation, the two shortcuts of its screen, the active probe of the health screen (plan 18), and
 * the subscription notice, the limits of the account and their help on the usage screen (plan 16).
 *
 * Imported once, for the side effect, by `web/src/app/engines/index.ts` — the one file of the core allowed
 * to know this folder exists.
 *
 * @returns the way to take it all back out — what a test does to see it registered again
 */
export function registerClaudeEngine(): () => void {
  const undo = [
    // The texts of its variables on the "Environment variables" section (ADR-033).
    engineSettingTexts.register({ id: ENGINE, position: 100, textOf: claudeEnvText }),
    agentSettingsSections.register({
      id: 'account',
      engine: ENGINE,
      position: 100,
      icon: Bot,
      titleKey: 'engines.claude.account.title',
      purposeKey: 'engines.claude.account.purpose',
      Body: AccountSection,
      help: accountSectionHelp,
    }),
    agentSettingsSections.register({
      id: 'usage',
      engine: ENGINE,
      position: 150,
      icon: Gauge,
      titleKey: 'engines.claude.usage.title',
      purposeKey: 'engines.claude.usage.purpose',
      Body: UsageSection,
      help: usageSectionHelp,
    }),
    agentSettingsSections.register({
      id: 'installation',
      engine: ENGINE,
      position: 200,
      icon: Wrench,
      titleKey: 'engines.claude.installation.title',
      purposeKey: 'engines.claude.installation.purpose',
      Body: InstallationSection,
      help: installationSectionHelp,
    }),
    agentSettingsSections.register({
      id: 'plugins',
      engine: ENGINE,
      position: 500,
      icon: Puzzle,
      titleKey: 'engines.claude.plugins.title',
      purposeKey: 'engines.claude.plugins.purpose',
      Body: PluginsSection,
      help: pluginsSectionHelp,
    }),
    agentSettingsSections.register({
      id: 'skills',
      engine: ENGINE,
      position: 600,
      icon: Blocks,
      titleKey: 'engines.claude.skills.title',
      purposeKey: 'engines.claude.skills.purpose',
      Body: SkillsSection,
      help: skillsSectionHelp,
    }),
    agentSettingsSections.register({
      id: 'project',
      engine: ENGINE,
      position: 700,
      icon: FolderCog,
      titleKey: 'engines.claude.project.title',
      purposeKey: 'engines.claude.project.purpose',
      Body: ProjectSection,
      help: projectSectionHelp,
    }),
    defaultsExtraFields.register({
      id: 'claude.outputStyle',
      engine: ENGINE,
      position: 100,
      labelKey: 'engines.claude.defaults.outputStyle',
      useField: useOutputStyle,
      help: outputStyleHelp,
    }),
    rulesHelpExtras.register({
      id: 'claude.rulesPrecedence',
      engine: ENGINE,
      position: 100,
      help: rulesSectionHelp,
    }),
    engineHealthExtensions.register({
      // The health screen (plan 18, B-26, B-29): the active probe for an operator, the title of the
      // check only Claude has, and the probe's part of the help.
      id: 'claude.health',
      engine: ENGINE,
      position: 100,
      Action: ProbeAction,
      titles: { 'claude.installation': 'engines.claude.diagnostics.installationTitle' },
      help: probeHelp,
    }),
    usagePanels.register({
      // The usage screen (plan 16, B-15, S-70): a subscription account's cost is an equivalent at list
      // price, and what limits it is the account's limits — said under the cards.
      id: 'claude.subscription',
      engine: ENGINE,
      position: 100,
      placement: 'notice',
      Component: SubscriptionNotice,
    }),
    usagePanels.register({
      // The limits of the account on the overview (B-21, S-80), and this agent's parts of the help.
      id: RATE_LIMITS_PANEL_ID,
      engine: ENGINE,
      position: 100,
      placement: 'panel',
      Component: RateLimitsPanel,
      help: claudeUsageHelp,
    }),
    globalNavigation.register({
      // How the agent works on this machine (plan 13): a screen of its own, never a section of the
      // app's Settings (13 · D-09, D-27). `sections` is a full prefix, not just the first segment —
      // `/settings/agents/claude` would otherwise light the app's own Settings entry too, both
      // starting with `settings` (plan 28, B-38, S-111).
      id: 'claude',
      position: NAVIGATION_POSITIONS.agents,
      labelKey: 'engines.claude.navigation.entry',
      icon: Bot,
      href: () => agentSettingsHref({ engine: ENGINE }),
      sections: ['settings/agents'],
    }),
    commandHosts.register({ id: ENGINE, position: 100, component: ClaudeShortcuts }),
    sensitiveFiles.register({
      id: 'claude.projectSettings',
      position: 100,
      path: '.claude/settings.json',
      subject: 'projectSettings',
    }),
    sensitiveFiles.register({
      id: 'claude.localSettings',
      position: 200,
      path: '.claude/settings.local.json',
      subject: 'localSettings',
    }),
    sensitiveFiles.register({
      id: 'claude.mcpServers',
      position: 300,
      path: '.mcp.json',
      subject: 'mcpServers',
    }),
    agentSettingsShortcuts.register({
      id: 'claude.defaultModel',
      position: 100,
      engine: ENGINE,
      commandId: 'agent.defaultModel',
    }),
    agentSettingsShortcuts.register({
      id: 'claude.testConnection',
      position: 200,
      engine: ENGINE,
      commandId: 'agent.testConnection',
    }),
    agentSettingsShortcuts.register({
      id: 'claude.openMemory',
      position: 300,
      engine: ENGINE,
      commandId: 'agent.openMemory',
    }),
    agentSettingsShortcuts.register({
      id: 'claude.newCommand',
      position: 400,
      engine: ENGINE,
      commandId: 'agent.newCommand',
    }),
    agentSettingsShortcuts.register({
      id: 'claude.newSubagent',
      position: 500,
      engine: ENGINE,
      commandId: 'agent.newSubagent',
    }),
  ];

  return () => {
    for (const each of undo) {
      each();
    }
  };
}

/** Takes Claude's extension back out — what a test does to see it registered again. */
export const unregisterClaudeEngine = registerClaudeEngine();
