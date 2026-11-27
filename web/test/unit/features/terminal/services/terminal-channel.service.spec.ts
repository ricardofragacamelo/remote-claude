import { describe, expect, it, vi } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { createTerminalChannel } from '@/features/terminal/services/terminal-channel.service';
import type { TerminalListener } from '@/features/terminal/services/terminal-channel.service';
import type { ConnectionStatus } from '@/shared/api/ws-client';
import { logger } from '@/shared/logging/logger';

/** The socket as the channel sees it — a test drives it. */
function aTransport() {
  const issued: { id: string; type: string; payload: Readonly<Record<string, unknown>> }[] = [];
  let observer: ((frame: Envelope) => void) | null = null;
  let watcher: ((status: ConnectionStatus) => void) | null = null;
  let up = true;

  return {
    issued,
    transport: {
      issue: (type: string, payload: Readonly<Record<string, unknown>>) => {
        if (!up) return null;
        const id = `f${String(issued.length + 1)}`;
        issued.push({ id, type, payload });
        return id;
      },
      observe: (listener: (frame: Envelope) => void) => {
        observer = listener;
        return () => undefined;
      },
      onStatus: (listener: (status: ConnectionStatus) => void) => {
        watcher = listener;
        listener('ready');
        return () => undefined;
      },
      limits: () => ({ maxFrameBytes: 100, maxFramesPerSecond: 10 }),
    },
    frame(frame: Partial<Envelope> & { type: string; kind: Envelope['kind'] }) {
      observer?.({ v: 1, id: 'srv', ts: 'now', ...frame } as Envelope);
    },
    status(status: ConnectionStatus) {
      up = status === 'ready';
      watcher?.(status);
    },
  };
}

function aListener(): TerminalListener & { heard: unknown[][] } {
  const heard: unknown[][] = [];
  return {
    heard,
    output: (data) => heard.push(['output', data]),
    titleChanged: (title, process) => heard.push(['title', title, process]),
    exited: (exit) => heard.push(['exited', exit]),
    detached: () => heard.push(['detached']),
    refused: (error) => heard.push(['refused', error.code]),
  };
}

describe('the terminal frames of one socket — plan 12, B-16', () => {
  it('opens and answers by correlation, never by a stranger’s ack', async () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);

    const opening = channel.open({ folder: '/a', cols: 80, rows: 24, profile: 'zsh' });
    socket.frame({ kind: 'ack', type: 'terminal.opened', correlationId: 'other', payload: {} });
    socket.frame({ kind: 'ack', type: 'terminal.attached', correlationId: 'f1', payload: {} });
    socket.frame({
      kind: 'ack',
      type: 'terminal.opened',
      correlationId: 'f1',
      payload: { terminalId: 't1', profile: 'zsh', shell: '/bin/zsh', cols: 80, rows: 24 },
    });

    expect(socket.issued[0]).toEqual({
      id: 'f1',
      type: 'terminal.open',
      payload: { folder: '/a', cols: 80, rows: 24, profile: 'zsh' },
    });
    await expect(opening).resolves.toEqual({
      terminalId: 't1',
      profile: 'zsh',
      shell: '/bin/zsh',
      cols: 80,
      rows: 24,
    });
    expect(channel.limits()).toEqual({ maxFrameBytes: 100, maxFramesPerSecond: 10 });
    expect(channel.isReady()).toBe(true);
  });

  it('turns a refusal of the open into its error, with the params', async () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);

    const opening = channel.open({ folder: '/a', cols: 80, rows: 24 });
    socket.frame({
      kind: 'error',
      type: 'error',
      correlationId: 'f1',
      traceId: 'tr',
      payload: {
        code: 'STEP_UP_REQUIRED',
        messageKey: 'terminal.error.stepUpRequired',
        params: { maxAgeSeconds: 300 },
      },
    });

    await expect(opening).rejects.toMatchObject({
      code: 'STEP_UP_REQUIRED',
      params: { maxAgeSeconds: 300 },
    });
    expect(socket.issued[0]?.payload).not.toHaveProperty('profile');
  });

  it('reads a refusal with nothing in it as the unexpected error', async () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);

    const attaching = channel.attach('t1');
    socket.frame({ kind: 'error', type: 'error', correlationId: 'f1', payload: { params: 'x' } });

    await expect(attaching).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      messageKey: 'common.error.unexpected',
      params: {},
    });
  });

  it('attaches with the snapshot, and drops what the snapshot already holds — S-153', async () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);
    const listener = aListener();
    channel.listen('t1', listener);

    const attaching = channel.attach('t1');
    socket.frame({
      kind: 'ack',
      type: 'terminal.attached',
      correlationId: 'f1',
      payload: { terminalId: 't1', cols: 90, rows: 20, snapshot: 'screen', seq: 5 },
    });
    await expect(attaching).resolves.toEqual({
      terminalId: 't1',
      cols: 90,
      rows: 20,
      snapshot: 'screen',
      seq: 5,
    });

    socket.frame({
      kind: 'event',
      type: 'terminal.output',
      seq: 5,
      payload: { terminalId: 't1', data: 'old' },
    });
    socket.frame({
      kind: 'event',
      type: 'terminal.output',
      seq: 6,
      payload: { terminalId: 't1', data: 'new' },
    });
    socket.frame({
      kind: 'event',
      type: 'terminal.output',
      seq: 6,
      payload: { terminalId: 't1', data: 'again' },
    });

    expect(listener.heard).toEqual([['output', 'new']]);
  });

  it('hands each terminal its own stream: title, exit, detach', () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);
    const mine = aListener();
    const other = aListener();
    const stop = channel.listen('t1', mine);
    channel.listen('t2', other);

    socket.frame({
      kind: 'event',
      type: 'terminal.titleChanged',
      seq: 1,
      payload: { terminalId: 't1', title: 'vim', process: 'vim' },
    });
    socket.frame({
      kind: 'event',
      type: 'terminal.detached',
      seq: 2,
      payload: { terminalId: 't1', reason: 'attachedElsewhere' },
    });
    socket.frame({
      kind: 'event',
      type: 'terminal.exited',
      seq: 3,
      payload: { terminalId: 't1', code: null, signal: 'SIGHUP', reason: 'viewerGone' },
    });
    socket.frame({
      kind: 'event',
      type: 'terminal.exited',
      seq: 4,
      payload: { terminalId: 't1', reason: 'weird' },
    });
    socket.frame({
      kind: 'event',
      type: 'terminal.unknown',
      seq: 5,
      payload: { terminalId: 't1' },
    });
    socket.frame({ kind: 'event', type: 'terminal.output', payload: { terminalId: 't1' } });
    stop();
    socket.frame({
      kind: 'event',
      type: 'terminal.output',
      seq: 9,
      payload: { terminalId: 't1', data: 'late' },
    });

    expect(mine.heard).toEqual([
      ['title', 'vim', 'vim'],
      ['detached'],
      ['exited', { code: null, signal: 'SIGHUP', reason: 'viewerGone' }],
      ['exited', { code: null, signal: null, reason: 'processExited' }],
      ['output', ''],
    ]);
    expect(other.heard).toEqual([]);
  });

  it('tells a terminal its keys were refused — another window took it — S-155', () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);
    const listener = aListener();
    channel.listen('t1', listener);

    expect(channel.input('t1', 'ls')).toBe(true);
    expect(channel.resize('t1', 100, 30)).toBe(true);
    expect(channel.close('t1')).toBe(true);
    expect(channel.detach('t1')).toBe(true);
    socket.frame({
      kind: 'error',
      type: 'error',
      correlationId: 'f1',
      payload: { code: 'TERMINAL_LOCKED', messageKey: 'terminal.error.locked' },
    });
    socket.frame({
      kind: 'error',
      type: 'error',
      correlationId: 'f1',
      payload: { code: 'TERMINAL_LOCKED', messageKey: 'terminal.error.locked' },
    });
    socket.frame({ kind: 'error', type: 'error', payload: { code: 'X' } });

    expect(socket.issued.map((each) => each.type)).toEqual([
      'terminal.input',
      'terminal.resize',
      'terminal.close',
      'terminal.detach',
    ]);
    expect(listener.heard).toEqual([['refused', 'TERMINAL_LOCKED']]);
  });

  it('forgets the oldest commands it remembers, past a ceiling', () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);
    const listener = aListener();
    channel.listen('t1', listener);

    for (let key = 0; key < 300; key += 1) channel.input('t1', 'x');
    socket.frame({
      kind: 'error',
      type: 'error',
      correlationId: 'f1',
      payload: { code: 'TERMINAL_LOCKED', messageKey: 'k' },
    });
    socket.frame({
      kind: 'error',
      type: 'error',
      correlationId: 'f300',
      payload: { code: 'TERMINAL_LOCKED', messageKey: 'k' },
    });

    expect(listener.heard).toEqual([['refused', 'TERMINAL_LOCKED']]);
  });

  it('fails what is owed when the socket goes, and tells who waits when it is back — S-127', async () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);
    const ready = vi.fn();
    const stop = channel.onReady(ready);

    const attaching = channel.attach('t1');
    socket.status('reconnecting');
    socket.status('reconnecting');
    await expect(attaching).rejects.toMatchObject({ code: 'NETWORK_UNREACHABLE' });
    expect(channel.isReady()).toBe(false);
    await expect(channel.open({ folder: '/a', cols: 1, rows: 1 })).rejects.toMatchObject({
      code: 'NETWORK_UNREACHABLE',
    });
    expect(channel.input('t1', 'x')).toBe(false);

    socket.status('ready');
    expect(ready).toHaveBeenCalledTimes(1);
    stop();
    socket.status('closed');
    socket.status('ready');
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('never logs what is typed nor what is printed — only its size — S-36', async () => {
    const debug = vi.spyOn(logger, 'debug');
    const warn = vi.spyOn(logger, 'warn');
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);
    channel.listen('t1', aListener());
    const secret = 'hunter2-the-sudo-password';

    channel.input('t1', `${secret}\r`);
    socket.frame({
      kind: 'event',
      type: 'terminal.output',
      seq: 1,
      payload: { terminalId: 't1', data: `echo ${secret}` },
    });
    const attaching = channel.attach('t1');
    socket.frame({
      kind: 'ack',
      type: 'terminal.attached',
      correlationId: 'f2',
      payload: { terminalId: 't1', cols: 1, rows: 1, snapshot: secret, seq: 2 },
    });
    await attaching;

    const logged = JSON.stringify([...debug.mock.calls, ...warn.mock.calls]);
    expect(logged).not.toContain(secret);
    expect(logged).toContain('"bytes"');
    vi.restoreAllMocks();
  });

  it('reads frames with nothing in them as nothing, and answers only what was asked', async () => {
    const socket = aTransport();
    const channel = createTerminalChannel(socket.transport);
    const first = aListener();
    const second = aListener();
    const stop = channel.listen('', first);
    channel.listen('', second);

    socket.frame({ kind: 'ack', type: 'terminal.opened' });
    socket.frame({ kind: 'event', type: 'terminal.output', seq: 1 });
    stop();
    socket.frame({ kind: 'event', type: 'terminal.output', seq: 2 });
    const attaching = channel.attach('t9');
    socket.frame({ kind: 'ack', type: 'terminal.attached', correlationId: 'f1' });
    const opening = channel.open({ folder: '/a', cols: 1, rows: 1 });
    socket.frame({ kind: 'error', type: 'error', correlationId: 'f2' });

    expect(first.heard).toEqual([['output', '']]);
    expect(second.heard).toEqual([
      ['output', ''],
      ['output', ''],
    ]);
    await expect(attaching).resolves.toEqual({
      terminalId: 't9',
      cols: 0,
      rows: 0,
      snapshot: '',
      seq: 0,
    });
    await expect(opening).rejects.toMatchObject({ code: 'INTERNAL_ERROR', traceId: 'srv' });
  });
});
