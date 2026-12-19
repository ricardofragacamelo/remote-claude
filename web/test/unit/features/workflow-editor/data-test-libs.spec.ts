import { describe, expect, it, vi } from 'vitest';
import type { WorkflowGraph, WorkflowScopeItem } from '@remote-claude/contracts';

import {
  DRAFT_LIFETIME_MS,
  DRAFTS_PER_USER,
  WorkflowDrafts,
  draftKey,
} from '@/features/workflow-editor/lib/workflow-draft';
import type { DraftStorage } from '@/features/workflow-editor/lib/workflow-draft';
import {
  clientOptions,
  groupedOptions,
  optionsOf,
  productText,
  templateOf,
} from '@/features/workflow-editor/lib/scope-options';
import {
  exampleInputs,
  inputTextOf,
  inputValueOf,
  inputsFrom,
} from '@/features/workflow-editor/lib/test-inputs';
import { stepAtLine, stepIds } from '@/features/workflow-editor/lib/step-reading';
import { fixable, issueKey } from '@/features/workflow-editor/lib/problems';
import { templateStart } from '@/features/editor/lib/template-cursor';
import { aGraph, aNode } from '../../../support/workflow-graph';

/** A storage in memory, with the order of its keys. */
function memoryStorage(): DraftStorage & { readonly map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('the drafts of the editor — plan 42, B-13, D-09', () => {
  it('keeps a draft by person and workflow, reads it back and forgets it', () => {
    const storage = memoryStorage();
    const drafts = new WorkflowDrafts(
      () => storage,
      () => 1_000,
    );

    expect(drafts.read('ana', 'wf-1')).toBeNull();
    expect(drafts.keep('ana', 'wf-1', 'text', 3)).toBe(true);
    expect(drafts.read('ana', 'wf-1')).toEqual({ text: 'text', baseVersion: 3, savedAt: 1_000 });
    expect([...storage.map.keys()]).toEqual([draftKey('ana', 'wf-1')]);
    expect(drafts.forget('ana', 'wf-1')).toBe(true);
    expect(drafts.read('ana', 'wf-1')).toBeNull();
  });

  it('never shows one person the draft of another in the same browser — S-89', () => {
    const storage = memoryStorage();
    const drafts = new WorkflowDrafts(() => storage);
    drafts.keep('ana', 'wf-1', 'mine', 1);

    expect(drafts.read('bia', 'wf-1')).toBeNull();
  });

  it('drops a draft past 7 days on reading, and keeps one at exactly 7 days — S-86', () => {
    const storage = memoryStorage();
    let now = 0;
    const drafts = new WorkflowDrafts(
      () => storage,
      () => now,
    );
    drafts.keep('ana', 'wf-1', 'old', 1);

    now = DRAFT_LIFETIME_MS;
    expect(drafts.read('ana', 'wf-1')).not.toBeNull();
    now = DRAFT_LIFETIME_MS + 60_000;
    expect(drafts.read('ana', 'wf-1')).toBeNull();
    expect(storage.map.size).toBe(0);
  });

  it('lets the oldest of a person go for the 21st, and never another person’s — S-87', () => {
    const storage = memoryStorage();
    let now = 0;
    const drafts = new WorkflowDrafts(
      () => storage,
      () => now,
    );
    drafts.keep('bia', 'theirs', 'x', 1);
    for (let index = 0; index < DRAFTS_PER_USER; index += 1) {
      now = index + 1;
      drafts.keep('ana', `wf-${String(index)}`, 'x', 1);
    }
    now = 100;
    drafts.keep('ana', 'wf-new', 'x', 1);

    expect(drafts.read('ana', 'wf-0')).toBeNull();
    expect(drafts.read('ana', 'wf-1')).not.toBeNull();
    expect(drafts.read('ana', 'wf-new')).not.toBeNull();
    expect(drafts.read('bia', 'theirs')).not.toBeNull();
    expect([...storage.map.keys()].filter((key) => key.includes(':ana:'))).toHaveLength(
      DRAFTS_PER_USER,
    );
  });

  it('keeps writing the same draft over itself without counting it twice', () => {
    const storage = memoryStorage();
    const drafts = new WorkflowDrafts(() => storage);
    for (let index = 0; index < DRAFTS_PER_USER + 5; index += 1) {
      drafts.keep('ana', 'wf-1', `text ${String(index)}`, 1);
    }

    expect(storage.map.size).toBe(1);
  });

  it('reads a value it did not write as no draft', () => {
    const storage = memoryStorage();
    storage.setItem(draftKey('ana', 'wf-1'), JSON.stringify({ text: 3 }));
    storage.setItem(draftKey('ana', 'wf-2'), 'null');

    const drafts = new WorkflowDrafts(() => storage);
    expect(drafts.read('ana', 'wf-1')).toBeNull();
    expect(drafts.read('ana', 'wf-2')).toBeNull();
  });

  it('answers a storage that refuses — full, blocked — without throwing — S-88', () => {
    const refusing = (): DraftStorage => {
      throw new Error('blocked');
    };
    const drafts = new WorkflowDrafts(refusing);

    expect(drafts.read('ana', 'wf-1')).toBe('unavailable');
    expect(drafts.keep('ana', 'wf-1', 'text', 1)).toBe(false);
    expect(drafts.forget('ana', 'wf-1')).toBe(false);
  });
});

const ITEM: WorkflowScopeItem = {
  expression: 'run.id',
  group: 'run',
  type: 'text',
  description: null,
  messageKey: 'workflow.scope.runId',
  example: null,
  step: null,
};

describe('what a field may insert — plan 42, B-09, B-10', () => {
  const t = vi.fn((key: string) => `«${key}»`);

  it('reads the scope with the author’s words, or the product’s translated, and a group it knows', () => {
    const options = optionsOf(
      [
        ITEM,
        {
          ...ITEM,
          expression: 'inputs.repo',
          group: 'inputs',
          description: 'Repository',
          messageKey: null,
        },
        {
          ...ITEM,
          expression: 'x',
          group: 'future' as WorkflowScopeItem['group'],
          messageKey: null,
        },
      ],
      t,
    );

    expect(options.map((option) => [option.value, option.group, option.description])).toEqual([
      ['{{ run.id }}', 'run', '«workflow.scope.runId»'],
      ['{{ inputs.repo }}', 'inputs', 'Repository'],
      ['{{ x }}', 'run', null],
    ]);
    expect(productText('elsewhere.key', t)).toBeNull();
    expect(productText(null, t)).toBeNull();
  });

  it('stands in with the inputs and the steps before, and groups in the order of the screen', () => {
    const options = clientOptions(['plan'], ['topic']);

    expect(options.map((option) => option.value)).toEqual([
      templateOf('inputs.topic'),
      templateOf('steps.plan.output'),
    ]);
    expect(groupedOptions([...optionsOf([ITEM], t), ...options]).map((each) => each.group)).toEqual(
      ['inputs', 'steps', 'run'],
    );
  });

  it('says when a cursor is inside a template, and what is typed there — S-66, S-67', () => {
    expect(templateStart('a: {{  ste', 11)).toBe(8);
    expect(templateStart('a: {{ x }} y', 13)).toBeNull();
    expect(templateStart('a: y', 4)).toBeNull();
  });
});

describe('the inputs of a test — plan 42, B-11', () => {
  const list = { name: 'files', type: 'list', label: 'Files', example: 'a\nb', defaultValue: null };
  const count = { name: 'count', type: 'number', label: 'Count', example: null, defaultValue: '2' };
  const flag = { name: 'dry', type: 'boolean', label: 'Dry', example: null, defaultValue: null };
  const note = { name: 'note', type: 'text', label: 'Note', example: null, defaultValue: null };

  it('reads each as its type, and fills a form with the examples', () => {
    expect(inputValueOf(list as never, 'a\n\n b ')).toEqual(['a', 'b']);
    expect(inputValueOf(count as never, '')).toBeUndefined();
    expect(inputValueOf(flag as never, 'true')).toBe(true);
    expect(inputValueOf(note as never, '')).toBeUndefined();
    expect(exampleInputs([list, count, flag, note] as never)).toEqual({
      files: ['a', 'b'],
      count: 2,
      dry: false,
    });
    expect(inputsFrom([note] as never, { note: 'hi' })).toEqual({ note: 'hi' });
  });

  it('shows a value of a case in the form', () => {
    expect(inputTextOf(['a', 'b'])).toBe('a\nb');
    expect(inputTextOf(3)).toBe('3');
    expect(inputTextOf(undefined)).toBe('');
    expect(inputTextOf(null)).toBe('');
  });
});

describe('the step of a line — plan 42, B-10', () => {
  const graph: WorkflowGraph = aGraph(
    [
      aNode('$trigger', 'trigger', { x: 0, y: 0 }),
      { ...aNode('each', 'group', { x: 0, y: 0 }), lines: { start: 4, end: 12 } },
      { ...aNode('work', 'notify', { x: 0, y: 0 }), lines: { start: 6, end: 8 } },
      { ...aNode('later', 'notify', { x: 0, y: 0 }), lines: null },
    ],
    [],
  );

  it('is the innermost step holding it, none outside every step', () => {
    expect(stepAtLine(graph, 7)).toBe('work');
    expect(stepAtLine(graph, 10)).toBe('each');
    expect(stepAtLine(graph, 2)).toBeNull();
    expect(stepIds(graph)).toEqual(['each', 'work', 'later']);
  });
});

describe('the corrections the problems apply — plan 42, B-14', () => {
  const issue = {
    path: 'steps.x',
    line: 3,
    column: 1,
    messageKey: 'workflow.error.unreachable',
    params: { step: 'x' },
  };

  it('applies a step removed and a step added, and names each issue once', () => {
    expect(
      fixable({ ...issue, fix: { kind: 'removeStep', path: 'steps', field: 'x', value: null } }),
    ).toBe(true);
    expect(
      fixable({
        ...issue,
        fix: { kind: 'insertStep', path: 'steps', field: 'c', value: 'action: x' },
      }),
    ).toBe(true);
    expect(
      fixable({
        ...issue,
        fix: { kind: 'elsewise' as 'addField', path: '', field: '', value: null },
      }),
    ).toBe(false);
    expect(issueKey(issue)).toBe(issueKey({ ...issue }));
    expect(issueKey(issue)).not.toBe(issueKey({ ...issue, line: 4 }));
  });
});
