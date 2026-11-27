import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { commandRegistry, executeCommand } from '@/features/commands';
import * as editor from '@/features/editor';
import { agentPanelStore } from '@/features/session/store/agent-panel.store';
import { ServerFacts } from '@/features/terminal/components/ServerFacts';
import { TerminalCommands } from '@/features/terminal/components/TerminalCommands';
import { TerminalSettings } from '@/features/terminal/components/TerminalSettings';
import { terminalController } from '@/features/terminal/hooks/terminal-controller';
import { useSendToAgent } from '@/features/terminal/hooks/useSendToAgent';
import { useTerminalText } from '@/features/terminal/hooks/useTerminalText';
import { runSelectionInTerminal } from '@/features/terminal/hooks/useTerminalCommands';
import { terminalMention } from '@/features/terminal/register';
import { folderTabStore } from '@/features/workbench';
import { AppError } from '@/shared/api/errors';
import { providers, render, translator } from '../../../support/render';
import {
  aListing,
  aTerminalSocket,
  fakeTerminalApi,
  installFakeViews,
  settle,
  someProfiles,
  terminalEvent,
} from '../../../support/terminal';
import type { FakeViews, TerminalSocket } from '../../../support/terminal';
import { A, click, Panel, showPanel, tool } from './harness';
import { renderHook } from '@testing-library/react';

const t = translator('en');
const OPENED = {
  terminalId: 't1',
  folder: A,
  profile: 'bash',
  shell: '/bin/bash',
  cols: 80,
  rows: 24,
  startedAt: 'x',
};

let socket: TerminalSocket;
let views: FakeViews;

beforeEach(() => {
  views = installFakeViews();
  socket = aTerminalSocket();
});

afterEach(() => {
  socket.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function withTerminal(terminalId = 't1'): Promise<void> {
  click(screen.getAllByRole('button', { name: t('terminal.toolbar.new') })[0]!);
  socket.answer('terminal.open', 'terminal.opened', { ...OPENED, terminalId });
  await settle();
}

describe('the tabs of the terminals, at their edges — plan 12, B-18', () => {
  it('keeps a rename the field lost the focus with, and splits and kills from its menu', async () => {
    const user = userEvent.setup();
    fakeTerminalApi();
    await showPanel();
    await withTerminal();

    await user.dblClick(screen.getByRole('button', { name: 'bash' }));
    await user.type(screen.getByRole('textbox', { name: t('terminal.tab.renameField') }), 'web');
    await user.click(document.body);
    expect(screen.getByRole('button', { name: 'web' })).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: t('terminal.tab.actions', { name: 'web' }) }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('terminal.toolbar.split') }));
    expect(socket.sent('terminal.open')).toHaveLength(2);
    socket.answer('terminal.open', 'terminal.opened', { ...OPENED, terminalId: 't2' });
    await settle();

    await user.click(
      screen.getByRole('button', { name: t('terminal.tab.actions', { name: 'web' }) }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('terminal.toolbar.kill') }));
    expect(socket.lastSent('terminal.close')['payload']).toEqual({ terminalId: 't1' });
  });

  it('fits a terminal when its pane changes size', async () => {
    const observers: (() => void)[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          observers.push(callback);
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
    fakeTerminalApi();
    await showPanel();
    await withTerminal();

    views.last().size = { cols: 120, rows: 40 };
    await act(async () => {
      for (const observer of observers) observer();
      await new Promise((resolve) => setTimeout(resolve, 200));
    });

    expect(socket.lastSent('terminal.resize')['payload']).toEqual({
      terminalId: 't1',
      cols: 120,
      rows: 40,
    });
  });

  it('opens with a profile from the menu, naming the default', async () => {
    const user = userEvent.setup();
    fakeTerminalApi({ profiles: () => ({ ...someProfiles(), defaultProfile: 'zsh' }) });
    await showPanel();
    await settle();

    await user.click(tool(t('terminal.toolbar.newWithProfile')));
    await user.click(
      await screen.findByRole('menuitem', {
        name: t('terminal.toolbar.profileDefault', { name: 'zsh' }),
      }),
    );

    expect(socket.lastSent('terminal.open')['payload']).toMatchObject({ profile: 'zsh' });
  });

  it('says a terminal the server no longer has ended, with no code', async () => {
    fakeTerminalApi();
    await showPanel();
    await withTerminal();
    socket.receive(
      terminalEvent('terminal.exited', 1, { terminalId: 't1', code: null, reason: 'disabled' }),
    );
    expect(screen.getByText(t('terminal.exitReason.disabled'))).toBeVisible();
    expect(screen.queryByText(/^Exit code/)).toBeNull();

    act(() => {
      void terminalController(A).reattach(terminalController(A).store.getState().active!);
    });
    socket.refuse('terminal.attach', 'TERMINAL_NOT_FOUND', 'terminal.error.notFound');
    await settle();
    expect(screen.getByText(t('terminal.exited.unknown'))).toBeVisible();
  });
});

describe('the terminal’s own menu — plan 12, S-134', () => {
  it('selects all, clears and finds from it', async () => {
    const user = userEvent.setup();
    fakeTerminalApi();
    await showPanel();
    await withTerminal();
    const host = screen.getByTestId('terminal-view');

    for (const item of ['terminal.menu.selectAll', 'terminal.menu.clear', 'terminal.menu.find']) {
      await user.pointer({ keys: '[MouseRight]', target: host });
      await user.click(await screen.findByRole('menuitem', { name: t(item) }));
    }

    expect(views.last()).toMatchObject({ allSelected: 1, clears: 1 });
    expect(await screen.findByRole('search')).toBeVisible();
  });
});

describe('the commands, at their edges — plan 12, B-22', () => {
  it('shows the terminal when the panel is on another tab, and runs no empty selection', async () => {
    vi.spyOn(editor, 'activeSelectionText').mockReturnValue(null);
    fakeTerminalApi();
    render(
      <>
        <Panel />
        <TerminalCommands folder={A} />
      </>,
    );
    await settle();
    act(() => {
      folderTabStore(A).getState().showPanel('output');
    });

    await act(async () => {
      await executeCommand('terminal.togglePanel', t as never);
    });
    expect(folderTabStore(A).getState()).toMatchObject({ panelOpen: true, panelTab: 'terminal' });
    expect(commandRegistry.command('terminal.runSelection')?.when?.()).toBe(false);
    expect(commandRegistry.command('terminal.split')?.when?.()).toBe(false);
    runSelectionInTerminal(A);
    expect(socket.sent('terminal.open')).toEqual([]);

    // Run by hand, past what makes them available: nothing to act on, nothing done.
    act(() => {
      commandRegistry.command('terminal.clear')?.run();
      folderTabStore(A).setState({ panelOpen: true, panelTab: null });
      void commandRegistry.command('terminal.togglePanel')?.run();
    });
    expect(folderTabStore(A).getState().panelOpen).toBe(false);
  });
});

describe('the agent and the accessible view, at their edges', () => {
  it('reads nothing without a terminal, and labels a nameless one by its key', async () => {
    const text = renderHook(() => useTerminalText(A, true), { wrapper: providers() });
    expect(text.result.current).toBe('');
    expect(terminalMention(A)).toBeNull();

    fakeTerminalApi();
    const send = renderHook(() => useSendToAgent(A), { wrapper: providers() });
    expect(send.result.current.send()).toBe(false);
    act(() => {
      void terminalController(A).open();
    });
    await settle();
    views.last().selectionText = 'x';
    const draft = agentPanelStore(A).getState().openDraft();

    expect(send.result.current.send()).toBe(true);
    const [item] = agentPanelStore(A).getState().contexts[draft] ?? [];
    expect(item).toMatchObject({
      kind: 'text',
      label: terminalController(A).store.getState().active,
    });
  });
});

describe('Settings › Terminal, at its edges — plan 12, B-21', () => {
  it('offers to try again when the server’s facts cannot be read', async () => {
    const user = userEvent.setup();
    let fail = true;
    fakeTerminalApi({
      openFolders: [A],
      list: () =>
        fail ? new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 'tr') : aListing(),
    });
    render(<ServerFacts />);

    expect(await screen.findByText(t('common.error.offline'))).toBeVisible();
    fail = false;
    await user.click(screen.getByRole('button', { name: t('common.action.retry') }));
    expect(await screen.findByText(t('terminal.settingsServer.enabledYes'))).toBeVisible();
  });

  it('says it is saving the shell integration while the server answers', async () => {
    const user = userEvent.setup();
    let release: (value: unknown) => void = () => undefined;
    fakeTerminalApi({ save: () => new Promise((resolve) => (release = resolve)) as never });
    render(<TerminalSettings />);

    const group = await screen.findByRole('group', {
      name: t('terminal.settings.shellIntegration'),
    });
    await user.click(within(group).getByRole('radio', { name: t('editor.settings.off') }));
    expect(await within(group).findByText(t('terminal.settings.saving'))).toBeVisible();
    await act(async () => {
      release(someProfiles());
    });
  });
});
