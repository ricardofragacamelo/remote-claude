import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TFunction } from 'i18next';
import type { LogEntry } from '@remote-claude/contracts';

import { elevatedLevel } from '@/features/diagnostics/lib/level-state';
import { lineActions } from '@/features/diagnostics/lib/log-actions';
import { lineInFocus } from '@/features/diagnostics/lib/log-focus';
import { LOGS_HELP, logsScreenHelp } from '@/features/diagnostics/lib/logs-help';
import { saveFile } from '@/features/diagnostics/lib/save-file';
import { aLevel, anEntry, NOT_OPERATOR, operatorCapabilities } from '../../../../support/logs';

describe('the small parts of the logs screen — plan 18', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('says the backend is raised only to an operator, and only while it is — S-134', () => {
    const raised = aLevel({
      current: 'debug',
      elevatedSince: '2026-11-28T12:00:00Z',
      changedBy: 'u',
    });

    expect(elevatedLevel(undefined)).toBeNull();
    expect(elevatedLevel(NOT_OPERATOR)).toBeNull();
    expect(elevatedLevel(operatorCapabilities())).toBeNull();
    expect(elevatedLevel({ operator: true, operatorsConfigured: true })).toBeNull();
    expect(elevatedLevel(operatorCapabilities({ logLevel: raised }))).toBe(raised);
  });

  it('offers every action of a line, the ones it cannot do disabled — S-77', () => {
    const handlers = {
      copy: vi.fn(),
      filterTrace: vi.fn(),
      filterModule: vi.fn(),
      filterOp: vi.fn(),
      excludeModule: vi.fn(),
      openTrace: vi.fn(),
    };
    const full = lineActions(
      anEntry(1, { traceId: 't1', module: 'session', op: 'db.query' }),
      handlers,
    );

    for (const action of full) action.run();

    expect(full.every((action) => !action.disabled)).toBe(true);
    expect(handlers.copy).toHaveBeenCalledTimes(2);
    expect(handlers.filterTrace).toHaveBeenCalledWith('t1');
    expect(handlers.filterModule).toHaveBeenCalledWith('session');
    expect(handlers.filterOp).toHaveBeenCalledWith('db.query');
    expect(handlers.excludeModule).toHaveBeenCalledWith('session');
    expect(handlers.openTrace).toHaveBeenCalledWith('t1');

    const plain: Record<string, unknown> = { ...anEntry(2) };
    delete plain['module'];
    delete plain['op'];
    const bare = lineActions(plain as unknown as LogEntry, handlers);
    vi.clearAllMocks();
    for (const action of bare) action.run();

    expect(bare.filter((action) => action.disabled).map((action) => action.id)).toEqual([
      'filterTrace',
      'filterModule',
      'filterOp',
      'excludeModule',
      'openTrace',
    ]);
    expect(handlers.filterTrace).not.toHaveBeenCalled();
    expect(handlers.openTrace).not.toHaveBeenCalled();
  });

  it('reads the line the focus is on, and none elsewhere', () => {
    document.body.innerHTML =
      '<ul><li><button data-log-row="4">a</button></li></ul><button id="other">b</button>';

    document.querySelector<HTMLElement>('[data-log-row]')?.focus();
    expect(lineInFocus()).toBe(4);

    document.querySelector<HTMLElement>('#other')?.focus();
    expect(lineInFocus()).toBeNull();
  });

  it('writes every part of its help, with its anchor', () => {
    const t = ((key: string) => key) as unknown as TFunction;
    const parts = logsScreenHelp(t);

    expect(parts.map((part) => part.id)).toEqual(Object.values(LOGS_HELP));
    expect(parts[0]).toEqual({
      id: 'logs-clients',
      heading: 'diagnostics.logsHelp.clientsHeading',
      body: 'diagnostics.logsHelp.clientsBody',
    });
  });

  it('saves a file by a link to it, and lets the address go', () => {
    vi.useFakeTimers();
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    saveFile(new Blob(['x']), 'backend-log.ndjson');

    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a')).toBeNull();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:x');
    vi.useRealTimers();
  });
});
