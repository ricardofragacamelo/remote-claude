import { describe, expect, it } from 'vitest';

import { AppError } from '@/shared/api/errors';
import { capped, emptyView, entriesOf, logViewReducer } from '@/features/diagnostics/lib/log-view';
import type { LogView, LogViewAction } from '@/features/diagnostics/lib/log-view';
import { aPage, anEntry } from '../../../../support/logs';

const AT = '2026-11-28T12:00:00.000Z';

function run(actions: readonly LogViewAction[], cap?: number, start = emptyView('v1')): LogView {
  return actions.reduce((view, action) => logViewReducer(view, action, cap), start);
}

function cursors(view: LogView): string[] {
  return view.rows.map((row) => row.key);
}

describe('the view of the backend’s log — plan 18, B-16, B-19', () => {
  it('starts loading, and shows the first page with its cursors', () => {
    const view = run([
      {
        type: 'page',
        key: 'v1',
        page: aPage([anEntry(1), anEntry(2)], { prevCursor: 'e7.1', nextCursor: null }),
      },
    ]);

    expect(emptyView('v1').status).toBe('loading');
    expect(view).toMatchObject({ status: 'ready', prevCursor: 'e7.1', lastCursor: 'e7.2' });
    expect(cursors(view)).toEqual(['e7.1', 'e7.2']);
    expect(entriesOf(view.rows).map((entry) => entry.msg)).toEqual(['line 1', 'line 2']);
  });

  it('says the buffer is off when the page says so', () => {
    const view = run([{ type: 'page', key: 'v1', page: aPage([], { disabled: true }) }]);

    expect(view.disabled).toBe(true);
  });

  it('drops an answer for a view that is no longer on screen — never mixes two filters, S-62', () => {
    const view = run([
      { type: 'load', key: 'v2' },
      { type: 'page', key: 'v1', page: aPage([anEntry(1)]) },
      {
        type: 'appended',
        key: 'v1',
        batch: { entries: [anEntry(9)], lastCursor: 'e7.9', gap: 0 },
        at: AT,
      },
      { type: 'page', key: 'v2', page: aPage([anEntry(5)]) },
    ]);

    expect(view.key).toBe('v2');
    expect(cursors(view)).toEqual(['e7.5']);
  });

  it('keeps a failure with its error', () => {
    const error = new AppError('FORBIDDEN', 'diagnostics.error.operatorRequired', 't');
    const view = run([{ type: 'failed', key: 'v1', error }]);

    expect(view).toMatchObject({ status: 'failed', error });
  });

  it('puts older lines before and newer ones after, each once', () => {
    const view = run([
      { type: 'page', key: 'v1', page: aPage([anEntry(3), anEntry(4)], { prevCursor: 'e7.3' }) },
      {
        type: 'older',
        key: 'v1',
        page: aPage([anEntry(1), anEntry(2), anEntry(3)], { prevCursor: null }),
      },
      {
        type: 'newer',
        key: 'v1',
        page: aPage([anEntry(4), anEntry(5)], { nextCursor: 'e7.5', lastCursor: 'e7.8' }),
      },
    ]);

    expect(cursors(view)).toEqual(['e7.1', 'e7.2', 'e7.3', 'e7.4', 'e7.5']);
    expect(view).toMatchObject({ prevCursor: null, nextCursor: 'e7.5', lastCursor: 'e7.8' });
  });

  it('appends what the follow brings, and a line that arrives twice is drawn once — S-71', () => {
    const batch = { entries: [anEntry(3), anEntry(4)], lastCursor: 'e7.4', gap: 0 };
    const view = run([
      { type: 'page', key: 'v1', page: aPage([anEntry(1), anEntry(2)]) },
      { type: 'appended', key: 'v1', batch, at: AT },
      { type: 'appended', key: 'v1', batch, at: AT },
      {
        type: 'appended',
        key: 'v1',
        batch: { ...batch, entries: [anEntry(4), anEntry(5)], lastCursor: 'e7.5' },
        at: AT,
      },
    ]);

    expect(cursors(view)).toEqual(['e7.1', 'e7.2', 'e7.3', 'e7.4', 'e7.5']);
    expect(view.received).toBe(3);
    expect(view.lastCursor).toBe('e7.5');
  });

  it('draws a divider for a gap and for each reset, with when and how many — S-69', () => {
    const view = run([
      { type: 'page', key: 'v1', page: aPage([anEntry(1)]) },
      {
        type: 'appended',
        key: 'v1',
        batch: { entries: [anEntry(9)], lastCursor: 'e7.9', gap: 7 },
        at: AT,
      },
      { type: 'reset', key: 'v1', reason: 'restarted', at: AT },
      { type: 'reset', key: 'v1', reason: 'disabled', at: AT },
    ]);

    expect(view.rows.map((row) => row.kind)).toEqual(['entry', 'gap', 'entry', 'reset', 'reset']);
    expect(entriesOf(view.rows).map((entry) => entry.cursor)).toEqual(['e7.1', 'e7.9']);
    expect(view.rows[1]).toMatchObject({ kind: 'gap', count: 7, at: AT });
    expect(view.rows[3]).toMatchObject({ kind: 'reset', reason: 'restarted' });
    expect(new Set(cursors(view)).size).toBe(5);
  });

  it('keeps at most its ceiling: the oldest leave, counted, and "older" starts again from the first kept — S-68', () => {
    const view = run(
      [
        { type: 'page', key: 'v1', page: aPage([anEntry(1), anEntry(2)], { prevCursor: null }) },
        {
          type: 'appended',
          key: 'v1',
          batch: { entries: [anEntry(3)], lastCursor: 'e7.3', gap: 1 },
          at: AT,
        },
        {
          type: 'appended',
          key: 'v1',
          batch: { entries: [anEntry(4), anEntry(5)], lastCursor: 'e7.5', gap: 0 },
          at: AT,
        },
      ],
      3,
    );

    expect(cursors(view)).toEqual(['e7.3', 'e7.4', 'e7.5']);
    expect(view.trimmed).toBe(2);
    expect(view.prevCursor).toBe('e7.3');
    expect(view.seen.has('e7.1')).toBe(false);
  });

  it('keeps its cursor when only dividers are left after trimming', () => {
    const start: LogView = {
      ...emptyView('v1'),
      prevCursor: 'e7.0',
      rows: [
        { kind: 'gap', key: 'd1', count: 1, at: AT },
        { kind: 'gap', key: 'd2', count: 1, at: AT },
      ],
    };

    expect(capped(start, 1)).toMatchObject({ prevCursor: 'e7.0', trimmed: 0 });
    expect(capped(start, 5)).toBe(start);
  });
});
