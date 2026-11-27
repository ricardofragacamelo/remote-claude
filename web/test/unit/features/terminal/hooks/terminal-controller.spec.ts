import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createTerminalController,
  existingController,
  forgetTerminals,
  refusalOf,
  setTerminalDeps,
  terminalController,
} from '@/features/terminal/hooks/terminal-controller';
import type { ControllerDeps } from '@/features/terminal/hooks/terminal-controller';
import type { TerminalListing } from '@/features/terminal/types/terminal';
import { AppError } from '@/shared/api/errors';
import * as editor from '@/features/editor';
import {
  aListedTerminal,
  aListing as listed,
  fakeTerminalApi,
  installFakeViews,
  settle,
} from '../../../../support/terminal';
import type { FakeViews } from '../../../../support/terminal';
import { FakeChannel, manualClock, refusal } from './fake-channel';

const A = '/srv/a';
const B = '/srv/b';

function listing(
  ids: readonly string[],
  overrides: Partial<TerminalListing> = {},
): TerminalListing {
  return {
    terminals: ids.map((terminalId) => ({
      terminalId,
      folder: A,
      profile: 'bash',
      shell: '/bin/bash',
      cols: 80,
      rows: 24,
      startedAt: 'x',
    })),
    enabled: true,
    stepUpUntil: null,
    maxPerUser: 4,
    maxConcurrent: 16,
    ...overrides,
  };
}

function aController(list: ControllerDeps['list'] = () => Promise.resolve(listing([]))) {
  const channel = new FakeChannel();
  const clock = manualClock();
  const deps: ControllerDeps = {
    channel,
    list,
    runtimeDeps: {
      schedule: clock.schedule,
      openFile: null,
      openUrl: () => undefined,
      mac: false,
      clipboard: () => undefined,
    },
  };
  return { controller: createTerminalController(A, deps), channel, clock, deps };
}

async function openOne(
  controller: ReturnType<typeof aController>['controller'],
  channel: FakeChannel,
  terminalId: string,
  options: Parameters<typeof controller.open>[0] = {},
) {
  const opening = controller.open(options);
  channel.opens
    .at(-1)
    ?.resolve({ terminalId, profile: 'bash', shell: '/bin/bash', cols: 80, rows: 24 });
  await opening;
}

describe('the terminals of one folder tab — plan 12, B-16', () => {
  let views: FakeViews;

  beforeEach(() => {
    views = installFakeViews();
  });

  it('reads the live terminals of the folder and reattaches them — S-123', async () => {
    const { controller, channel } = aController(() => Promise.resolve(listing(['t1', 't2'])));

    await controller.load();
    await settle();

    expect(controller.store.getState().terminals.map((each) => each.terminalId)).toEqual([
      't1',
      't2',
    ]);
    expect(channel.attaches.map((each) => each.terminalId)).toEqual(['t1', 't2']);
    channel.attaches[0]?.resolve({ terminalId: 't1', cols: 80, rows: 24, snapshot: '$ ', seq: 4 });
    await settle();
    expect(controller.store.getState().terminals[0]).toMatchObject({
      status: 'live',
      reconnected: false,
    });
    expect(controller.store.getState().facts).toMatchObject({ enabled: true, maxPerUser: 4 });
  });

  it('waits for the socket before it attaches what it listed — S-123', async () => {
    const { controller, channel } = aController(() => Promise.resolve(listing(['t1'])));
    channel.ready = false;

    await controller.load();
    expect(channel.attaches).toHaveLength(0);
    channel.up();
    await settle();
    expect(channel.attaches.map((each) => each.terminalId)).toEqual(['t1']);
  });

  it('keeps each folder’s terminals to itself — S-124', async () => {
    const channel = new FakeChannel();
    setTerminalDeps(() => ({ ...aController().deps, channel }));

    const a = terminalController(A);
    const b = terminalController(B);
    await openOne(a, channel, 'x');
    expect(a.store.getState().terminals).toHaveLength(1);
    expect(b.store.getState().terminals).toEqual([]);

    expect(a).toBe(terminalController(A));
    expect(a.store).not.toBe(b.store);
    expect(existingController(B)).toBe(b);
    forgetTerminals(A);
    expect(existingController(A)).toBeUndefined();
    expect(existingController(B)).toBe(b);
  });

  it('never opens again on a reconnect: lists and reattaches — S-127', async () => {
    const list = vi.fn(() => Promise.resolve(listing(['t1'])));
    const { controller, channel } = aController(list);
    await openOne(controller, channel, 't1');
    await openOne(controller, channel, 't9');
    list.mockResolvedValueOnce(listing(['t1']));

    channel.up();
    await settle();

    expect(channel.opens).toHaveLength(2);
    expect(channel.attaches.map((each) => each.terminalId)).toEqual(['t1']);
    channel.attaches[0]?.resolve({ terminalId: 't1', cols: 80, rows: 24, snapshot: '', seq: 1 });
    await settle();
    const [first, second] = controller.store.getState().terminals;
    expect(first).toMatchObject({ status: 'live', reconnected: true });
    expect(second).toMatchObject({ status: 'exited', exit: null });
  });

  it('reattaches every terminal when the list cannot be read after a reconnect', async () => {
    const list = vi.fn(() =>
      Promise.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't')),
    );
    const { controller, channel } = aController(list);
    await openOne(controller, channel, 't1');

    channel.up();
    await settle();

    expect(channel.attaches.map((each) => each.terminalId)).toEqual(['t1']);
    expect(controller.store.getState().refusal).toMatchObject({ kind: 'failed' });
  });

  it('never loses a terminal to a list that answers after it opened — S-128', async () => {
    let answer: (value: TerminalListing) => void = () => undefined;
    const { controller, channel } = aController(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );

    const loading = controller.load();
    const opening = controller.open();
    answer(listing(['t1']));
    await loading;
    channel.opens[0]?.resolve({
      terminalId: 't1',
      profile: 'bash',
      shell: '/bin/bash',
      cols: 80,
      rows: 24,
    });
    await opening;
    await settle();

    const terminals = controller.store.getState().terminals;
    expect(terminals).toHaveLength(1);
    expect(terminals[0]).toMatchObject({ terminalId: 't1', status: 'live' });
    expect(controller.store.getState().active).toBe(terminals[0]?.key);
  });

  it('says why an open was refused, and keeps no terminal of it — S-150, S-151, S-152', async () => {
    const { controller, channel } = aController();

    const disabled = controller.open();
    channel.opens[0]?.reject(refusal('TERMINAL_DISABLED'));
    await disabled;
    expect(controller.store.getState().refusal).toEqual({ kind: 'disabled' });
    expect(controller.store.getState().terminals).toEqual([]);

    const stepUp = controller.open();
    channel.opens[1]?.reject(refusal('STEP_UP_REQUIRED', { maxAgeSeconds: 120 }));
    await stepUp;
    expect(controller.store.getState().refusal).toEqual({ kind: 'stepUp', maxAgeSeconds: 120 });

    const limit = controller.open();
    channel.opens[2]?.reject(refusal('TERMINAL_LIMIT_REACHED', { limit: 4 }));
    await limit;
    expect(controller.store.getState().refusal).toEqual({ kind: 'limit', limit: 4 });
  });

  it('marks the terminal off once the server says so, and opens nothing more', async () => {
    const { controller, channel } = aController(() => Promise.resolve(listing([])));
    await controller.load();

    const opening = controller.open();
    channel.opens[0]?.reject(refusal('TERMINAL_DISABLED'));
    await opening;
    await controller.open();

    expect(controller.store.getState().facts?.enabled).toBe(false);
    expect(channel.opens).toHaveLength(1);
  });

  it('reads refusals with missing params by their defaults', () => {
    const facts = { enabled: true, stepUpUntil: null, maxPerUser: 3, maxConcurrent: 9 };

    expect(refusalOf(refusal('STEP_UP_REQUIRED'), null)).toEqual({
      kind: 'stepUp',
      maxAgeSeconds: 300,
    });
    expect(refusalOf(refusal('TERMINAL_LIMIT_REACHED'), facts)).toEqual({
      kind: 'limit',
      limit: 3,
    });
    expect(refusalOf(refusal('TERMINAL_LIMIT_REACHED'), null)).toEqual({ kind: 'limit', limit: 0 });
    expect(refusalOf(refusal('INTERNAL_ERROR'), null)).toMatchObject({ kind: 'failed' });
  });

  it('opens with a profile, and splits beside a terminal into its group — S-137', async () => {
    const { controller, channel } = aController();
    await openOne(controller, channel, 't1', { profile: 'zsh' });
    const first = controller.store.getState().terminals[0]!;
    await openOne(controller, channel, 't2', { beside: first.key });
    await openOne(controller, channel, 't3');

    const [a, b, c] = controller.store.getState().terminals;
    expect(channel.opens[0]?.request).toEqual({ folder: A, cols: 80, rows: 24, profile: 'zsh' });
    expect(channel.opens[1]?.request).not.toHaveProperty('profile');
    expect(b?.group).toBe(a?.group);
    expect(c?.group).not.toBe(a?.group);
    expect(views.made).toHaveLength(3);
  });

  it('asks before closing a terminal with a program running, naming it; an idle one closes — S-139', async () => {
    const { controller, channel } = aController();
    await openOne(controller, channel, 't1');
    await openOne(controller, channel, 't2');
    const [first, second] = controller.store.getState().terminals;
    channel.listener('t1').titleChanged('vim', 'vim');

    controller.close(first!.key);
    expect(controller.store.getState().closeRequest).toEqual({ key: first!.key, process: 'vim' });
    expect(channel.closes).toEqual([]);

    controller.close(first!.key, true);
    expect(channel.closes).toEqual(['t1']);
    expect(controller.store.getState().closeRequest).toBeNull();

    controller.close(second!.key);
    expect(channel.closes).toEqual(['t1', 't2']);
    expect(controller.store.getState()).toMatchObject({ terminals: [], active: null });
    controller.close('nobody');
  });

  it('closes an ended terminal without telling the server', async () => {
    const { controller, channel } = aController();
    await openOne(controller, channel, 't1');
    await openOne(controller, channel, 't2');
    const [first, second] = controller.store.getState().terminals;
    channel.listener('t1').exited({ code: 0, signal: null, reason: 'processExited' });
    controller.activate(first!.key);

    controller.close(first!.key);

    expect(channel.closes).toEqual([]);
    expect(controller.store.getState().active).toBe(second!.key);
  });

  it('brings back a terminal another window took — S-155', async () => {
    const { controller, channel } = aController();
    await openOne(controller, channel, 't1');
    const key = controller.store.getState().terminals[0]!.key;
    channel.listener('t1').detached();

    const back = controller.reattach(key);
    channel.attaches[0]?.reject(refusal('STEP_UP_REQUIRED', { maxAgeSeconds: 60 }));
    await back;
    expect(controller.store.getState().refusal).toEqual({ kind: 'stepUp', maxAgeSeconds: 60 });

    const again = controller.reattach(key);
    channel.attaches[1]?.reject(refusal('TERMINAL_NOT_FOUND'));
    await again;
    expect(controller.store.getState().terminals[0]?.status).toBe('exited');

    const offline = controller.reattach(key);
    channel.attaches[2]?.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't'));
    await offline;
    expect(controller.store.getState().terminals[0]?.error?.code).toBe('NETWORK_UNREACHABLE');
    await controller.reattach('nobody');
  });

  it('renames, gives an icon and a colour — S-138', async () => {
    const { controller, channel } = aController();
    await openOne(controller, channel, 't1');
    const key = controller.store.getState().terminals[0]!.key;

    controller.rename(key, '  build ');
    controller.restyle(key, { icon: 'rocket' });
    controller.restyle(key, { color: 'warning' });
    expect(controller.store.getState().terminals[0]).toMatchObject({
      name: 'build',
      icon: 'rocket',
      color: 'warning',
    });
    controller.rename(key, '   ');
    expect(controller.store.getState().terminals[0]?.name).toBeNull();
    controller.rename(key, null);
    expect(controller.store.getState().terminals[0]?.name).toBeNull();
  });

  it('runs a text in the active terminal, opening one when there is none — S-149', async () => {
    const { controller, channel } = aController();

    const running = controller.runInTerminal('make');
    channel.opens[0]?.resolve({
      terminalId: 't1',
      profile: 'bash',
      shell: '/bin/bash',
      cols: 80,
      rows: 24,
    });
    await running;
    await controller.runInTerminal('ls');

    expect(channel.inputs).toEqual([['t1', 'make\n']]);
    expect(controller.activeRuntime()).toBeDefined();
  });

  it('runs nothing when the open it needed was refused — S-149', async () => {
    const { controller, channel } = aController();

    const running = controller.runInTerminal('make');
    channel.opens[0]?.reject(refusal('STEP_UP_REQUIRED'));
    await running;

    expect(channel.inputs).toEqual([]);
    expect(controller.activeRuntime()).toBeUndefined();
  });

  it('lets go of everything when the folder tab closes, detaching — never closing — its terminals — S-141', async () => {
    const { controller, channel } = aController();
    await openOne(controller, channel, 't1');

    controller.dispose();

    expect(views.last().disposed).toBe(true);
    expect(channel.readyListeners.size).toBe(0);
    expect(channel.closes).toEqual([]);
    expect(channel.detaches).toEqual(['t1']);
  });

  it('detaches nothing that was not live — an open still unanswered has no id yet', () => {
    const { controller, channel } = aController();
    void controller.open();

    controller.dispose();

    expect(channel.detaches).toEqual([]);
  });

  it('attaches what waited once the socket first comes up', async () => {
    const channel = new FakeChannel();
    channel.ready = false;
    const deps = { ...aController(() => Promise.resolve(listing(['t1']))).deps, channel };
    const controller = createTerminalController('/srv/first', deps);

    await controller.load();
    await controller.load();
    expect(controller.store.getState().terminals).toHaveLength(1);
    channel.up();
    await settle();

    expect(channel.attaches.map((each) => each.terminalId)).toEqual(['t1']);
    controller.dispose();
  });

  it('closes the find of a terminal that goes', async () => {
    const { controller, channel } = aController();
    await openOne(controller, channel, 't1');
    const key = controller.store.getState().terminals[0]!.key;
    controller.store.setState({ findOpen: key, findResults: { [key]: { index: 0, count: 1 } } });

    controller.close(key);

    expect(controller.store.getState()).toMatchObject({ findOpen: null, findResults: {} });
  });

  it('opens links in a new tab and paths in the editor of the app', async () => {
    const openFile = vi.spyOn(editor, 'openFile').mockImplementation(() => undefined);
    const open = vi.spyOn(globalThis, 'open').mockImplementation(() => null);
    fakeTerminalApi({ list: () => listed([aListedTerminal('t1', A)]) });

    const controller = terminalController(A);
    await controller.load();
    await settle();
    const view = views.last();
    view.links('src/a.ts:4').forEach((link) => view.events.openLink(link));
    view.events.openLink({ start: 1, end: 2, target: { kind: 'url', url: 'https://x.dev' } });

    expect(openFile).toHaveBeenCalledWith(A, 'src/a.ts', { line: 4 });
    expect(open).toHaveBeenCalledWith('https://x.dev', '_blank', 'noopener,noreferrer');
    vi.restoreAllMocks();
  });
});
