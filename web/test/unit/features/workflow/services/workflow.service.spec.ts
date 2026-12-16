import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  activateWorkflow,
  createWorkflow,
  controlRun,
  deactivateWorkflow,
  deleteWorkflow,
  exportWorkflow,
  exportWorkflows,
  exportWorkflowTo,
  controlItem,
  fetchRun,
  fetchRunDiff,
  fetchRunLog,
  fetchRunText,
  fetchRuns,
  fetchVersion,
  fetchWorkflow,
  fetchWorkflows,
  fileNameOf,
  guideRun,
  importWorkflows,
  previewImport,
  remedyRun,
  setWorkflowsPaused,
  startWorkflowRun,
} from '@/features/workflow/services/workflow.service';
import { api } from '@/shared/api/api';

afterEach(() => {
  vi.restoreAllMocks();
});

/** The bytes `api.bytes` answers, with the one header the test names. */
function bytesReply(text: string, disposition: string | null = null) {
  const blob = new Blob([text]);
  return {
    status: 200,
    blob,
    header: (name: string) => (name === 'content-disposition' ? disposition : null),
  };
}

describe('what the chained work asks over REST — plan 34, B-30…B-32', () => {
  it('controls a batch, guides the next one, and reads a log and a diff', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({});
    const get = vi.spyOn(api, 'get').mockResolvedValue({});

    await controlItem('r 1', 2, 'retry', true);
    await controlItem('r 1', 2, 'skip');
    await guideRun('r1', 'next', 'nextItem');
    await remedyRun('r1', { error: 3, action: 'resumeFrom', step: 'fix', item: 1 });
    await fetchRunLog('r1', 'check-1-2');
    await fetchRunDiff('r1', 4);
    await fetchRunDiff('r1', null);

    expect(post.mock.calls).toEqual([
      ['/workflow-runs/r%201/items/2/retry', { revertCommit: true }],
      ['/workflow-runs/r%201/items/2/skip', {}],
      ['/workflow-runs/r1/guidance', { text: 'next', target: 'nextItem' }],
      ['/workflow-runs/r1/remediations', { error: 3, action: 'resumeFrom', step: 'fix', item: 1 }],
    ]);
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/workflow-runs/r1/logs/check-1-2',
      '/workflow-runs/r1/diff?item=4',
      '/workflow-runs/r1/diff',
    ]);
  });
});

describe('the workflows over REST — B-35', () => {
  it('creates a workflow from its text — plan 36, D-50', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ id: 'w-1' });

    await expect(createWorkflow('name: x')).resolves.toEqual({ id: 'w-1' });

    expect(post).toHaveBeenCalledWith('/workflows', { yaml: 'name: x' });
  });

  it('lists, reads one and reads a version, the id encoded in the path', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({});

    await fetchWorkflows();
    await fetchWorkflow('a/b');
    await fetchVersion('w 1', 3);

    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/workflows',
      '/workflows/a%2Fb',
      '/workflows/w%201/versions/3',
    ]);
  });

  it('activates with the version and its hash, deactivates, and flips the global switch', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({});
    const remove = vi.spyOn(api, 'delete').mockResolvedValue(undefined);
    const put = vi.spyOn(api, 'put').mockResolvedValue({ paused: true });

    await activateWorkflow('w1', 2, 'sha256:x');
    await deactivateWorkflow('w1');
    expect(await setWorkflowsPaused(true)).toEqual({ paused: true });

    expect(post).toHaveBeenCalledWith('/workflows/w1/activation', {
      version: 2,
      contentHash: 'sha256:x',
    });
    expect(remove).toHaveBeenCalledWith('/workflows/w1/activation');
    await deleteWorkflow('w/1');
    expect(remove).toHaveBeenLastCalledWith('/workflows/w%2F1');
    expect(put).toHaveBeenCalledWith('/workflows/pause', { paused: true });
  });

  it('starts a run with its inputs', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ runId: 'r1', held: false });

    expect(await startWorkflowRun('w1', { topic: 'x' })).toEqual({ runId: 'r1', held: false });
    expect(post).toHaveBeenCalledWith('/workflows/w1/runs', { inputs: { topic: 'x' } });
  });
});

describe('the import — S-191', () => {
  it('previews a pasted text with and without its file name, saving nothing', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ files: [] });

    await previewImport({ kind: 'text', yaml: 'name: a', fileName: 'a.yaml' });
    await previewImport({ kind: 'text', yaml: 'name: b', fileName: null });

    expect(post.mock.calls).toEqual([
      ['/workflows/import?preview=true', { yaml: 'name: a', fileName: 'a.yaml', targets: {} }],
      ['/workflows/import?preview=true', { yaml: 'name: b', targets: {} }],
    ]);
  });

  it('imports a file of a folder to its targets', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ imported: [] });

    await importWorkflows(
      { kind: 'folder', workspace: '/srv', path: 'flows/a.yaml' },
      { a: 'new' },
    );

    expect(post).toHaveBeenCalledWith('/workflows/import', {
      workspace: '/srv',
      path: 'flows/a.yaml',
      targets: { a: 'new' },
    });
  });

  it('uploads a file as a form, previewed or imported, and hands back its body', async () => {
    const upload = vi
      .spyOn(api, 'upload')
      .mockResolvedValue({ status: 200, body: { files: ['a'] } } as never);
    const file = new File(['name: a'], 'a.yaml');

    expect(await previewImport({ kind: 'upload', file })).toEqual({ files: ['a'] });
    expect(await importWorkflows({ kind: 'upload', file }, { 'a.yaml': 'w1' })).toEqual({
      files: ['a'],
    });

    const [path, form] = upload.mock.calls[0] as unknown as [string, FormData];
    expect(path).toBe('/workflows/import?preview=true');
    expect(form.get('targets')).toBe('{}');
    expect((form.get('file') as File).name).toBe('a.yaml');
    const [savePath, saveForm] = upload.mock.calls[1] as unknown as [string, FormData];
    expect(savePath).toBe('/workflows/import');
    expect(saveForm.get('targets')).toBe('{"a.yaml":"w1"}');
  });
});

describe('the export — B-32', () => {
  it('downloads one with the name the server gave it, or the default name', async () => {
    const bytes = vi
      .spyOn(api, 'bytes')
      .mockResolvedValueOnce(bytesReply('a', 'attachment; filename="review.yaml"'))
      .mockResolvedValueOnce(bytesReply('b'));

    expect((await exportWorkflow('w1')).fileName).toBe('review.yaml');
    expect((await exportWorkflow('w2')).fileName).toBe('workflow.yaml');
    expect(bytes).toHaveBeenCalledWith('/workflows/w1/export');
  });

  it('downloads many as one archive', async () => {
    const reply = bytesReply('zip');
    const bytes = vi.spyOn(api, 'bytes').mockResolvedValue(reply);

    expect(await exportWorkflows(['w1', 'w2'])).toBe(reply.blob);
    expect(bytes).toHaveBeenCalledWith('/workflows/export', {
      method: 'POST',
      body: { ids: ['w1', 'w2'] },
    });
  });

  it('writes one into a folder, sending the precondition only when there is one', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({});

    await exportWorkflowTo('w1', { workspace: '/srv', path: 'a.yaml', ifMatch: null });
    await exportWorkflowTo('w1', { workspace: '/srv', path: 'a.yaml', ifMatch: '"e1"' });

    expect(post.mock.calls).toEqual([
      ['/workflows/w1/export-to', { workspace: '/srv', path: 'a.yaml' }],
      ['/workflows/w1/export-to', { workspace: '/srv', path: 'a.yaml', ifMatch: '"e1"' }],
    ]);
  });

  it.each([
    ["attachment; filename*=UTF-8''revis%C3%A3o.yaml", 'revisão.yaml'],
    ['attachment; filename="plain.yaml"', 'plain.yaml'],
    ['attachment; filename="plain.yaml"; FILENAME*=utf-8\'\'both.yaml', 'both.yaml'],
    ['attachment', 'fallback.yaml'],
    ['', 'fallback.yaml'],
    [null, 'fallback.yaml'],
  ])('reads the file name of %j as %j', (header, name) => {
    expect(fileNameOf(header, 'fallback.yaml')).toBe(name);
  });
});

describe('the runs over REST — B-29, B-37', () => {
  it('asks for a page with only the filters that say something, and the cursor', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ items: [], nextCursor: null });

    await fetchRuns({}, null);
    await fetchRuns({ workflowId: 'w1', status: '' }, null);
    await fetchRuns({ workflowId: undefined, status: 'running' }, 'c2');

    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/workflow-runs',
      '/workflow-runs?workflowId=w1',
      '/workflow-runs?status=running&cursor=c2',
    ]);
  });

  it('reads one run, and its text', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ id: 'r/1' });
    const bytes = vi.spyOn(api, 'bytes').mockResolvedValue(bytesReply('format: run@1'));

    await fetchRun('r/1');
    expect(await fetchRunText('r1')).toBe('format: run@1');

    expect(get).toHaveBeenCalledWith('/workflow-runs/r%2F1');
    expect(bytes).toHaveBeenCalledWith('/workflow-runs/r1/text');
  });

  it('controls, guides and remedies a run', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ applied: true });

    await controlRun('r1', 'pause');
    await guideRun('r1', 'try again');
    await remedyRun('r1', { error: 3, action: 'retry' });

    expect(post.mock.calls).toEqual([
      ['/workflow-runs/r1/pause', {}],
      ['/workflow-runs/r1/guidance', { text: 'try again', target: 'current' }],
      ['/workflow-runs/r1/remediations', { error: 3, action: 'retry' }],
    ]);
  });

  it('lets a refusal of the server reach the caller', async () => {
    const refusal = new Error('WORKFLOW_RUN_STATE_CONFLICT');
    vi.spyOn(api, 'post').mockRejectedValue(refusal);

    await expect(controlRun('r1', 'resume')).rejects.toBe(refusal);
  });
});
