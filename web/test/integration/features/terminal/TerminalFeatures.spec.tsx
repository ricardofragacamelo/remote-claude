import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { commandRegistry, executeCommand } from '@/features/commands';
import { liveSessionStoreOf } from '@/features/session';
import { agentPanelStore } from '@/features/session/store/agent-panel.store';
import { OutputPanel } from '@/features/terminal/components/OutputPanel';
import { TerminalCommands } from '@/features/terminal/components/TerminalCommands';
import { TerminalSettings } from '@/features/terminal/components/TerminalSettings';
import { terminalController } from '@/features/terminal/hooks/terminal-controller';
import { closingNotice, terminalMention } from '@/features/terminal/register';
import { useTerminalPreferences } from '@/features/terminal/store/preferences.store';
import { folderTabStore } from '@/features/workbench';
import * as editor from '@/features/editor';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { useTheme } from '@/shared/hooks/useTheme';
import { render, translator } from '../../../support/render';
import {
  aListing,
  aTerminalSocket,
  fakeTerminalApi,
  installFakeViews,
  settle,
  someProfiles,
} from '../../../support/terminal';
import type { FakeViews, TerminalSocket } from '../../../support/terminal';
import { A, click, Panel, showPanel, tool } from './harness';

const t = translator('en');

/** Runs a command as the palette would, translating with the real catalogue. */
async function run(id: string): Promise<void> {
  await act(async () => {
    await executeCommand(id, t as never);
  });
}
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
});

async function withTerminal(): Promise<void> {
  click(screen.getByRole('button', { name: t('terminal.empty.action') }));
  socket.answer('terminal.open', 'terminal.opened', OPENED);
  await settle();
}

function toolFrame(type: string, seq: number, payload: Record<string, unknown>) {
  return {
    v: 1,
    id: `f${String(seq)}`,
    kind: 'event',
    type,
    ts: 'x',
    sessionId: 's1',
    seq,
    payload,
  } as never;
}

function aShellRun(
  store: ReturnType<typeof liveSessionStoreOf>,
  id: string,
  seq: number,
  kind = 'shell',
) {
  act(() => {
    store.getState().apply(
      toolFrame('tool.started', seq, {
        toolUseId: id,
        kind,
        label: { messageKey: 'sessions.tool.shell', params: { command: `run ${id}` } },
        subject: {},
        changes: [],
        origin: { engine: 'agent-x', native: 'run' },
        rawInput: {},
      }),
    );
  });
}

/** The conversation of session `s1`, once it said which it is. */
const CONVERSATION = { engine: 'agent-x', id: 'c1' };

function aShellCompleted(
  store: ReturnType<typeof liveSessionStoreOf>,
  id: string,
  seq: number,
  summary: string,
) {
  act(() => {
    store
      .getState()
      .apply(toolFrame('tool.completed', seq, { toolUseId: id, status: 'succeeded', summary }));
  });
}

describe('find, marks and the agent — plan 12, B-19', () => {
  it('finds with regex, case and whole word, lights all, says how many and "no results" — S-143', async () => {
    const user = userEvent.setup();
    fakeTerminalApi();
    await showPanel();
    await withTerminal();

    click(tool(t('terminal.toolbar.find')));
    const field = await screen.findByRole('searchbox', { name: t('terminal.find.field') });
    await user.type(field, 'err');
    click(screen.getByRole('button', { name: t('terminal.find.regex') }));
    click(screen.getByRole('button', { name: t('terminal.find.caseSensitive') }));
    click(screen.getByRole('button', { name: t('terminal.find.wholeWord') }));
    const view = views.last();
    expect(view.finds.at(-1)).toEqual({
      query: 'err',
      options: { regex: true, caseSensitive: true, wholeWord: true },
      direction: 'next',
    });
    expect(screen.getByText(t('terminal.find.none'))).toBeVisible();

    act(() => view.events.findResults({ index: 1, count: 3 }));
    expect(screen.getByText(t('terminal.find.count', { index: 2, count: 3 }))).toBeVisible();
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(view.finds.at(-1)?.direction).toBe('previous');
    click(screen.getByRole('button', { name: t('terminal.find.next') }));
    click(screen.getByRole('button', { name: t('terminal.find.previous') }));
    await user.type(field, '{Enter}');
    expect(view.finds.at(-1)?.direction).toBe('next');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('search')).toBeNull();
  });

  it('says an invalid regex beside the field, and searches nothing — S-144', async () => {
    const user = userEvent.setup();
    fakeTerminalApi();
    await showPanel();
    await withTerminal();
    act(() => {
      terminalController(A).store.setState({
        findOpen: terminalController(A).store.getState().active,
      });
    });

    click(await screen.findByRole('button', { name: t('terminal.find.regex') }));
    await user.type(screen.getByRole('searchbox'), '([[');

    expect(screen.getByRole('alert')).toHaveTextContent(t('terminal.find.invalid'));
    expect(screen.getByRole('searchbox')).toHaveAttribute('aria-invalid', 'true');
    expect(views.last().finds).toEqual([]);
    click(screen.getByRole('button', { name: t('terminal.find.close') }));
  });

  it('shows the command controls only with shell integration — S-147', async () => {
    fakeTerminalApi();
    await showPanel();
    await withTerminal();
    expect(
      screen.queryByRole('button', { name: t('terminal.toolbar.previousCommand') }),
    ).toBeNull();

    const view = views.last();
    view.shell('A');
    view.shell('E;make');
    view.shell('C');
    view.shell('D;1');

    for (const name of ['previousCommand', 'nextCommand', 'selectCommand', 'copyCommand']) {
      expect(tool(t(`terminal.toolbar.${name}`))).toBeEnabled();
    }
    click(tool(t('terminal.toolbar.previousCommand')));
    click(tool(t('terminal.toolbar.nextCommand')));
    click(tool(t('terminal.toolbar.selectCommand')));
    expect(view.scrolled).toEqual([0, 0]);
    expect(view.selected).toEqual([[0, 0]]);
  });

  it('sends the selection — or the last lines — to the agent of the same folder tab — S-148', async () => {
    fakeTerminalApi();
    await showPanel();
    await withTerminal();
    const view = views.last();
    view.selectionText = 'npm ERR! missing script';
    const panel = agentPanelStore(A);
    const draft = panel.getState().openDraft();

    click(screen.getByRole('button', { name: /^Send selection to / }));

    expect(panel.getState().contexts[draft]).toEqual([
      expect.objectContaining({
        kind: 'text',
        source: 'terminal',
        label: 'bash',
        content: 'npm ERR! missing script',
      }),
    ]);
    expect(folderTabStore(A).getState().secondaryOpen).toBe(true);

    view.selectionText = '';
    view.buffer = ['$ ls', 'a'];
    expect(terminalMention(A)).toEqual([
      expect.objectContaining({ kind: 'text', source: 'terminal', content: '$ ls\na' }),
    ]);
    expect(terminalMention('/nowhere')).toBeNull();
  });

  it('runs the editor’s selection in the active terminal, opening one when there is none — S-149', async () => {
    vi.spyOn(editor, 'activeSelectionText').mockReturnValue('npm test');
    fakeTerminalApi();
    render(
      <>
        <Panel />
        <TerminalCommands folder={A} />
      </>,
    );
    await settle();

    await run('terminal.runSelection');
    socket.answer('terminal.open', 'terminal.opened', OPENED);
    await settle();
    expect(socket.lastSent('terminal.input')['payload']).toEqual({
      terminalId: 't1',
      data: 'npm test\n',
    });
    expect(folderTabStore(A).getState()).toMatchObject({ panelOpen: true, panelTab: 'terminal' });
  });

  it('runs nothing when the open it needed asks for a fresh sign-in — S-149', async () => {
    vi.spyOn(editor, 'activeSelectionText').mockReturnValue('npm test');
    fakeTerminalApi();
    render(
      <>
        <Panel />
        <TerminalCommands folder={A} />
      </>,
    );
    await settle();

    await run('terminal.runSelection');
    socket.refuse('terminal.open', 'STEP_UP_REQUIRED', 'terminal.error.stepUpRequired', {
      maxAgeSeconds: 300,
    });
    await settle();

    expect(socket.sent('terminal.input')).toEqual([]);
    expect(await screen.findByRole('dialog', { name: t('terminal.stepUp.title') })).toBeVisible();
  });
});

describe('the Output tab — plan 12, B-18', () => {
  it('teaches where output comes from when the tab observes no session — S-140', () => {
    render(<OutputPanel folder={A} />);

    expect(screen.getByText(t('terminal.output.noSessionsTitle'))).toBeVisible();
    expect(screen.getByText(t('terminal.output.noSessionsDescription'))).toBeVisible();
  });

  it('shows the shell commands of the observed sessions by their kind, follows, copies and clears — S-140', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    folderTabStore(A).getState().showSession('s1');
    const store = liveSessionStoreOf('s1');
    render(<OutputPanel folder={A} />);
    expect(screen.getByText(t('terminal.output.emptyTitle'))).toBeVisible();

    aShellRun(store, 'u1', 1);
    aShellRun(store, 'u2', 2, 'file.read');
    act(() => {
      store.getState().apply(toolFrame('tool.progress', 3, { toolUseId: 'u1', chunk: '3s' }));
    });
    expect(screen.getByText(t('terminal.output.running', { elapsed: '3s' }))).toBeVisible();
    act(() => {
      store.getState().apply(
        toolFrame('tool.completed', 4, {
          toolUseId: 'u1',
          status: 'failed',
          summary: '\u001b[31mFAIL\u001b[0m 2 tests',
        }),
      );
    });

    const list = screen.getByRole('list', { name: t('terminal.output.list') });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText('Shell: run u1')).toBeVisible();
    expect(within(list).getByText('FAIL')).toHaveClass('text-destructive');
    expect(within(list).getByText(t('terminal.outputStatus.failed'))).toBeVisible();

    click(screen.getByRole('button', { name: t('terminal.output.follow') }));
    expect(screen.getByRole('button', { name: t('terminal.output.follow') })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    click(screen.getByRole('button', { name: t('terminal.output.copy') }));
    await settle();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('FAIL'));
    click(screen.getByRole('button', { name: t('terminal.output.clear') }));
    expect(screen.getByText(t('terminal.output.emptyTitle'))).toBeVisible();
    vi.unstubAllGlobals();
  });

  it('shows the whole output of a finished command, not only its end, and copies the whole of it', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const whole = ['total 68', 'AGENTS.md', 'CLAUDE.md', 'docs', 'README.md'].join('\n');
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ text: whole, truncated: false, bytes: 40 });
    folderTabStore(A).getState().showSession('s1');
    const store = liveSessionStoreOf('s1');
    act(() => {
      store.setState({ conversation: CONVERSATION });
    });
    aShellRun(store, 'u1', 1);
    aShellCompleted(store, 'u1', 2, '…docs\nREADME.md');
    render(<OutputPanel folder={A} />);

    const list = screen.getByRole('list', { name: t('terminal.output.list') });
    expect(await within(list).findByText(/total 68/)).toBeVisible();
    expect(within(list).getByText(/AGENTS\.md/)).toBeVisible();
    expect(get).toHaveBeenCalledWith(
      '/transcripts/agent-x/c1/tools/u1/result',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    click(screen.getByRole('button', { name: t('terminal.output.copy') }));
    await settle();
    expect(writeText).toHaveBeenCalledWith(`Shell: run u1\n${whole}`);
    vi.unstubAllGlobals();
  });

  it('marks where the server cut a large output, and says how large it was', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      text: 'firstlast',
      truncated: true,
      bytes: 3_000_000,
      cutAt: 5,
    });
    folderTabStore(A).getState().showSession('s1');
    const store = liveSessionStoreOf('s1');
    act(() => {
      store.setState({ conversation: CONVERSATION });
    });
    aShellRun(store, 'u1', 1);
    aShellCompleted(store, 'u1', 2, 'last');
    render(<OutputPanel folder={A} />);

    const list = screen.getByRole('list', { name: t('terminal.output.list') });
    expect(
      await within(list).findByText(t('sessions.toolRow.outputCut'), { exact: false }),
    ).toBeVisible();
    expect(within(list).getByText(/^The output had /)).toBeVisible();
  });

  it('keeps the end it had and offers to try again when the whole output does not come', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockRejectedValueOnce(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 'tr'))
      .mockResolvedValueOnce({ text: 'line 1\nline 2', truncated: false, bytes: 13 });
    folderTabStore(A).getState().showSession('s1');
    const store = liveSessionStoreOf('s1');
    act(() => {
      store.setState({ conversation: CONVERSATION });
    });
    aShellRun(store, 'u1', 1);
    aShellCompleted(store, 'u1', 2, '…line 2');
    render(<OutputPanel folder={A} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t('sessions.toolRow.outputFailed'));
    expect(screen.getByText('…line 2')).toBeVisible();

    click(within(alert).getByRole('button', { name: t('common.action.retry') }));
    expect(await screen.findByText(/line 1/)).toBeVisible();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('asks nothing for a command still running, nor before the session said which conversation it is', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ text: 'whole', truncated: false, bytes: 5 });
    folderTabStore(A).getState().showSession('s1');
    const store = liveSessionStoreOf('s1');
    aShellRun(store, 'u1', 1);
    aShellCompleted(store, 'u1', 2, '…end');
    aShellRun(store, 'u2', 3);
    render(<OutputPanel folder={A} />);
    await settle();

    expect(get).not.toHaveBeenCalled();
    expect(screen.getByText('…end')).toBeVisible();

    // Said later, the conversation is enough: the finished one is read, the running one is not.
    act(() => {
      store.setState({ conversation: CONVERSATION });
    });
    expect(await screen.findByText('whole')).toBeVisible();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('says so when the clipboard refuses the copy, and opens its help', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
    folderTabStore(A).getState().showSession('s1');
    aShellRun(liveSessionStoreOf('s1'), 'u1', 1);
    render(<OutputPanel folder={A} />);

    click(screen.getByRole('button', { name: t('terminal.output.copy') }));
    expect(await screen.findByText(t('terminal.clipboard.refused'))).toBeVisible();
    click(screen.getByRole('button', { name: t('terminal.output.helpButton') }));
    expect(await screen.findByText(t('terminalOutput.help.notRecorded'))).toBeVisible();
    vi.unstubAllGlobals();
  });
});

describe('closing a folder tab with terminals — S-141', () => {
  it('says the terminals end once their grace period is over', async () => {
    fakeTerminalApi();
    await showPanel();
    expect(closingNotice(A)).toBeNull();
    await withTerminal();

    expect(closingNotice(A)).toEqual({
      messageKey: 'terminal.closeFolder.notice',
      params: { count: 1 },
    });
    expect(closingNotice('/nowhere')).toBeNull();
  });
});

describe('Settings › Terminal — plan 12, B-21', () => {
  it('shows what the server decides, read only and with why — S-156', async () => {
    fakeTerminalApi({
      openFolders: [A],
      list: () => aListing([], { satisfiedUntil: '2999-01-01T10:00:00.000Z' }),
    });
    render(<TerminalSettings />);

    const facts = screen.getByRole('region', { name: t('terminal.settingsServer.title') });
    expect(await within(facts).findByText(t('terminal.settingsServer.enabledYes'))).toBeVisible();
    expect(within(facts).getByText(t('terminal.settingsServer.why'))).toBeVisible();
    expect(
      within(facts).getByText(t('terminal.settingsServer.limitsValue', { perUser: 4, total: 16 })),
    ).toBeVisible();
    expect(
      within(facts).getByText(/^Opening a terminal works without signing in again until/),
    ).toBeVisible();
    expect(within(facts).queryByRole('textbox')).toBeNull();
  });

  it('says there is nothing to ask with no folder open, and that the sign-in is not recent', async () => {
    fakeTerminalApi({ list: () => aListing([], { enabled: false, satisfiedUntil: null }) });
    const first = render(<TerminalSettings />);
    expect(await screen.findByText(t('terminal.settingsServer.noFolder'))).toBeVisible();
    first.unmount();

    fakeTerminalApi({
      openFolders: [A],
      list: () => aListing([], { enabled: false, satisfiedUntil: null }),
    });
    render(<TerminalSettings />);
    expect(await screen.findByText(t('terminal.settingsServer.enabledNo'))).toBeVisible();
    expect(screen.getByText(t('terminal.settingsServer.stepUpNeeded'))).toBeVisible();
  });

  it('applies a new font or cursor to the open terminals, without reopening — S-158', async () => {
    const user = userEvent.setup();
    fakeTerminalApi();
    render(
      <>
        <Panel />
        <TerminalSettings />
      </>,
    );
    await settle();
    await withTerminal();

    await user.click(
      screen.getByRole('radio', { name: t('terminal.settings.pixels', { value: 16 }) }),
    );
    await user.click(screen.getByRole('radio', { name: t('terminal.settings.cursorBar') }));

    expect(views.last().options.at(-1)).toMatchObject({ fontSize: 16, cursorStyle: 'bar' });
    expect(socket.sent('terminal.open')).toHaveLength(1);
    const cursor = screen.getByRole('group', { name: t('terminal.settings.cursor') });
    await user.click(within(cursor).getByRole('button'));
    expect(useTerminalPreferences.getState().preferences.cursorStyle).toBe('block');
  });

  it('turns the shell integration on and off on the server', async () => {
    const user = userEvent.setup();
    const api = fakeTerminalApi({
      save: (body) => ({
        ...someProfiles(),
        shellIntegration: (body as { shellIntegration: boolean }).shellIntegration,
      }),
    });
    render(<TerminalSettings />);

    const group = await screen.findByRole('group', {
      name: t('terminal.settings.shellIntegration'),
    });
    await user.click(within(group).getByRole('radio', { name: t('editor.settings.off') }));
    await settle();

    expect(api.put).toHaveBeenCalledWith('/terminals/profiles', {
      custom: [],
      defaultProfile: null,
      shellIntegration: false,
    });
    await user.click(within(group).getByRole('button'));
    expect(api.put).toHaveBeenLastCalledWith('/terminals/profiles', {
      custom: [],
      defaultProfile: null,
      shellIntegration: true,
    });
  });
});

describe('help, tooltips, shortcuts and axe — plan 12, B-22', () => {
  it.each(['en', 'pt-BR'] as const)(
    'the help says what is not recorded and what the terminal does not protect, in %s — S-159',
    async (locale) => {
      const tl = translator(locale);
      fakeTerminalApi();
      await showPanel(A, locale);

      click(tool(tl('terminal.toolbar.help')));
      const help = await screen.findByRole('dialog');
      expect(within(help).getByText(tl('terminal.help.notRecorded'))).toBeVisible();
      expect(within(help).getByText(tl('terminal.help.protects'))).toBeVisible();
      expect(within(help).getByText(tl('terminal.help.protectsHeading'))).toBeVisible();
      expect(within(help).getByText(/Shift\+Escape/)).toBeVisible();
    },
  );

  it('names every icon control, which shows its name as a tooltip — S-160', async () => {
    const user = userEvent.setup();
    fakeTerminalApi();
    await showPanel();
    await withTerminal();

    for (const button of within(
      screen.getByRole('toolbar', { name: t('terminal.toolbar.label') }),
    ).getAllByRole('button')) {
      expect(button).toHaveAccessibleName();
      expect(button.textContent).toBe('');
    }
    await user.hover(tool(t('terminal.toolbar.split')));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(t('terminal.toolbar.split'));
  });

  it('puts its commands in the palette, with their keys — S-161', async () => {
    fakeTerminalApi();
    render(
      <>
        <Panel />
        <TerminalCommands folder={A} />
      </>,
    );
    await settle();

    const bound = commandRegistry
      .bindings()
      .filter((binding) => binding.command.startsWith('terminal.'));
    expect(bound.map((binding) => [binding.command, binding.key, binding.allowInInput])).toEqual(
      expect.arrayContaining([
        ['terminal.togglePanel', 'Ctrl+`', true],
        ['terminal.new', 'Mod+Alt+T', true],
        ['terminal.split', 'Mod+Shift+5', true],
      ]),
    );

    await run('terminal.togglePanel');
    expect(folderTabStore(A).getState().panelOpen).toBe(true);
    await run('terminal.togglePanel');
    expect(folderTabStore(A).getState().panelOpen).toBe(false);

    await run('terminal.new');
    socket.answer('terminal.open', 'terminal.opened', OPENED);
    await settle();
    for (const id of [
      'terminal.find',
      'terminal.accessibleView',
      'terminal.clear',
      'terminal.selectAll',
      'terminal.toggleMaximized',
      'terminal.showOutput',
      'terminal.sendToAgent',
    ]) {
      await run(id);
    }
    expect(terminalController(A).store.getState()).toMatchObject({ bufferOpen: true });
    expect(folderTabStore(A).getState()).toMatchObject({
      panelMaximized: true,
      panelTab: 'output',
    });
    expect(views.last()).toMatchObject({ clears: 1, allSelected: 1 });

    views.last().shell('A');
    views.last().shell('C');
    views.last().shell('D;0');
    await run('terminal.previousCommand');
    await run('terminal.nextCommand');
    await run('terminal.split');
    socket.answer('terminal.open', 'terminal.opened', { ...OPENED, terminalId: 't2' });
    await settle();
    await run('terminal.kill');
    expect(socket.sent('terminal.close')).toHaveLength(1);
  });

  it.each(['light', 'dark'] as const)(
    'has no axe violation in the panel, the find bar and Settings — %s — S-163',
    async (theme) => {
      act(() => useTheme.getState().setTheme(theme));
      fakeTerminalApi({
        openFolders: [A],
        profiles: () => someProfiles([{ name: 'dev', path: '/bin/dev', args: ['-l'] }]),
      });
      const { container } = render(
        <>
          <Panel />
          <TerminalSettings />
        </>,
      );
      await settle();
      await withTerminal();
      click(tool(t('terminal.toolbar.find')));
      await screen.findByRole('search');

      await waitFor(async () => {
        expect(await axe(container)).toHaveNoViolations();
      });
      act(() => useTheme.getState().setTheme('light'));
    },
  );
});
