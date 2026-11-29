import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  exportUsage,
  fetchUsageBreakdown,
  fetchUsageDetail,
  fetchUsageFacets,
  fetchUsageSeries,
  fetchUsageSettings,
  fetchUsageSummary,
  saveUsageSettings,
} from '@/features/usage/services/usage.service';
import { api } from '@/shared/api/api';
import { aDetail, aPage, aSeries, aSummary } from '../../../../support/usage';

const query = {
  from: '2026-09-01',
  to: '2026-09-30',
  timeZone: 'UTC',
  models: ['a', 'b'],
  folder: '/srv/x y',
};

/** The path asked, split into its route and its parameters. */
function asked(get: ReturnType<typeof vi.spyOn>): [string, URLSearchParams] {
  const path = String(get.mock.calls.at(-1)?.[0]);
  const [route = '', search = ''] = path.split('?');
  return [route, new URLSearchParams(search)];
}

describe('the usage service — plan 16, B-14', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks the summary with every filter, the models repeated', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(aSummary());

    await expect(fetchUsageSummary(query)).resolves.toMatchObject({
      timeZone: 'America/Sao_Paulo',
    });
    const [route, params] = asked(get);
    expect(route).toBe('/usage/summary');
    expect(Object.fromEntries(params)).toMatchObject({
      from: '2026-09-01',
      to: '2026-09-30',
      tz: 'UTC',
      folder: '/srv/x y',
    });
    expect(params.getAll('model')).toEqual(['a', 'b']);
  });

  it('asks the series with its granularity, or leaves it to the backend', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(aSeries());

    await fetchUsageSeries({ ...query, models: [], folder: undefined }, 'week');
    expect(asked(get)[1].get('granularity')).toBe('week');
    expect(asked(get)[1].has('folder')).toBe(false);
    await fetchUsageSeries(query, undefined);
    expect(asked(get)[1].has('granularity')).toBe(false);
  });

  it('asks a page of a breakdown by its order, its search and its cursor', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(aPage());

    await fetchUsageBreakdown(
      query,
      { dimension: 'model', q: 'op', sort: 'turns', order: 'asc' },
      'c2',
    );
    expect(Object.fromEntries(asked(get)[1])).toMatchObject({
      dimension: 'model',
      q: 'op',
      sort: 'turns',
      order: 'asc',
      cursor: 'c2',
      limit: '50',
    });
    await fetchUsageBreakdown(
      query,
      { dimension: 'folder', q: undefined, sort: 'cost', order: 'desc' },
      null,
    );
    expect(asked(get)[1].has('q')).toBe(false);
    expect(asked(get)[1].has('cursor')).toBe(false);
  });

  it('asks the facets of the period only', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ models: [], folders: [] });

    await fetchUsageFacets(query);
    expect(asked(get)[0]).toBe('/usage/facets');
    expect([...asked(get)[1].keys()]).toEqual(['from', 'to', 'tz']);
  });

  it('asks the detail of a session or a conversation, each id escaped', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(aDetail());

    await fetchUsageDetail({ kind: 'session', sessionId: 'a/b' }, null);
    expect(get).toHaveBeenLastCalledWith('/usage/sessions/a%2Fb');
    await fetchUsageDetail({ kind: 'conversation', engine: 'e', conversationId: 'c 1' }, 'next');
    expect(get).toHaveBeenLastCalledWith('/usage/conversations/e/c%201?cursor=next');
  });

  it('refuses an answer that is not the contract’s shape, as the unexpected error', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ nope: true });

    await expect(fetchUsageSummary(query)).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    await expect(fetchUsageSeries(query, undefined)).rejects.toMatchObject({
      traceId: 'usage-series-shape',
    });
    await expect(
      fetchUsageBreakdown(
        query,
        { dimension: 'folder', q: undefined, sort: 'cost', order: 'desc' },
        null,
      ),
    ).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    await expect(fetchUsageFacets(query)).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    await expect(fetchUsageDetail({ kind: 'session', sessionId: 's' }, null)).rejects.toMatchObject(
      { code: 'INTERNAL_ERROR' },
    );
    await expect(fetchUsageSettings()).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
  });

  it('exports the filters by its level, named by the backend — or by the level', async () => {
    const blob = new Blob(['x']);
    const bytes = vi
      .spyOn(api, 'bytes')
      .mockResolvedValueOnce({
        status: 200,
        blob,
        header: () => "attachment; filename*=UTF-8''uso-%C3%A9.csv",
      })
      .mockResolvedValueOnce({ status: 200, blob, header: () => null });

    await expect(exportUsage(query, 'day')).resolves.toEqual({ blob, name: 'uso-é.csv' });
    expect(String(bytes.mock.calls[0]?.[0])).toContain('level=day');
    await expect(exportUsage(query, 'turn')).resolves.toMatchObject({ name: 'usage-turn.csv' });
  });

  it('reads and writes the settings', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ timeZone: null, rate: null });
    const put = vi.spyOn(api, 'put').mockResolvedValue({ timeZone: 'UTC', rate: null });

    await expect(fetchUsageSettings()).resolves.toEqual({ timeZone: null, rate: null });
    await expect(saveUsageSettings({ timeZone: 'UTC', rate: null })).resolves.toEqual({
      timeZone: 'UTC',
      rate: null,
    });
    expect(put).toHaveBeenCalledWith('/usage/settings', { timeZone: 'UTC', rate: null });
    put.mockResolvedValueOnce({});
    await expect(saveUsageSettings({ timeZone: 'UTC', rate: null })).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
    });
  });
});
