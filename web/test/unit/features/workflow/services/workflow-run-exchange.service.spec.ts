import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  confirmRunImport,
  exportRun,
  exportRuns,
  previewRunImport,
} from '@/features/workflow/services/workflow-run-exchange.service';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';

afterEach(() => {
  vi.restoreAllMocks();
});

/** A file answer with [disposition]. */
function file(disposition: string | null) {
  return { status: 200, blob: new Blob(['x']), header: () => disposition };
}

describe('the exchange of runs, as the web asks it — plan 33, B-19', () => {
  it('names a file as the server named it, and falls back when it did not — S-110', async () => {
    const bytes = vi
      .spyOn(api, 'bytes')
      .mockResolvedValueOnce(
        file('attachment; filename="R.md"; filename*=UTF-8\'\'Revis%C3%A3o.md'),
      )
      .mockResolvedValueOnce(file(null))
      .mockResolvedValueOnce(file(null));

    expect((await exportRun('run 1', 'md')).name).toBe('Revisão.md');
    expect((await exportRun('run-1', 'bundle')).name).toBe('run.zip');
    expect((await exportRuns(['a', 'b'])).name).toBe('workflow-runs.zip');
    expect(bytes).toHaveBeenNthCalledWith(1, '/workflow-runs/run%201/export?format=md');
    expect(bytes).toHaveBeenNthCalledWith(3, '/workflow-runs/export', {
      method: 'POST',
      body: { ids: ['a', 'b'] },
    });
  });

  it('hands a refusal over by its code — S-110', async () => {
    vi.spyOn(api, 'bytes').mockRejectedValue(
      new AppError('WORKFLOW_RUN_EXPORT_TOO_LARGE', 'workflow.error.runExportTooLarge', 't'),
    );

    await expect(exportRuns(['a'])).rejects.toMatchObject({
      code: 'WORKFLOW_RUN_EXPORT_TOO_LARGE',
    });
  });

  it('sends the same file to the preview and to the confirmation, telling the progress — S-111', async () => {
    const upload = vi
      .spyOn(api, 'upload')
      .mockResolvedValue({ status: 200, body: { packages: [] } });
    const sent = new File(['PK'], 'run.zip');
    const progress = vi.fn();

    await previewRunImport(sent, progress);
    await confirmRunImport(sent);

    expect(upload.mock.calls[0]?.[0]).toBe('/workflow-runs/import?preview=true');
    expect(upload.mock.calls[1]?.[0]).toBe('/workflow-runs/import');
    expect((upload.mock.calls[0]?.[1] as FormData).get('file')).toEqual(
      (upload.mock.calls[1]?.[1] as FormData).get('file'),
    );
    expect(upload.mock.calls[0]?.[2]).toEqual({ onProgress: progress });
    expect(upload.mock.calls[1]?.[2]).toEqual({});
  });
});
