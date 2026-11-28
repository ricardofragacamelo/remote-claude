import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_TIMELINE_LAYOUT,
  forgetTimeline,
  timelineStore,
} from '@/features/file-history/store/timeline.store';
import type { HistoryEntry } from '@/features/file-history/types/history';

const APP = '/srv/app';

afterEach(() => {
  forgetTimeline(null);
});

const entry: HistoryEntry = {
  id: 'h-1',
  path: 'a.ts',
  entryKind: 'file',
  reason: 'save',
  kept: 'yes',
  sizeBytes: 1,
  hash: null,
  author: { self: true, id: 'me' },
  at: '2026-10-01T10:00:00.000Z',
  batchId: null,
};

describe('the Timeline of a folder tab — plan 07, B-59', () => {
  it('follows the active file, never back to nothing, and lets a picked version go', () => {
    const store = timelineStore(APP);
    store.getState().follow('a.ts');
    store.getState().select(entry);

    store.getState().follow(null);
    expect(store.getState().subject).toEqual({ path: 'a.ts', gone: false });
    expect(store.getState().selected).toBe(entry);

    store.getState().follow('a.ts');
    expect(store.getState().selected).toBe(entry);

    store.getState().follow('b.ts');
    expect(store.getState()).toMatchObject({
      subject: { path: 'b.ts', gone: false },
      selected: null,
    });
  });

  it('reaches the versions of a file that no longer exists, and follows the file again', () => {
    const store = timelineStore(APP);
    store.getState().setMode('deleted');
    store.getState().setReason('save');

    store.getState().showGone('old.ts');
    expect(store.getState()).toMatchObject({
      subject: { path: 'old.ts', gone: true },
      mode: 'file',
      reason: null,
    });

    store.getState().follow('old.ts');
    expect(store.getState().subject).toEqual({ path: 'old.ts', gone: false });
  });

  it('opens and closes from its toggle, asking each time that the toggle keep the focus', () => {
    const store = timelineStore(APP);

    store.getState().toggle();
    expect(store.getState()).toMatchObject({ open: true, focusPending: true });

    store.getState().focusTaken();
    store.getState().toggle();
    expect(store.getState()).toMatchObject({ open: false, focusPending: true });
  });

  it('asks for the focus once — a toggle that took it is not focused again by the next mount', () => {
    const store = timelineStore(APP);
    expect(store.getState().focusPending).toBe(false);

    store.getState().toggle();
    store.getState().focusTaken();
    store.getState().focusTaken();

    expect(store.getState().focusPending).toBe(false);
  });

  it('opens in a mode and asks for the focus each time it is revealed', () => {
    const store = timelineStore(APP);

    store.getState().reveal('deleted');
    store.getState().reveal('file');

    expect(store.getState()).toMatchObject({ open: true, mode: 'file', focusPending: true });

    store.getState().focusTaken();
    expect(store.getState().focusPending).toBe(false);
  });

  it('splits the side bar with the tree keeping the larger part, and keeps a split once set', () => {
    const store = timelineStore(APP);
    expect(store.getState().layout).toEqual(DEFAULT_TIMELINE_LAYOUT);
    expect(DEFAULT_TIMELINE_LAYOUT['above']).toBeGreaterThan(
      Number(DEFAULT_TIMELINE_LAYOUT['timeline']),
    );

    store.getState().setLayout({ above: 30, timeline: 70 });
    store.getState().setOpen(false);
    store.getState().setOpen(true);

    expect(store.getState().layout).toEqual({ above: 30, timeline: 70 });
    expect(timelineStore('/srv/other').getState().layout).toEqual(DEFAULT_TIMELINE_LAYOUT);
  });

  it('is one per folder, and forgets one folder or every one', () => {
    const first = timelineStore(APP);
    expect(timelineStore(APP)).toBe(first);
    expect(timelineStore('/srv/other')).not.toBe(first);

    forgetTimeline(APP);
    expect(timelineStore(APP)).not.toBe(first);

    const other = timelineStore('/srv/other');
    forgetTimeline(null);
    expect(timelineStore('/srv/other')).not.toBe(other);
  });
});
