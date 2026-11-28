import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useDiagnosticReport } from '@/features/diagnostics/hooks/useDiagnosticReport';
import { useHealth } from '@/features/diagnostics/hooks/useHealth';
import * as logs from '@/features/diagnostics/services/logs.service';
import * as service from '@/features/diagnostics/services/health.service';
import { aReport, anItem } from '../../../../support/health';
import { aFailure, operatorCapabilities } from '../../../../support/logs';
import { providers } from '../../../../support/render';

describe('the hooks of the health — plan 18, B-29, B-30', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the answer of one check as the report when none had come yet', async () => {
    vi.spyOn(service, 'fetchHealth').mockReturnValue(new Promise(() => undefined));
    vi.spyOn(service, 'runHealth').mockResolvedValue(aReport([anItem('disk')]));
    const { result } = renderHook(() => useHealth(), { wrapper: providers() });

    act(() => {
      result.current.checkOne('disk');
    });

    await waitFor(() => {
      expect(result.current.report?.items.map((item) => item.id)).toEqual(['disk']);
    });
    expect(result.current.running).toBeNull();
  });

  it('does nothing with no report to describe', () => {
    const page = vi.spyOn(logs, 'fetchLogPage');
    const { result } = renderHook(
      () =>
        useDiagnosticReport({
          report: undefined,
          capabilities: operatorCapabilities(),
          backendVersion: null,
          webVersion: '1',
        }),
      { wrapper: providers() },
    );

    act(() => {
      result.current.copy();
    });

    expect(page).not.toHaveBeenCalled();
    expect(result.current.copyState).toBe('idle');
  });

  it('says why the report could not be built when the log did not answer', async () => {
    vi.spyOn(logs, 'fetchLogPage').mockRejectedValue(
      aFailure('SERVICE_UNAVAILABLE', 'common.error.unavailable'),
    );
    const { result } = renderHook(
      () =>
        useDiagnosticReport({
          report: aReport([anItem('gateway')]),
          capabilities: operatorCapabilities(),
          backendVersion: '1',
          webVersion: '1',
        }),
      { wrapper: providers() },
    );

    act(() => {
      result.current.download();
    });

    await waitFor(() => {
      expect(result.current.error?.code).toBe('SERVICE_UNAVAILABLE');
    });
    expect(result.current.busy).toBe(false);
  });
});
