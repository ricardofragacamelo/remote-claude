import { afterEach, describe, expect, it, vi } from 'vitest';

import { dispositionName } from '@/shared/lib/download';
import {
  changeLogLevel,
  exportLogs,
  fetchLogCapabilities,
  fetchLogFacets,
  fetchLogLevel,
  fetchLogPage,
  fetchLogTrace,
  revertLogLevel,
} from '@/features/diagnostics/services/logs.service';
import { api } from '@/shared/api/api';
import { aLevel, aPage, anEntry, operatorCapabilities, someFacets } from '../../../../support/logs';

describe('the routes of the logs — plan 18, B-16', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks the capabilities, and refuses an answer of the wrong shape', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValueOnce(operatorCapabilities());

    await expect(fetchLogCapabilities()).resolves.toMatchObject({ operator: true });
    expect(get).toHaveBeenCalledWith('/diagnostics/capabilities');

    get.mockResolvedValueOnce({ nope: true });
    await expect(fetchLogCapabilities()).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      traceId: 'diagnostics-capabilities-shape',
    });
  });

  it('asks a page with the filter, the cursor and the limit', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(aPage([anEntry(1)]));

    await fetchLogPage({ level: 'warn' }, { before: 'e7.4' });
    await fetchLogPage({});

    expect(get).toHaveBeenNthCalledWith(1, '/diagnostics/logs?level=warn&before=e7.4&limit=500');
    expect(get).toHaveBeenNthCalledWith(2, '/diagnostics/logs?limit=500');
  });

  it('asks the facets and a trace, its id escaped', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValueOnce(someFacets())
      .mockResolvedValueOnce({ traceId: 'a/b', entries: [], pairs: [] });

    await fetchLogFacets({ q: 'x' });
    await fetchLogTrace('a/b');

    expect(get).toHaveBeenNthCalledWith(1, '/diagnostics/logs/facets?q=x');
    expect(get).toHaveBeenNthCalledWith(2, '/diagnostics/logs/traces/a%2Fb');
  });

  it('reads, changes and puts back the backend’s level', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(aLevel());
    const put = vi.spyOn(api, 'put').mockResolvedValue(aLevel({ current: 'debug' }));
    const del = vi.spyOn(api, 'delete').mockResolvedValue(aLevel());

    await expect(fetchLogLevel()).resolves.toMatchObject({ current: 'info' });
    await expect(changeLogLevel('debug')).resolves.toMatchObject({ current: 'debug' });
    await expect(revertLogLevel()).resolves.toMatchObject({ current: 'info' });
    expect(put).toHaveBeenCalledWith('/diagnostics/log-level', { level: 'debug' });
    expect(del).toHaveBeenCalledWith('/diagnostics/log-level');
  });

  it('exports with the name the backend gave the file — S-79', async () => {
    const blob = new Blob(['{}\n']);
    const bytes = vi.spyOn(api, 'bytes').mockResolvedValueOnce({
      status: 200,
      blob,
      header: () =>
        'attachment; filename="backend-log-a-b.ndjson"; filename*=UTF-8\'\'backend-log-a-b.ndjson',
    });

    await expect(exportLogs({ level: 'warn' })).resolves.toEqual({
      blob,
      name: 'backend-log-a-b.ndjson',
    });
    expect(bytes).toHaveBeenCalledWith('/diagnostics/logs/export?level=warn');

    bytes.mockResolvedValueOnce({ status: 200, blob, header: () => null });
    await expect(exportLogs({})).resolves.toMatchObject({ name: 'backend-log.ndjson' });
  });

  it('reads the name of a disposition, the encoded one first', () => {
    expect(dispositionName("attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.ndjson")).toBe(
      'résumé.ndjson',
    );
    expect(
      dispositionName('attachment; filename="plain.ndjson"; filename*=UTF-8\'\'%E0%A4%A'),
    ).toBe('plain.ndjson');
    expect(dispositionName('attachment')).toBeNull();
    expect(dispositionName(null)).toBeNull();
  });
});
