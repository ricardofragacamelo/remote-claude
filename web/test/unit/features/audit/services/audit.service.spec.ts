import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  deleteView,
  fetchEvent,
  fetchFacets,
  fetchInvocation,
  fetchInvocationByToolUse,
  fetchInvocationDiff,
  fetchSummary,
  fetchTimeline,
  fetchViews,
  renameView,
  saveView,
} from '@/features/audit/services/audit.service';
import { api } from '@/shared/api/api';

afterEach(() => {
  vi.restoreAllMocks();
});

const SUMMARY = {
  total: 0,
  byDecision: { notAsked: 0, allowed: 0, denied: 0 },
  byOutcome: { succeeded: 0, failed: 0, interrupted: 0, refused: 0, none: 0 },
  running: 0,
  byKind: [],
  byFolder: [],
  oldestAvailable: null,
  lastPurgeAt: null,
};

const VIEW = {
  id: '01JF0000000000000000000V01',
  name: 'denied today',
  filters: {},
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z',
};

/** The routes of the trail, as the screen asks them — plan 14, B-17. */
describe('the audit service', () => {
  it('asks a page of the timeline with the query and the cursor, escaped', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ items: [], nextCursor: null, head: 'a.0.0' });

    await fetchTimeline(new URLSearchParams(), null);
    await fetchTimeline(new URLSearchParams({ q: 'rm&cursor=1' }), 'c1');

    expect(get).toHaveBeenNthCalledWith(1, '/audit/timeline');
    expect(get).toHaveBeenNthCalledWith(2, '/audit/timeline?q=rm%26cursor%3D1&cursor=c1');
  });

  it('refuses a page that is not one — the contract, checked', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ entries: [] });

    await expect(fetchTimeline(new URLSearchParams(), null)).rejects.toThrow();
  });

  it('asks the summary with the whole query, and the facets with the period only', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockImplementation((path: string) =>
        Promise.resolve(
          path.startsWith('/audit/summary') ? SUMMARY : { sessions: [], kinds: [], folders: [] },
        ),
      );
    const query = new URLSearchParams({ kind: 'shell', from: '2026-12-01T00:00:00.000Z' });

    await fetchSummary(query);
    await fetchFacets(query);
    await fetchFacets(new URLSearchParams());

    expect(get).toHaveBeenNthCalledWith(
      1,
      '/audit/summary?kind=shell&from=2026-12-01T00%3A00%3A00.000Z',
    );
    expect(get).toHaveBeenNthCalledWith(2, '/audit/facets?from=2026-12-01T00%3A00%3A00.000Z');
    expect(get).toHaveBeenNthCalledWith(3, '/audit/facets');
  });

  it('reads an invocation by its address, or by the pair a tool card knows, and a fact', async () => {
    const detail = { invocation: {}, steps: [] };
    const get = vi.spyOn(api, 'get').mockResolvedValue(detail);

    await fetchInvocation('a/b').catch(() => undefined);
    await fetchInvocationByToolUse('S1', 'tu 1').catch(() => undefined);
    await fetchEvent('e/1').catch(() => undefined);
    await fetchInvocationDiff('a/b').catch(() => undefined);

    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/audit/invocations/a%2Fb',
      '/audit/invocations?sessionId=S1&toolUseId=tu+1',
      '/audit/events/e%2F1',
      '/audit/invocations/a%2Fb/diff',
    ]);
  });

  it('lists, saves, renames and deletes the saved views', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ views: [VIEW], limit: 50 });
    const post = vi.spyOn(api, 'post').mockResolvedValue(VIEW);
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(VIEW);
    const remove = vi.spyOn(api, 'delete').mockResolvedValue(undefined);

    expect((await fetchViews()).views).toHaveLength(1);
    await saveView({ name: 'denied today', filters: {}, requestKey: 'k1' });
    await renameView('v/1', 'other');
    await deleteView('v/1');

    expect(post).toHaveBeenCalledWith('/audit/views', {
      name: 'denied today',
      filters: {},
      requestKey: 'k1',
    });
    expect(patch).toHaveBeenCalledWith('/audit/views/v%2F1', { name: 'other' });
    expect(remove).toHaveBeenCalledWith('/audit/views/v%2F1');
  });
});
