import { describe, expect, it } from 'vitest';

import { commandHosts } from '@/app/command-hosts';
import { globalNavigation } from '@/app/global-navigation';
import {
  agentSettingsSections,
  agentSettingsShortcuts,
  defaultsExtraFields,
} from '@/features/agent-settings';
import { engineHealthExtensions } from '@/features/diagnostics';
import { engineSettingTexts } from '@/features/installation-settings';
import { usagePanels } from '@/features/usage';
import { sensitiveFiles } from '@/shared/lib/sensitive-files';
import '@/engines/claude/register';
import { registerClaudeEngine, unregisterClaudeEngine } from '@/engines/claude/register';

describe('the Claude engine in the places of the core — plan 28, B-36, B-38', () => {
  it('fills every section of the engine settings screen, each its own', () => {
    const ids = agentSettingsSections
      .entries()
      .filter((entry) => entry.engine === 'claude')
      .map((entry) => entry.id);

    expect(ids).toEqual(['account', 'usage', 'installation', 'plugins', 'skills', 'project']);
  });

  it('adds the output style to the core’s defaults form', () => {
    expect(defaultsExtraFields.entries().map((entry) => entry.id)).toContain('claude.outputStyle');
  });

  it('takes its place in the global navigation, under a prefix the app’s own Settings does not own', () => {
    const entry = globalNavigation.entries().find((each) => each.id === 'claude');

    expect(entry?.sections).toEqual(['settings/agents']);
    expect(entry?.href({ workbenchFolder: null })).toBe('/settings/agents/claude');
  });

  it('mounts a host for its own shortcuts', () => {
    expect(commandHosts.entries().map((entry) => entry.id)).toContain('claude');
  });

  it('declares the three files of its own that change what the agent may do', () => {
    expect(sensitiveFiles.entries().map((entry) => entry.path)).toEqual([
      '.claude/settings.json',
      '.claude/settings.local.json',
      '.mcp.json',
    ]);
  });

  it('points the screen’s shortcuts at the renamed commands', () => {
    const shortcuts = agentSettingsShortcuts
      .entries()
      .filter((entry) => entry.engine === 'claude')
      .map((entry) => entry.commandId);

    expect(shortcuts).toEqual([
      'agent.defaultModel',
      'agent.testConnection',
      'agent.openMemory',
      'agent.newCommand',
      'agent.newSubagent',
    ]);
  });

  it('brings its probe, the title of its own check and its help to the health screen — plan 18, B-26', () => {
    const entry = engineHealthExtensions.entries().find((each) => each.engine === 'claude');

    expect(entry?.Action).toBeDefined();
    expect(entry?.titles).toEqual({
      'claude.installation': 'engines.claude.diagnostics.installationTitle',
    });
    expect(entry?.help).toBeDefined();
  });

  it('brings the subscription notice, the limits of the account and their help to the usage screen — plan 16, B-15, B-21', () => {
    expect(usagePanels.entries().map((entry) => [entry.id, entry.placement])).toEqual([
      ['claude.rateLimits', 'panel'],
      ['claude.subscription', 'notice'],
    ]);
    expect(usagePanels.entries().every((entry) => entry.engine === 'claude')).toBe(true);
    expect(usagePanels.entries()[0]?.help).toBeDefined();
  });

  it('brings the texts of its own variables to the "Environment variables" section — ADR-033', () => {
    const entry = engineSettingTexts.entries().find((each) => each.id === 'claude');

    expect(entry?.textOf).toBeDefined();
  });

  it('refuses a second registration, and is taken back out whole', () => {
    expect(() => registerClaudeEngine()).toThrow(/already registered/);

    unregisterClaudeEngine();
    expect(agentSettingsSections.entries().filter((entry) => entry.engine === 'claude')).toEqual(
      [],
    );
    expect(globalNavigation.entries().map((entry) => entry.id)).not.toContain('claude');
    // Not `toEqual([])`: `commandHosts` is shared by every feature the setup pulls in through
    // `Workbench` (the search feature's own host among them) — this checks Claude's own entry is
    // gone, the same way the line above checks `globalNavigation`, never the whole shared registry.
    expect(commandHosts.entries().map((entry) => entry.id)).not.toContain('claude');
    expect(sensitiveFiles.entries()).toEqual([]);
    expect(engineHealthExtensions.entries()).toEqual([]);
    expect(usagePanels.entries()).toEqual([]);
    expect(engineSettingTexts.entries()).toEqual([]);

    registerClaudeEngine();
    expect(commandHosts.entries().map((entry) => entry.id)).toContain('claude');
  });
});
