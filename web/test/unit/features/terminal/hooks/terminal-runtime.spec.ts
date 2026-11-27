import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTerminalRuntime } from '@/features/terminal/hooks/terminal-runtime';
import type { RuntimeDeps } from '@/features/terminal/hooks/terminal-runtime';
import { terminalPanelStore } from '@/features/terminal/store/panel.store';
import { useTerminalPreferences } from '@/features/terminal/store/preferences.store';
import { useTheme } from '@/shared/hooks/useTheme';
import { installFakeViews, settle } from '../../../../support/terminal';
import type { FakeViews } from '../../../../support/terminal';
import { FakeChannel, manualClock } from './fake-channel';

const FOLDER = '/srv/app';

function aRuntime(overrides: Partial<RuntimeDeps> = {}) {
  const channel = new FakeChannel();
  const clock = manualClock();
  const store = terminalPanelStore(FOLDER);
  const opened: string[] = [];
  const files: [string, number, number][] = [];
  const clipboard = {
    writeText: vi.fn(() => Promise.resolve()),
    readText: vi.fn(() => Promise.resolve('pasted')),
  };
  store.setState({
    terminals: [
      {
        terminalId: null,
        key: 'k1',
        profile: 'bash',
        status: 'connecting',
        title: null,
        process: null,
        name: null,
        icon: 'terminal',
        color: 'default',
        group: 'k1',
        exit: null,
        reconnected: false,
        error: null,
      },
    ],
    active: 'k1',
  });
  const runtime = createTerminalRuntime({
    folder: FOLDER,
    key: 'k1',
    channel,
    store,
    schedule: clock.schedule,
    openFile: (path, line, column) => files.push([path, line, column]),
    openUrl: (url) => opened.push(url),
    mac: false,
    clipboard: () => clipboard as unknown as Clipboard,
    ...overrides,
  });
  return { runtime, channel, clock, store, opened, files, clipboard };
}

describe('the runtime of one terminal — plan 12, B-16, B-17, B-19', () => {
  let views: FakeViews;

  beforeEach(() => {
    views = installFakeViews();
  });

  it('keeps output that arrives before its view, and writes it in order', async () => {
    const { runtime, channel } = aRuntime();

    runtime.bind('t1', '/bin/bash');
    channel.listener('t1').output('a');
    channel.listener('t1').output('b');
    await settle();
    channel.listener('t1').output('c');

    expect(views.last().written).toEqual(['a', 'b', 'c']);
  });

  it('sends what the person types, paced — S-129', async () => {
    const { runtime, channel } = aRuntime();
    runtime.bind('t1', '/bin/bash');
    await settle();

    views.last().type('l');
    views.last().type('s');

    expect(channel.inputs).toEqual([['t1', 'l']]);
  });

  it('follows the title, and tells a program from the idle shell — S-138, S-139', () => {
    const { runtime, channel, store } = aRuntime();
    runtime.bind('t1', '/usr/bin/bash');

    channel.listener('t1').titleChanged('vim notes', 'vim');
    expect(store.getState().terminals[0]).toMatchObject({ title: 'vim notes', process: 'vim' });
    channel.listener('t1').titleChanged('~', 'bash');
    expect(store.getState().terminals[0]?.process).toBeNull();
    channel.listener('t1').titleChanged('~', '');
    expect(store.getState().terminals[0]?.process).toBeNull();
  });

  it('says it ended, was taken elsewhere, or is gone — S-154, S-155', () => {
    const { runtime, channel, store } = aRuntime();
    runtime.bind('t1', '/bin/bash');
    const listener = channel.listener('t1');

    listener.detached();
    expect(store.getState().terminals[0]?.status).toBe('detached');
    listener.refused({ code: 'TERMINAL_LOCKED' } as never);
    expect(store.getState().terminals[0]?.status).toBe('detached');
    listener.refused({ code: 'RATE_LIMITED' } as never);
    expect(store.getState().terminals[0]?.status).toBe('detached');
    listener.refused({ code: 'TERMINAL_NOT_FOUND' } as never);
    expect(store.getState().terminals[0]).toMatchObject({ status: 'exited', exit: null });
    listener.exited({ code: 2, signal: null, reason: 'processExited' });
    expect(store.getState().terminals[0]).toMatchObject({ status: 'exited', exit: { code: 2 } });
  });

  it('draws the snapshot again on a reattach, never printing twice — S-153', async () => {
    const { runtime, channel } = aRuntime();
    await runtime.attach();
    expect(channel.attaches).toHaveLength(0);
    runtime.bind('t1', '/bin/bash');

    const attaching = runtime.attach();
    channel.attaches[0]?.resolve({
      terminalId: 't1',
      cols: 90,
      rows: 20,
      snapshot: 'screen',
      seq: 3,
    });
    await attaching;

    expect(views.last().resets).toBe(1);
    expect(views.last().written).toEqual(['screen']);
    expect(runtime.size()).toEqual({ cols: 90, rows: 20 });
  });

  it('tells the shell one size, after the panel stops moving — S-132', async () => {
    const { runtime, channel, clock } = aRuntime();
    runtime.bind('t1', '/bin/bash');
    const container = document.createElement('div');
    runtime.mount(container, () => undefined);
    await settle();

    runtime.fit();
    runtime.fit();
    runtime.fit();
    clock.flush();
    expect(channel.resizes).toEqual([['t1', 100, 30]]);

    runtime.fit();
    clock.flush();
    expect(channel.resizes).toHaveLength(1);
    runtime.unmount();
    runtime.fit();
    clock.flush();
    expect(channel.resizes).toHaveLength(1);
  });

  it('asks before a paste of several lines, unless the shell brackets it — S-131', async () => {
    const { runtime, store } = aRuntime();
    runtime.bind('t1', '/bin/bash');
    await settle();
    const view = views.last();

    act(() => view.events.paste('one line\n'));
    expect(view.pasted).toEqual(['one line\n']);
    act(() => view.events.paste('rm -rf build\nmake\n'));
    expect(store.getState().pasteRequest).toEqual({ key: 'k1', text: 'rm -rf build\nmake\n' });

    view.bracketed = true;
    act(() => view.events.paste('a\nb'));
    expect(view.pasted).toEqual(['one line\n', 'a\nb']);

    view.bracketed = false;
    useTerminalPreferences.getState().set('pasteWarning', false);
    act(() => view.events.paste('c\nd'));
    expect(view.pasted).toContain('c\nd');
    runtime.paste('confirmed');
    expect(view.pasted.at(-1)).toBe('confirmed');
  });

  it('copies and pastes by its keys, and says so when the clipboard is refused — S-134', async () => {
    const { runtime, clipboard, store } = aRuntime();
    runtime.bind('t1', '/bin/bash');
    await settle();
    const view = views.last();
    view.selectionText = 'picked';

    expect(view.press({ key: 'c', code: 'KeyC', ctrlKey: true })).toBe(true);
    expect(clipboard.writeText).toHaveBeenCalledWith('picked');
    expect(view.press({ key: 'V', code: 'KeyV', ctrlKey: true, shiftKey: true })).toBe(true);
    await settle();
    expect(view.pasted).toEqual(['pasted']);

    clipboard.readText.mockRejectedValueOnce(new Error('NotAllowedError'));
    runtime.pasteFromClipboard();
    await settle();
    expect(store.getState().clipboardRefused).toBe(true);

    view.selectionText = '';
    runtime.copy();
    expect(clipboard.writeText).toHaveBeenCalledTimes(1);
  });

  it('says so when there is no clipboard at all — S-134', async () => {
    const { runtime, store } = aRuntime({ clipboard: () => undefined });
    runtime.bind('t1', '/bin/bash');
    await settle();
    views.last().selectionText = 'x';

    runtime.copy();
    expect(store.getState().clipboardRefused).toBe(true);
    store.setState({ clipboardRefused: false });
    runtime.pasteFromClipboard();
    expect(store.getState().clipboardRefused).toBe(true);
  });

  it('copies on select when the visitor asked for it', async () => {
    const { runtime, clipboard } = aRuntime();
    await settle();
    const view = views.last();

    view.selectionText = 'a';
    act(() => view.events.selectionChanged());
    expect(clipboard.writeText).not.toHaveBeenCalled();
    useTerminalPreferences.getState().set('copyOnSelect', true);
    act(() => view.events.selectionChanged());
    expect(clipboard.writeText).toHaveBeenCalledWith('a');
    view.selectionText = '';
    act(() => view.events.selectionChanged());
    expect(clipboard.writeText).toHaveBeenCalledTimes(1);
    runtime.dispose();
  });

  it('opens find, the accessible view and leaves the terminal by its keys — S-135', async () => {
    const leave = vi.fn();
    const { runtime, store } = aRuntime();
    runtime.mount(document.createElement('div'), leave);
    await settle();
    const view = views.last();

    view.press({ key: 'f', code: 'KeyF', ctrlKey: true });
    expect(store.getState().findOpen).toBe('k1');
    view.press({ key: 'F2', code: 'F2', altKey: true });
    expect(store.getState().bufferOpen).toBe(true);
    view.press({ key: 'Escape', code: 'Escape', shiftKey: true });
    expect(view.blurs).toBe(1);
    expect(leave).toHaveBeenCalled();
  });

  it('leaves every other key to the shell, except what the workbench keeps — S-161', async () => {
    aRuntime();
    await settle();
    const view = views.last();

    expect(view.press({ key: 'p', code: 'KeyP', ctrlKey: true })).toBe(false);
    expect(view.press({ key: 'P', code: 'KeyP', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(view.press({ key: '`', code: 'Backquote', ctrlKey: true })).toBe(true);
  });

  it('marks commands, goes between them, selects and copies one — S-147', async () => {
    const { runtime, store, clipboard } = aRuntime();
    await settle();
    const view = views.last();

    view.shell('A');
    view.shell('B');
    view.shell('E;make test');
    view.shell('C');
    view.cursorLine = 4;
    view.shell('D;2');
    view.shell('A');
    view.shell('D');
    view.shell('A');
    view.shell('E;ls');
    view.shell('C');
    view.cursorLine = 9;
    view.shell('D;0');
    view.shell('P;Cwd=/srv/app/sub');
    view.shell('X');
    view.buffer = Array.from({ length: 12 }, () => 'line');

    expect(store.getState().marks['k1']).toEqual([
      { id: 1, commandLine: 'make test', exitCode: 2 },
      { id: 3, commandLine: 'ls', exitCode: 0 },
    ]);
    expect(view.marks.map((mark) => mark.outcome)).toEqual(['failure', null, 'success']);
    expect(view.marks[1]?.disposed).toBe(true);

    view.marks[0]!.at = 0;
    view.marks[2]!.at = 5;
    runtime.selectCommandOutput();
    expect(view.selected.at(-1)).toEqual([5, 11]);
    runtime.goToCommand('previous');
    expect(view.scrolled.at(-1)).toBe(5);
    runtime.goToCommand('previous');
    runtime.goToCommand('previous');
    expect(view.scrolled.at(-1)).toBe(0);
    runtime.selectCommandOutput();
    expect(view.selected.at(-1)).toEqual([0, 4]);
    runtime.copyCommand();
    expect(clipboard.writeText).toHaveBeenCalledWith('make test');
    view.press({ key: 'ArrowDown', code: 'ArrowDown', ctrlKey: true });
    expect(view.scrolled.at(-1)).toBe(5);
    view.press({ key: 'ArrowUp', code: 'ArrowUp', ctrlKey: true });
    expect(view.scrolled.at(-1)).toBe(0);
  });

  it('has no commands to go to without shell integration — S-147', async () => {
    const { runtime, store } = aRuntime();
    await settle();

    runtime.goToCommand('next');
    runtime.selectCommandOutput();
    runtime.copyCommand();

    expect(store.getState().marks['k1']).toBeUndefined();
    expect(views.last().scrolled).toEqual([]);
  });

  it('finds links relative to the shell directory, and opens only safe ones — S-145, S-146', async () => {
    const { runtime, opened, files } = aRuntime();
    await settle();
    const view = views.last();
    view.shell('P;Cwd=/srv/app/web');

    const [file] = view.links('src/a.ts:3:2');
    act(() => view.events.openLink(file!));
    act(() =>
      view.events.openLink({ start: 1, end: 2, target: { kind: 'url', url: 'https://x.dev' } }),
    );
    act(() =>
      view.events.openLink({
        start: 1,
        end: 2,
        target: { kind: 'url', url: 'javascript:alert(1)' },
      }),
    );

    expect(files).toEqual([['web/src/a.ts', 3, 2]]);
    expect(opened).toEqual(['https://x.dev']);
    runtime.dispose();
  });

  it('makes no path a link without the editor', async () => {
    aRuntime({ openFile: null });
    await settle();

    expect(views.last().links('src/a.ts:3')).toEqual([]);
    act(() =>
      views.last().events.openLink({
        start: 1,
        end: 2,
        target: { kind: 'file', path: 'a', line: 1, column: 1 },
      }),
    );
  });

  it('finds in the scrollback and keeps where the find stands — S-143', async () => {
    const { runtime, store } = aRuntime();
    await settle();
    const view = views.last();

    runtime.find('err', { regex: false, caseSensitive: true, wholeWord: false }, 'next');
    act(() => view.events.findResults({ index: 0, count: 3 }));
    expect(store.getState().findResults['k1']).toEqual({ index: 0, count: 3 });
    runtime.clearFind();
    expect(store.getState().findResults['k1']).toBeUndefined();
    expect(view.finds[0]?.query).toBe('err');
    expect(view.findCleared).toBe(1);
  });

  it('hands its selection or last lines to the agent, and its text to the accessible view — S-148, S-135', async () => {
    const { runtime } = aRuntime();
    expect(runtime.context()).toBeNull();
    expect(runtime.text()).toBe('');
    await settle();
    views.last().buffer = ['$ ls', 'a b', ''];

    expect(runtime.context()).toEqual({
      content: '$ ls\na b',
      truncated: false,
      source: 'lastLines',
    });
    expect(runtime.text()).toBe('$ ls\na b');
  });

  it('types a text and runs it — S-149', async () => {
    const { runtime, channel } = aRuntime();
    runtime.bind('t1', '/bin/bash');
    await settle();

    runtime.run('npm test');
    expect(channel.inputs).toEqual([['t1', 'npm test\n']]);
  });

  it('clears, selects all and focuses its view', async () => {
    const { runtime } = aRuntime();
    runtime.clear();
    await settle();

    runtime.clear();
    runtime.selectAll();
    runtime.focus();

    expect(views.last()).toMatchObject({ clears: 1, allSelected: 1, focuses: 1 });
  });

  it('repaints with the preferences and the theme, without reopening — S-133, S-158', async () => {
    const { runtime } = aRuntime();
    await settle();
    const view = views.last();

    act(() => useTerminalPreferences.getState().set('fontSize', 16));
    act(() => useTheme.getState().setTheme('dark'));

    expect(view.options.at(-2)?.fontSize).toBe(16);
    expect(view.options).toHaveLength(3);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    runtime.dispose();
    act(() => useTerminalPreferences.getState().set('fontSize', 12));
    expect(view.options).toHaveLength(3);
    expect(view.disposed).toBe(true);
    document.documentElement.classList.remove('dark');
  });

  it('drops a view that arrives after it was disposed', async () => {
    const { runtime } = aRuntime();
    runtime.mount(document.createElement('div'), () => undefined);
    runtime.dispose();
    await settle();

    expect(views.last().disposed).toBe(true);
    expect(views.last().container).toBeNull();
  });

  it('handles what comes before its view, its id or its mount', async () => {
    const { runtime, channel, store } = aRuntime();
    const view = views.last();

    runtime.copy();
    view.events.data('early');
    act(() => view.events.shellSequence('A'));
    act(() => view.events.shellSequence('E;x'));
    act(() => view.events.shellSequence('C'));
    view.press({ key: 'Escape', code: 'Escape', shiftKey: true });
    expect(channel.inputs).toEqual([]);
    expect(store.getState().marks['k1']).toEqual([{ id: 1, commandLine: 'x', exitCode: null }]);
    await settle();

    runtime.mount(document.createElement('div'), () => undefined);
    await settle();
    runtime.fit();
    expect(channel.resizes).toEqual([]);
    runtime.goToCommand('previous');
    runtime.selectCommandOutput();
    expect(view.scrolled).toEqual([]);
  });

  it('marks a command line or a run before any prompt as nothing', async () => {
    const { store } = aRuntime();
    await settle();

    views.last().shell('E;ls');
    views.last().shell('C');
    views.last().shell('D;0');

    expect(store.getState().marks['k1']).toEqual([]);
  });

  it('keeps only the last commands', async () => {
    const { store } = aRuntime();
    await settle();
    const view = views.last();

    for (let command = 0; command < 502; command += 1) {
      act(() => {
        view.events.shellSequence('A');
        view.events.shellSequence('C');
      });
    }

    expect(store.getState().marks['k1']).toHaveLength(500);
    expect(view.marks[0]?.disposed).toBe(true);
  });

  it('draws with the system font when asked, and runs a line as it is', async () => {
    useTerminalPreferences.getState().set('fontFamily', 'system');
    const { runtime, channel } = aRuntime();
    runtime.bind('t1', '/bin/bash');
    await settle();

    runtime.run('ls\n');

    expect(views.last().options[0]?.fontFamily).toBe('monospace');
    expect(channel.inputs).toEqual([['t1', 'ls\n']]);
  });
});
