import { describe, expect, it } from 'vitest';
import type { WorkflowRun } from '@remote-claude/contracts';

import { placeOfSearch, readRunSearch, searchOfPlace } from '@/features/workflow';
import { runRevision } from '@/features/workflow/lib/run-revision';
import {
  assistantEntryOf,
  diagnoseSearchOf,
  editorSearchOf,
  readEditorSearch,
  resumingOf,
} from '@/app/editor-search';
import { aBatch, aRemediation, aRun, aRunStep } from '../../../../support/workflow-runs';

describe('the address of a run panel — plan 36, S-126, S-127', () => {
  it('reads the tab, the node and the batch, and leaves the rest out', () => {
    expect(readRunSearch({ tab: 'flow', node: 'check', item: '3', other: 'x' })).toEqual({
      tab: 'flow',
      node: 'check',
      item: 3,
    });
    expect(readRunSearch({ item: -1, node: '  ' })).toEqual({});
  });

  it('opens at the place it says, with the way back from the editor only when whole', () => {
    expect(placeOfSearch({ tab: 'flow', node: 'check', item: 3 })).toEqual({
      tab: 'flow',
      node: 'check',
      item: 3,
    });
    expect(placeOfSearch({ tab: 'flow', resume: 2, version: 4 })).toEqual({
      tab: 'flow',
      resume: { error: 2, version: 4 },
    });
    expect(placeOfSearch({ tab: 'flow', resume: 2 })).toEqual({ tab: 'flow' });
  });

  it('keeps a place as its search, never the way back from the editor', () => {
    expect(
      searchOfPlace({ tab: 'flow', node: 'a', item: 0, resume: { error: 1, version: 2 } }),
    ).toEqual({
      tab: 'flow',
      node: 'a',
      item: 0,
    });
    expect(searchOfPlace({ tab: 'errors' })).toEqual({ tab: 'errors' });
  });
});

describe('the address of the editor opened to resume — plan 36, B-25', () => {
  it('reads the run, the error, the step and the version — the batch when given', () => {
    expect(
      readEditorSearch({ run: 'run-1', error: '2', step: 'check', version: 3, item: 1 }),
    ).toEqual({
      run: 'run-1',
      error: 2,
      step: 'check',
      version: 3,
      item: 1,
    });
    expect(readEditorSearch({ run: 'run-1', error: 2, step: 'check', version: 3 })).toEqual({
      run: 'run-1',
      error: 2,
      step: 'check',
      version: 3,
    });
  });

  it('goes back to the run on the flow to resume, the batch kept, or to its errors on giving up', () => {
    const way = resumingOf({ run: 'run-1', error: 2, step: 'check', version: 3, item: 1 });
    expect(way?.resuming).toEqual({ runId: 'run-1', step: 'check', version: 3 });
    expect(way?.back(4)).toEqual({
      runId: 'run-1',
      search: { tab: 'flow', node: 'check', item: 1, resume: 2, version: 4 },
    });
    expect(way?.giveUp).toEqual({ runId: 'run-1', search: { tab: 'errors' } });
    expect(
      resumingOf({ run: 'run-1', error: 2, step: 'check', version: 3 })?.back(4).search,
    ).toEqual({
      tab: 'flow',
      node: 'check',
      resume: 2,
      version: 4,
    });
    expect(resumingOf({})).toBeNull();
  });

  it('writes the search of the editor from a run, the batch when there is one', () => {
    const request = { runId: 'run-1', error: 2, step: 'check', version: 3 };
    expect(editorSearchOf({ ...request, item: null })).toEqual({
      run: 'run-1',
      error: 2,
      step: 'check',
      version: 3,
    });
    expect(editorSearchOf({ ...request, item: 0 })).toMatchObject({ item: 0 });
  });

  it('reads nothing of a part of it', () => {
    expect(readEditorSearch({ run: 'run-1', error: 2, step: 'check' })).toEqual({});
    expect(readEditorSearch({})).toEqual({});
  });
});

describe('the address of the editor opened for the assistant — plan 41, F3', () => {
  const resume = { runId: 'run-1', error: 2, step: 'check', version: 3, item: null };

  it('reads a step, a conversation and a run to explain', () => {
    expect(readEditorSearch({ step: 'check' })).toEqual({ step: 'check' });
    expect(readEditorSearch({ assistant: 'c1' })).toEqual({ assistant: 'c1' });
    expect(readEditorSearch({ diagnose: 'run-1', version: 3 })).toEqual({
      diagnose: 'run-1',
      version: 3,
    });
    // Without the version that ran there is nothing to compare with.
    expect(readEditorSearch({ diagnose: 'run-1' })).toEqual({});
  });

  it('writes the run to explain, with the way back when its error takes a newer version — D-17', () => {
    expect(diagnoseSearchOf({ runId: 'run-1', version: 3, resume: null })).toEqual({
      diagnose: 'run-1',
      version: 3,
    });
    const search = diagnoseSearchOf({ runId: 'run-1', version: 3, resume });
    expect(readEditorSearch({ ...search })).toEqual({
      run: 'run-1',
      error: 2,
      step: 'check',
      version: 3,
      diagnose: 'run-1',
    });
  });

  it('says what the assistant opens with', () => {
    expect(assistantEntryOf({})).toBeNull();
    expect(assistantEntryOf({ assistant: 'c1' })).toEqual({ conversation: 'c1' });
    expect(assistantEntryOf({ diagnose: 'run-1', version: 3 })).toEqual({
      diagnose: { runId: 'run-1', version: 3 },
    });
  });
});

describe('the revision of a run — plan 36, S-116', () => {
  it('changes when the run, a step, a batch or a remediation moves, and not otherwise', () => {
    const run = aRun('run-1', { steps: [aRunStep(1)], items: [aBatch(0)] });
    const same = runRevision(run);
    expect(runRevision({ ...run })).toBe(same);
    expect(runRevision({ ...run, status: 'paused' })).not.toBe(same);
    expect(runRevision({ ...run, steps: [aRunStep(1, { status: 'failed' })] })).not.toBe(same);
    expect(runRevision({ ...run, items: [aBatch(0, { status: 'done' })] })).not.toBe(same);
    expect(runRevision({ ...run, remediations: [aRemediation('retry')] })).not.toBe(same);
    // A record of before plan 34 carries no batches at all.
    const bare = Object.fromEntries(Object.entries(run).filter(([key]) => key !== 'items'));
    expect(runRevision(bare as unknown as WorkflowRun)).not.toBe(same);
  });
});
