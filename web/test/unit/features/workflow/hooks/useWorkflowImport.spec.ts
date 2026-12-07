import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useWorkflowExport, useWorkflowImport } from '@/features/workflow/hooks/useWorkflowImport';
import { workflowKeys } from '@/features/workflow/lib/workflow-keys';
import type { ImportSource } from '@/features/workflow/services/workflow.service';
import { api } from '@/shared/api/api';
import { aQueryClient } from '../../../../support/workflow-unit';

afterEach(() => {
  vi.restoreAllMocks();
});

const PASTED: ImportSource = { kind: 'text', yaml: 'name: a', fileName: null };

describe('the import — S-191', () => {
  it('previews without saving, and reads nothing again', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ files: [] });
    const { client, wrapper } = aQueryClient();
    client.setQueryData(workflowKeys.list(), { items: [] });
    const { result } = renderHook(() => useWorkflowImport(), { wrapper });

    await act(() => result.current.preview.mutateAsync(PASTED));

    expect(post).toHaveBeenCalledWith('/workflows/import?preview=true', {
      yaml: 'name: a',
      targets: {},
    });
    expect(client.getQueryState(workflowKeys.list())?.isInvalidated).toBe(false);
  });

  it('imports to the targets chosen, then reads the list again', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ imported: [] });
    const { client, wrapper } = aQueryClient();
    client.setQueryData(workflowKeys.list(), { items: [] });
    const { result } = renderHook(() => useWorkflowImport(), { wrapper });

    await act(() => result.current.save.mutateAsync({ source: PASTED, targets: { a: 'new' } }));

    expect(post).toHaveBeenCalledWith('/workflows/import', {
      yaml: 'name: a',
      targets: { a: 'new' },
    });
    expect(client.getQueryState(workflowKeys.list())?.isInvalidated).toBe(true);
  });

  it('keeps the list as it was when the import is refused — S-192', async () => {
    const refusal = new Error('WORKFLOW_IMPORT_INVALID');
    vi.spyOn(api, 'post').mockRejectedValue(refusal);
    const { client, wrapper } = aQueryClient();
    client.setQueryData(workflowKeys.list(), { items: [] });
    const { result } = renderHook(() => useWorkflowImport(), { wrapper });

    await act(async () => {
      await expect(result.current.save.mutateAsync({ source: PASTED, targets: {} })).rejects.toBe(
        refusal,
      );
    });

    expect(client.getQueryState(workflowKeys.list())?.isInvalidated).toBe(false);
  });
});

describe('the export — B-32', () => {
  it('downloads one, many, and writes one into a folder', async () => {
    const blob = new Blob(['name: a']);
    const bytes = vi.spyOn(api, 'bytes').mockResolvedValue({
      status: 200,
      blob,
      header: () => 'attachment; filename="a.yaml"',
    });
    const post = vi.spyOn(api, 'post').mockResolvedValue({ path: 'a.yaml' });
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflowExport(), { wrapper });

    await act(async () => {
      expect(await result.current.one.mutateAsync('w1')).toEqual({ blob, fileName: 'a.yaml' });
      expect(await result.current.many.mutateAsync(['w1', 'w2'])).toBe(blob);
      await result.current.to.mutateAsync({
        id: 'w1',
        workspace: '/srv',
        path: 'a.yaml',
        ifMatch: '"e1"',
      });
    });

    expect(bytes.mock.calls.map(([path]) => path)).toEqual([
      '/workflows/w1/export',
      '/workflows/export',
    ]);
    expect(post).toHaveBeenCalledWith('/workflows/w1/export-to', {
      workspace: '/srv',
      path: 'a.yaml',
      ifMatch: '"e1"',
    });
  });
});
