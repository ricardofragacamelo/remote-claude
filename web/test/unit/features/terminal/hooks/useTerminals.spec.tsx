import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { besideOf, setTerminalDeps } from '@/features/terminal/hooks/terminal-controller';
import { useTerminals } from '@/features/terminal/hooks/useTerminals';
import { folderTabStore } from '@/features/workbench';
import { installFakeViews, settle } from '../../../../support/terminal';
import type { FakeViews } from '../../../../support/terminal';
import { providers } from '../../../../support/render';
import { FakeChannel, manualClock } from './fake-channel';

const A = '/srv/hook';

describe('the panel’s hook of a folder’s terminals — plan 12, B-16', () => {
  let channel: FakeChannel;
  let views: FakeViews;

  beforeEach(() => {
    views = installFakeViews();
    channel = new FakeChannel();
    setTerminalDeps(() => ({
      channel,
      list: () => new Promise(() => undefined),
      runtimeDeps: {
        schedule: manualClock().schedule,
        openFile: null,
        openUrl: () => undefined,
        mac: false,
        clipboard: () => undefined,
      },
    }));
  });

  it('does nothing on the active terminal while there is none', () => {
    const { result } = renderHook(() => useTerminals(A), { wrapper: providers() });

    act(() => {
      result.current.kill();
      result.current.clear();
      result.current.confirmClose();
      result.current.confirmPaste();
    });

    expect(result.current).toMatchObject({
      active: null,
      shown: [],
      integrated: false,
      commands: [],
    });
    expect(channel.closes).toEqual([]);
  });

  it('acts on the active terminal — every action of the panel', async () => {
    const { result } = renderHook(() => useTerminals(A), { wrapper: providers() });
    act(() => {
      result.current.open('zsh');
    });
    channel.opens[0]?.resolve({
      terminalId: 't1',
      profile: 'zsh',
      shell: '/bin/zsh',
      cols: 80,
      rows: 24,
    });
    await settle();
    const view = views.last();

    act(() => {
      result.current.clear();
      result.current.selectAll();
      result.current.focus();
      result.current.goToCommand('next');
      result.current.selectCommandOutput();
      result.current.copyCommand();
      result.current.openFind();
      result.current.setBufferOpen(true);
      result.current.setHelpOpen(true);
      result.current.setMaximized(true);
      result.current.restyle(result.current.active!.key, { color: 'success' });
      result.current.rename(result.current.active!.key, 'build');
      result.current.dismissRefusal();
      result.current.dismissClipboard();
    });

    expect(channel.opens[0]?.request.profile).toBe('zsh');
    expect(view).toMatchObject({ clears: 1, allSelected: 1, focuses: 1 });
    expect(result.current).toMatchObject({ bufferOpen: true, helpOpen: true, maximized: true });
    expect(result.current.active).toMatchObject({ name: 'build', color: 'success' });
    act(() => {
      result.current.setBufferOpen(false);
    });
    expect(view.focuses).toBe(2);

    act(() => {
      result.current.split();
    });
    expect(channel.opens[1]?.request).not.toHaveProperty('profile');
    channel.opens[1]?.resolve({
      terminalId: 't2',
      profile: 'zsh',
      shell: '/bin/zsh',
      cols: 80,
      rows: 24,
    });
    await settle();
    act(() => {
      result.current.reattach(result.current.active!.key);
      result.current.activate(result.current.terminals[0]!.key);
    });
    expect(channel.attaches).toHaveLength(1);

    channel.listener('t1').titleChanged('vim', 'vim');
    act(() => {
      result.current.kill();
    });
    expect(result.current.closeRequest?.process).toBe('vim');
    act(() => {
      result.current.cancelClose();
    });
    expect(result.current.closeRequest).toBeNull();
    act(() => {
      result.current.close(result.current.terminals[0]!.key);
      result.current.confirmClose();
    });
    expect(channel.closes).toEqual(['t1']);
    expect(result.current.shown.map((terminal) => terminal.terminalId)).toEqual(['t2']);
    folderTabStore(A).getState().setPanelMaximized(false);
  });

  it('pastes what was confirmed, and drops what was not', async () => {
    const { result } = renderHook(() => useTerminals(A), { wrapper: providers() });
    act(() => {
      result.current.open();
    });
    channel.opens[0]?.resolve({
      terminalId: 't1',
      profile: 'bash',
      shell: '/bin/bash',
      cols: 80,
      rows: 24,
    });
    await settle();
    const view = views.last();

    act(() => view.events.paste('a\nb'));
    act(() => {
      result.current.cancelPaste();
    });
    act(() => view.events.paste('c\nd'));
    act(() => {
      result.current.confirmPaste();
    });

    expect(view.pasted).toEqual(['c\nd']);
  });

  it('opens beside a terminal, or in a group of its own', () => {
    expect(besideOf(null)).toEqual({});
    expect(besideOf('t3')).toEqual({ beside: 't3' });
  });
});
