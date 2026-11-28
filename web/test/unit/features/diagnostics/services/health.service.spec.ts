import { afterEach, describe, expect, it, vi } from 'vitest';

import { runProbe } from '@/engines/claude/diagnostics/services/probe.service';
import { fetchHealth, runHealth } from '@/features/diagnostics/services/health.service';
import { api } from '@/shared/api/api';
import { aReport, anItem } from '../../../../support/health';

describe('the routes of the health — plan 18, B-28', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads the report, and refuses one that is not the contract’s shape', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValueOnce(aReport([anItem('gateway')]));

    await expect(fetchHealth()).resolves.toMatchObject({ status: 'ok' });
    expect(get).toHaveBeenCalledWith('/diagnostics/health');

    get.mockResolvedValueOnce({ status: 'ok' });
    await expect(fetchHealth()).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
  });

  it('runs every check, or only the ones named', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(aReport([]));

    await runHealth();
    await runHealth(['disk']);

    expect(post.mock.calls).toEqual([
      ['/diagnostics/health/run', {}],
      ['/diagnostics/health/run', { checks: ['disk'] }],
    ]);
  });

  it('runs the probe of the extension, and refuses an answer of another shape', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValueOnce({
      result: 'ok',
      model: null,
      latencyMs: 1,
      costUsd: null,
      reason: null,
      at: '2026-11-28T12:00:00Z',
    });

    await expect(runProbe()).resolves.toMatchObject({ result: 'ok' });
    expect(post).toHaveBeenCalledWith('/engines/claude/diagnostics/probe', {});

    post.mockResolvedValueOnce({ result: 'ok' });
    await expect(runProbe()).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
  });
});
