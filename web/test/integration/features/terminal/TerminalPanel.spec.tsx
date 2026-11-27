import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as auth from '@/features/auth/services/auth.service';
import { terminalController } from '@/features/terminal/hooks/terminal-controller';
import { folderTabStore } from '@/features/workbench';
import { AppError } from '@/shared/api/errors';
import { navigation } from '@/shared/lib/navigation';
import { render, translator } from '../../../support/render';
import {
  aListedTerminal,
  aListing,
  aTerminalSocket,
  fakeTerminalApi,
  installFakeViews,
  settle,
  terminalEvent,
} from '../../../support/terminal';
import type { FakeViews, TerminalSocket } from '../../../support/terminal';
import { A, B, click, Panel, showPanel, tool } from './harness';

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
});

/** Opens a terminal from the empty state, and the server answers with `terminalId`. */
async function openFromEmpty(terminalId = 't1'): Promise<void> {
  click(screen.getByRole('button', { name: t('terminal.empty.action') }));
  socket.answer('terminal.open', 'terminal.opened', { ...OPENED, terminalId });
  await settle();
}

describe('the terminals of a folder tab — plan 12, B-16', () => {
  it('reads the folder’s live terminals on mount and reattaches them — S-123', async () => {
    fakeTerminalApi({ list: () => aListing([aListedTerminal('t7')]) });
    await showPanel();

    expect(socket.lastSent('terminal.attach')['payload']).toEqual({ terminalId: 't7' });
    socket.answer('terminal.attach', 'terminal.attached', {
      terminalId: 't7',
      cols: 80,
      rows: 24,
      snapshot: '$ ls\r\n',
      seq: 3,
    });
    await settle();

    expect(views.last().written).toEqual(['$ ls\r\n']);
    expect(
      screen.getByRole('region', { name: t('terminal.pane.label', { name: 'bash' }) }),
    ).toBeVisible();
    expect(socket.sent('terminal.open')).toEqual([]);
  });

  it('keeps each folder tab’s terminals to itself — S-124', async () => {
    fakeTerminalApi({ list: (folder) => aListing(folder === A ? [aListedTerminal('t1')] : []) });
    render(
      <>
        <Panel folder={A} panel={false} />
        <Panel folder={B} />
      </>,
    );
    await settle();

    expect(terminalController(A).store.getState().terminals).toHaveLength(1);
    expect(terminalController(B).store.getState().terminals).toEqual([]);
    expect(screen.getByText(t('terminal.empty.title'))).toBeVisible();
  });

  it('keeps a tab not on screen attached, its output arriving — S-125', async () => {
    fakeTerminalApi();
    const { rerender } = render(<Panel />);
    await settle();
    await openFromEmpty();

    rerender(<Panel panel={false} />);
    socket.receive(terminalEvent('terminal.output', 1, { terminalId: 't1', data: 'while away' }));
    rerender(<Panel />);
    await settle();

    expect(views.last().written).toEqual(['while away']);
    expect(views.last().container).not.toBeNull();
    expect(socket.sent('terminal.attach')).toEqual([]);
  });

  it('lists and reattaches after a reconnect, never opening again, and says so discreetly — S-127, S-153', async () => {
    const api = fakeTerminalApi({ list: () => aListing() });
    await showPanel();
    await openFromEmpty();
    socket.receive(terminalEvent('terminal.output', 1, { terminalId: 't1', data: 'one' }));

    api.get.mockClear();
    fakeTerminalApi({ list: () => aListing([aListedTerminal('t1')]) });
    socket.drop();
    socket.reconnect();
    await settle();
    socket.answer('terminal.attach', 'terminal.attached', {
      terminalId: 't1',
      cols: 80,
      rows: 24,
      snapshot: 'one',
      seq: 1,
    });
    await settle();
    socket.receive(terminalEvent('terminal.output', 1, { terminalId: 't1', data: 'one' }));
    socket.receive(terminalEvent('terminal.output', 2, { terminalId: 't1', data: 'two' }));

    expect(socket.sent('terminal.open')).toHaveLength(1);
    expect(views.last().written).toEqual(['one', 'two']);
    expect(screen.getByText(t('terminal.state.reconnected'))).toBeVisible();
  });

  it('never loses a terminal opened while a late list was on its way — S-128', async () => {
    let answer: (value: unknown) => void = () => undefined;
    fakeTerminalApi({ list: () => new Promise((resolve) => (answer = resolve)) });
    render(<Panel />);
    await settle();
    act(() => {
      void terminalController(A).open();
    });
    socket.answer('terminal.open', 'terminal.opened', OPENED);
    await settle();

    await act(async () => {
      answer(aListing([]));
    });
    await settle();

    expect(
      terminalController(A)
        .store.getState()
        .terminals.map((each) => each.terminalId),
    ).toEqual(['t1']);
  });
});

describe('the terminal on screen — plan 12, B-17', () => {
  it('asks before a multi-line paste, showing the text — and not with bracketed paste — S-131', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    const view = views.last();

    act(() => view.events.paste('rm -rf build\nmake all\n'));
    const dialog = await screen.findByRole('dialog', {
      name: t('terminal.paste.title', { count: 2 }),
    });
    expect(within(dialog).getByRole('textbox', { name: t('terminal.paste.preview') })).toHaveValue(
      'rm -rf build\nmake all\n',
    );
    expect(socket.sent('terminal.input')).toEqual([]);
    click(within(dialog).getByRole('button', { name: t('terminal.paste.confirm') }));
    expect(socket.lastSent('terminal.input')['payload']).toEqual({
      terminalId: 't1',
      data: 'rm -rf build\nmake all\n',
    });

    act(() => view.events.paste('x\ny'));
    click(await screen.findByRole('button', { name: t('terminal.paste.cancel') }));
    expect(socket.sent('terminal.input')).toHaveLength(1);

    view.bracketed = true;
    act(() => view.events.paste('a\nb'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('repaints by the theme tokens when the theme switches, without reopening — S-133', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    const { useTheme } = await import('@/shared/hooks/useTheme');

    act(() => useTheme.getState().setTheme('dark'));

    expect(views.last().options).toHaveLength(2);
    expect(socket.sent('terminal.open')).toHaveLength(1);
    act(() => useTheme.getState().setTheme('light'));
  });

  it('copies and pastes from its menu, and says what to do when the clipboard is refused — S-134', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.reject(new Error('NotAllowedError')));
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText, readText: () => Promise.resolve('ls') },
      platform: 'Linux',
    });
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    views.last().selectionText = 'picked';

    const host = screen.getByTestId('terminal-view');
    await user.pointer({ keys: '[MouseRight]', target: host });
    await user.click(await screen.findByRole('menuitem', { name: t('terminal.menu.paste') }));
    await settle();
    expect(socket.lastSent('terminal.input')['payload']).toMatchObject({ data: 'ls' });

    await user.pointer({ keys: '[MouseRight]', target: host });
    await user.click(await screen.findByRole('menuitem', { name: t('terminal.menu.copy') }));
    await settle();
    expect(writeText).toHaveBeenCalledWith('picked');
    expect(await screen.findByText(t('terminal.clipboard.refused'))).toBeVisible();
    click(screen.getByRole('button', { name: t('terminal.action.dismiss') }));
    expect(screen.queryByText(t('terminal.clipboard.refused'))).toBeNull();
    vi.unstubAllGlobals();
  });

  it('lets the focus leave by its key, and shows the buffer as text — S-135', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    const view = views.last();
    view.buffer = ['$ make', 'done', ''];

    view.press({ key: 'Escape', code: 'Escape', shiftKey: true });
    expect(screen.getByRole('button', { name: 'bash' })).toHaveFocus();

    click(tool(t('terminal.toolbar.accessibleView')));
    const dialog = await screen.findByRole('dialog', { name: t('terminal.accessible.title') });
    expect(within(dialog).getByRole('textbox')).toHaveValue('$ make\ndone');
    click(within(dialog).getByRole('button', { name: t('terminal.accessible.close') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(view.focuses).toBeGreaterThan(0);
  });
});

describe('the panel of terminals — plan 12, B-18', () => {
  it('opens, switches and closes; the last one closed shows the empty state again — S-136', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty('t1');
    click(tool(t('terminal.toolbar.new')));
    socket.answer('terminal.open', 'terminal.opened', { ...OPENED, terminalId: 't2' });
    await settle();

    const tabs = within(screen.getByRole('group', { name: t('terminal.tabs.label') }));
    const [first, second] = tabs.getAllByRole('button', { name: 'bash' });
    expect(second).toHaveAttribute('aria-current', 'true');
    click(first!);
    expect(first).toHaveAttribute('aria-current', 'true');

    click(tool(t('terminal.toolbar.kill')));
    click(tool(t('terminal.toolbar.kill')));
    expect(socket.sent('terminal.close').map((frame) => frame['payload'])).toEqual([
      { terminalId: 't1' },
      { terminalId: 't2' },
    ]);
    expect(screen.getByText(t('terminal.empty.title'))).toBeVisible();
    expect(screen.getByText(t('terminal.empty.description'))).toBeVisible();
  });

  it('splits: two terminals side by side, each its own shell and size — S-137', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty('t1');
    views.last().size = { cols: 60, rows: 30 };

    click(tool(t('terminal.toolbar.split')));
    socket.answer('terminal.open', 'terminal.opened', { ...OPENED, terminalId: 't2' });
    await settle();
    views.last().size = { cols: 40, rows: 30 };
    await act(async () => {
      terminalController(A)
        .runtime(terminalController(A).store.getState().terminals[0]!.key)
        ?.fit();
      terminalController(A)
        .runtime(terminalController(A).store.getState().terminals[1]!.key)
        ?.fit();
      await new Promise((resolve) => setTimeout(resolve, 200));
    });

    expect(
      screen.getAllByRole('region', { name: t('terminal.pane.label', { name: 'bash' }) }),
    ).toHaveLength(2);
    expect(socket.sent('terminal.open')).toHaveLength(2);
    expect(socket.sent('terminal.resize').map((frame) => frame['payload'])).toEqual(
      expect.arrayContaining([
        { terminalId: 't1', cols: 60, rows: 30 },
        { terminalId: 't2', cols: 40, rows: 30 },
      ]),
    );

    click(screen.getAllByRole('button', { name: t('terminal.tab.actions', { name: 'bash' }) })[1]!);
    click(tool(t('terminal.toolbar.kill')));
    expect(
      screen.getAllByRole('region', { name: t('terminal.pane.label', { name: 'bash' }) }),
    ).toHaveLength(1);
  });

  it('renames, gives an icon and a colour; the title follows the shell until renamed — S-138', async () => {
    const user = userEvent.setup();
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    socket.receive(
      terminalEvent('terminal.titleChanged', 1, {
        terminalId: 't1',
        title: 'server',
        process: 'bash',
      }),
    );
    expect(screen.getByRole('button', { name: 'server' })).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: t('terminal.tab.actions', { name: 'server' }) }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('terminal.tab.rename') }));
    const field = await screen.findByRole('textbox', { name: t('terminal.tab.renameField') });
    await user.type(field, 'api{Enter}');
    socket.receive(
      terminalEvent('terminal.titleChanged', 2, {
        terminalId: 't1',
        title: 'other',
        process: 'bash',
      }),
    );
    expect(screen.getByRole('button', { name: 'api' })).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: t('terminal.tab.actions', { name: 'api' }) }),
    );
    await user.click(await screen.findByRole('menuitemradio', { name: t('terminal.icon.rocket') }));
    await user.click(
      screen.getByRole('button', { name: t('terminal.tab.actions', { name: 'api' }) }),
    );
    await user.click(
      await screen.findByRole('menuitemradio', { name: t('terminal.color.warning') }),
    );

    expect(terminalController(A).store.getState().terminals[0]).toMatchObject({
      name: 'api',
      icon: 'rocket',
      color: 'warning',
    });

    await user.dblClick(screen.getByRole('button', { name: 'api' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'api' })).toBeVisible();
  });

  it('asks before closing a terminal with a program running, naming it; an idle shell closes — S-139', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    socket.receive(
      terminalEvent('terminal.titleChanged', 1, { terminalId: 't1', title: 'top', process: 'top' }),
    );

    click(tool(t('terminal.toolbar.kill')));
    const dialog = await screen.findByRole('dialog', {
      name: t('terminal.close.title', { name: 'top' }),
    });
    expect(
      within(dialog).getByText(t('terminal.close.description', { process: 'top' })),
    ).toBeVisible();
    expect(within(dialog).getByRole('button', { name: t('terminal.close.keep') })).toHaveFocus();
    click(within(dialog).getByRole('button', { name: t('terminal.close.keep') }));
    expect(socket.sent('terminal.close')).toEqual([]);

    socket.receive(
      terminalEvent('terminal.titleChanged', 2, { terminalId: 't1', title: 'top', process: 'top' }),
    );
    click(tool(t('terminal.toolbar.kill')));
    click(await screen.findByRole('button', { name: t('terminal.close.confirm') }));
    expect(socket.sent('terminal.close')).toHaveLength(1);

    await openFromEmpty('t2');
    socket.receive(
      terminalEvent('terminal.titleChanged', 1, { terminalId: 't2', title: '~', process: 'bash' }),
    );
    click(tool(t('terminal.toolbar.kill')));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(socket.sent('terminal.close')).toHaveLength(2);
  });

  it('maximizes and restores the panel — S-142', async () => {
    fakeTerminalApi();
    await showPanel();

    click(tool(t('terminal.toolbar.maximize')));
    expect(folderTabStore(A).getState().panelMaximized).toBe(true);
    click(tool(t('terminal.toolbar.restore')));
    expect(folderTabStore(A).getState().panelMaximized).toBe(false);
  });
});

describe('refusals, sign-in and reconnection on screen — plan 12, B-20', () => {
  it('off: says who turns it on and where, with no retry — S-150, S-162', async () => {
    fakeTerminalApi({ list: () => aListing([], { enabled: false }) });
    await showPanel();

    expect(screen.getByText(t('terminal.disabled.title'))).toBeVisible();
    expect(screen.getByText(t('terminal.disabled.description'))).toBeVisible();
    expect(screen.queryByRole('button', { name: t('common.action.retry') })).toBeNull();
    expect(tool(t('terminal.toolbar.new'))).toBeDisabled();
  });

  it('off as the open learns it — TERMINAL_DISABLED — S-150', async () => {
    fakeTerminalApi();
    await showPanel();
    click(screen.getByRole('button', { name: t('terminal.empty.action') }));
    socket.refuse('terminal.open', 'TERMINAL_DISABLED', 'terminal.error.disabled');
    await settle();

    expect(screen.getByText(t('terminal.disabled.description'))).toBeVisible();
  });

  it('step-up: explains why, sends to the provider with max_age, and never opens by itself on return — S-151', async () => {
    const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);
    const begin = vi
      .spyOn(auth, 'beginLogin')
      .mockResolvedValue('https://idp/authorize?max_age=300');
    fakeTerminalApi({ list: () => aListing([], { satisfiedUntil: null }) });
    const { unmount } = await showPanel();
    click(screen.getByRole('button', { name: t('terminal.empty.action') }));
    socket.refuse('terminal.open', 'STEP_UP_REQUIRED', 'terminal.error.stepUpRequired', {
      maxAgeSeconds: 300,
    });
    await settle();

    const dialog = await screen.findByRole('dialog', { name: t('terminal.stepUp.title') });
    expect(
      within(dialog).getByText(t('terminal.stepUp.description', { minutes: 5 })),
    ).toBeVisible();
    expect(within(dialog).getByText(t('terminal.stepUp.noAutoOpen'))).toBeVisible();
    click(within(dialog).getByRole('button', { name: t('terminal.stepUp.signIn') }));
    await settle();
    expect(begin).toHaveBeenCalledWith(expect.any(String), sessionStorage, fetch, 300);
    expect(assign).toHaveBeenCalledWith('https://idp/authorize?max_age=300');

    // Back from the provider: a page made anew.
    unmount();
    terminalController(A).dispose();
    fakeTerminalApi({ list: () => aListing() });
    await showPanel();
    expect(screen.getByRole('button', { name: t('terminal.empty.action') })).toBeVisible();
    expect(socket.sent('terminal.open')).toHaveLength(1);
  });

  it('step-up: warns that open terminals survive only within their grace, and can be put off', async () => {
    fakeTerminalApi({ list: () => aListing([aListedTerminal('t1')]) });
    await showPanel();
    socket.refuse('terminal.attach', 'STEP_UP_REQUIRED', 'terminal.error.stepUpRequired', {
      maxAgeSeconds: 60,
    });
    await settle();

    expect(await screen.findByText(t('terminal.stepUp.grace', { count: 1 }))).toBeVisible();
    click(screen.getByRole('button', { name: t('terminal.stepUp.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('limit: says the number and how to free a place — S-152', async () => {
    fakeTerminalApi();
    await showPanel();
    click(screen.getByRole('button', { name: t('terminal.empty.action') }));
    socket.refuse('terminal.open', 'TERMINAL_LIMIT_REACHED', 'terminal.error.limitReached', {
      limit: 4,
    });
    await settle();

    expect(screen.getByRole('alert')).toHaveTextContent(
      t('terminal.error.limitReached', { limit: 4 }),
    );
    click(screen.getByRole('button', { name: t('terminal.action.dismiss') }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('another failure: the error with its trace and a way to try again', async () => {
    fakeTerminalApi({
      list: () => new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'tr-9'),
    });
    await showPanel();

    expect(screen.getByText(t('common.error.traceLabel', { traceId: 'tr-9' }))).toBeVisible();
    click(screen.getByRole('button', { name: t('common.action.retry') }));
    expect(screen.queryByText(t('common.error.traceLabel', { traceId: 'tr-9' }))).toBeNull();
  });

  it('ended: the code, the reason translated and a new terminal — S-154', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    socket.receive(
      terminalEvent('terminal.exited', 1, { terminalId: 't1', code: 130, reason: 'idleTimeout' }),
    );

    expect(screen.getByText(t('terminal.exited.title'))).toBeVisible();
    expect(screen.getByText(t('terminal.exited.code', { code: 130 }))).toBeVisible();
    expect(screen.getByText(t('terminal.exitReason.idleTimeout'))).toBeVisible();
    const bar = screen
      .getByText(t('terminal.exited.title'))
      .closest('[role="status"]') as HTMLElement;
    click(within(bar).getByRole('button', { name: t('terminal.exited.newTerminal') }));
    expect(socket.sent('terminal.open')).toHaveLength(2);
  });

  it('ended by a signal, or gone: says so, and closes without asking the server', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    socket.receive(
      terminalEvent('terminal.exited', 1, {
        terminalId: 't1',
        code: null,
        signal: 'SIGKILL',
        reason: 'shutdown',
      }),
    );
    expect(screen.getByText(t('terminal.exited.signal', { signal: 'SIGKILL' }))).toBeVisible();

    click(screen.getByRole('button', { name: t('terminal.exited.close') }));
    expect(socket.sent('terminal.close')).toEqual([]);
  });

  it('taken by another window: says so, and brings it back — S-155', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();
    socket.receive(
      terminalEvent('terminal.detached', 1, { terminalId: 't1', reason: 'attachedElsewhere' }),
    );

    expect(screen.getByText(t('terminal.detached.title'))).toBeVisible();
    click(screen.getByRole('button', { name: t('terminal.detached.bringBack') }));
    expect(socket.lastSent('terminal.attach')['payload']).toEqual({ terminalId: 't1' });
    socket.answer('terminal.attach', 'terminal.attached', {
      terminalId: 't1',
      cols: 80,
      rows: 24,
      snapshot: 'x',
      seq: 1,
    });
    await settle();
    expect(screen.queryByText(t('terminal.detached.title'))).toBeNull();
  });

  it('a key refused as TERMINAL_LOCKED is a terminal taken elsewhere — S-155', async () => {
    fakeTerminalApi();
    await showPanel();
    await openFromEmpty();

    views.last().type('l');
    socket.refuse('terminal.input', 'TERMINAL_LOCKED', 'terminal.error.locked');

    expect(screen.getByText(t('terminal.detached.title'))).toBeVisible();
  });
});
