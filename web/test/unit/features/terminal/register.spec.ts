import { describe, expect, it } from 'vitest';

import { mentionProviders } from '@/features/session';
import { settingsSections } from '@/features/settings';
import { registerTerminal, unregisterTerminal } from '@/features/terminal/register';
import { folderTabKeepers, panelTabs } from '@/features/workbench';
import { editorContextActions } from '@/features/editor';

function registered(): Record<string, boolean> {
  return {
    terminal: panelTabs.entries().some((entry) => entry.id === 'terminal'),
    output: panelTabs.entries().some((entry) => entry.id === 'output'),
    settings: settingsSections.entries().some((entry) => entry.id === 'terminal'),
    mention: mentionProviders.entries().some((entry) => entry.keyword === 'terminal'),
    editor: editorContextActions.entries().some((entry) => entry.id === 'terminal.runSelection'),
    keeper: folderTabKeepers.entries().some((entry) => entry.id === 'terminal'),
  };
}

describe('the terminal in the places of the shell — plan 12, F2', () => {
  it('registers its tabs, its section, `@terminal`, its editor action and its keeper — once', () => {
    expect(Object.values(registered()).every(Boolean)).toBe(true);

    registerTerminal();
    expect(panelTabs.entries().filter((entry) => entry.id === 'terminal')).toHaveLength(1);

    unregisterTerminal();
    expect(Object.values(registered()).some(Boolean)).toBe(false);
    registerTerminal();
    expect(
      folderTabKeepers
        .entries()
        .find((entry) => entry.id === 'terminal')
        ?.unsaved('/a'),
    ).toEqual([]);
  });
});
