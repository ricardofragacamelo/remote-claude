import { describe, expect, it } from 'vitest';

import {
  assertItemMove,
  awaitsProfile,
  canMoveItem,
  checkAvailability,
  diagnosisBefore,
  firstChildOf,
  HANDOFF_DIALECT,
  handoffOf,
  IllegalTransitionError,
  interpolate,
  isHandoff,
  isItemSettled,
  jsonSchemaOf,
  loopOf,
  loopsAround,
  outputMismatch,
  stepOf,
  stepPlaces,
  validateSemantics,
} from '@domain/workflow';
import type { InstallationSnapshot, WorkflowCatalogue, WorkflowStep } from '@domain/workflow';
import { WORK } from '../../../support/workflow/chained-flows';
import {
  BARE_CAPABILITIES,
  definitionOf,
  keysOf,
  snapshot,
  workflowText,
} from '../../../support/workflow/workflows';

/** A note with what a test gives, the rest empty. */
function rawNote(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    status: 'done',
    summary: 'feito',
    filesChanged: [],
    decisionsTaken: [],
    remaining: [],
    openIssues: [],
    needsDecision: [],
    ...overrides,
  };
}

const question = (options: number) => ({
  question: 'Comprimir?',
  options: Array.from({ length: options }, (_, index) => ({ label: `o${String(index)}` })),
});

describe('the handoff note — plan 34, B-04', () => {
  it('is a fixed schema for the engine, every field required — S-08', () => {
    const schema = jsonSchemaOf(HANDOFF_DIALECT) as {
      required: string[];
      properties: Record<string, { type: string; enum?: string[] }>;
    };

    expect(schema.required).toEqual([
      'status',
      'summary',
      'filesChanged',
      'decisionsTaken',
      'remaining',
      'openIssues',
      'needsDecision',
    ]);
    expect(schema.properties['status']).toMatchObject({ enum: ['done', 'partial', 'blocked'] });
    expect(outputMismatch(HANDOFF_DIALECT, rawNote())).toBeNull();
  });

  it('keeps a valid note whole — S-08', () => {
    const note = handoffOf(
      rawNote({
        filesChanged: ['a.ts'],
        remaining: ['fase 3'],
        needsDecision: [
          { ...question(2), recommended: 'o0', why: 'mais rápido' },
          {
            question: 'Sem descrição?',
            options: [{ label: 'a', description: 'b' }, { label: 'c' }],
          },
        ],
      }),
    );

    expect(isHandoff(note)).toBe(true);
    expect(note).toMatchObject({
      status: 'done',
      filesChanged: ['a.ts'],
      remaining: ['fase 3'],
      needsDecision: [
        { question: 'Comprimir?', recommended: 'o0', why: 'mais rápido' },
        {
          options: [
            { label: 'a', description: 'b' },
            { label: 'c', description: null },
          ],
          recommended: null,
          why: null,
        },
      ],
    });
  });

  it('accepts partial and blocked; a blocked note that asks nothing is left to the profile — S-09', () => {
    const partial = handoffOf(rawNote({ status: 'partial' }));
    const blocked = handoffOf(rawNote({ status: 'blocked' }));
    const asking = handoffOf(rawNote({ status: 'blocked', needsDecision: [question(2)] }));

    expect(isHandoff(partial) && awaitsProfile(partial)).toBe(false);
    expect(isHandoff(blocked) && awaitsProfile(blocked)).toBe(true);
    expect(isHandoff(asking) && awaitsProfile(asking)).toBe(false);
  });

  it('takes four questions, and refuses five or a question of one option — S-10', () => {
    expect(
      isHandoff(handoffOf(rawNote({ needsDecision: [1, 2, 3, 4].map(() => question(2)) }))),
    ).toBe(true);
    expect(handoffOf(rawNote({ needsDecision: [1, 2, 3, 4, 5].map(() => question(2)) }))).toEqual({
      field: 'needsDecision',
      expected: 'atMost4',
    });
    expect(handoffOf(rawNote({ needsDecision: [question(2), question(1)] }))).toEqual({
      field: 'needsDecision[1].options',
      expected: 'twoToFour',
    });
    expect(handoffOf(rawNote({ needsDecision: [question(5)] }))).toEqual({
      field: 'needsDecision[0].options',
      expected: 'twoToFour',
    });
  });

  it('a note of the wrong shape does not hold its schema — S-11', () => {
    expect(outputMismatch(HANDOFF_DIALECT, { status: 'done' })).toMatchObject({
      expected: 'present',
    });
    expect(outputMismatch(HANDOFF_DIALECT, rawNote({ status: 'talvez' }))).toEqual({
      field: 'status',
      expected: 'enum',
    });
    expect(outputMismatch(HANDOFF_DIALECT, rawNote({ remaining: 'nada' }))).toEqual({
      field: 'remaining',
      expected: 'list',
    });
  });

  it('cuts a long summary at its ceiling instead of refusing it — S-15', () => {
    const note = handoffOf(
      rawNote({
        summary: 'x'.repeat(20_000),
        remaining: Array.from({ length: 150 }, () => 'y'.repeat(3_000)),
      }),
    );

    expect(isHandoff(note)).toBe(true);
    if (isHandoff(note)) {
      expect(note.summary).toHaveLength(4_000);
      expect(note.summary.endsWith('…')).toBe(true);
      expect(note.remaining).toHaveLength(100);
      expect(note.remaining[0]).toHaveLength(2_000);
    }
  });

  it('reads what is not a text or a list as empty, never as undefined', () => {
    const note = handoffOf({ status: 'done', summary: 3, filesChanged: 'a', needsDecision: 'x' });

    expect(note).toMatchObject({ summary: '', filesChanged: [], needsDecision: [] });
    const options = handoffOf(rawNote({ needsDecision: [{ question: 'q', options: 'x' }] }));
    expect(options).toEqual({ field: 'needsDecision[0].options', expected: 'twoToFour' });
  });
});

describe('the state of a batch — plan 34, B-05', () => {
  it('moves along §8.3 — S-16', () => {
    const path = [
      ['pending', 'running'],
      ['running', 'verifying'],
      ['verifying', 'fixing'],
      ['fixing', 'verifying'],
      ['verifying', 'done'],
      ['running', 'blocked'],
      ['blocked', 'running'],
      ['running', 'skipped'],
      ['verifying', 'failed'],
      ['failed', 'running'],
    ] as const;
    for (const [from, to] of path) {
      expect(assertItemMove(from, to)).toBe(to);
    }
    expect(canMoveItem('done', 'done')).toBe(true);
  });

  it('refuses a move outside the table, as an error of the engine — S-17', () => {
    expect(() => assertItemMove('done', 'running')).toThrow(IllegalTransitionError);
    expect(() => assertItemMove('skipped', 'verifying')).toThrow(
      'a item cannot go from skipped to verifying',
    );
    expect(canMoveItem('pending', 'verifying')).toBe(false);
  });

  it('says which states are the end', () => {
    expect(isItemSettled('done')).toBe(true);
    expect(isItemSettled('skipped')).toBe(true);
    expect(isItemSettled('failed')).toBe(false);
    expect(isItemSettled('blocked')).toBe(false);
  });
});

const NESTED = workflowText(
  'steps:\n  outer:\n    action: foreach\n    items: [a]\n    as: phase\n    steps:\n      inner:\n        action: repeat\n        until: { steps.work.output.done: { equals: true } }\n        steps:\n          work: { action: notify, message: "{{ phase }} {{ iteration }}" }\n  after: { action: notify, message: m }',
);

describe('the steps of a workflow, at any depth — plan 34, B-06', () => {
  it('finds a step and the loops around it', () => {
    const { definition } = definitionOf(NESTED);

    expect(stepOf(definition, 'work')?.action).toBe('notify');
    expect(stepOf(definition, 'nope')).toBeUndefined();
    expect(loopOf(definition, 'work')?.name).toBe('inner');
    expect(loopOf(definition, 'after')).toBeNull();
    expect(loopOf(definition, 'nope')).toBeNull();
    expect(loopsAround(definition, 'work').map((loop) => loop.name)).toEqual(['inner', 'outer']);
    expect(stepPlaces(definition)).toBe(stepPlaces(definition));
    expect(firstChildOf(stepOf(definition, 'outer') as WorkflowStep).name).toBe('inner');
  });

  it('names the diagnosis a failure of a batch goes through first — S-79, D-95', () => {
    const { definition } = definitionOf(WORK('[a]'));
    const { definition: nested } = definitionOf(NESTED);

    expect(diagnosisBefore(definition, 'check')).toBe('diagnose');
    expect(diagnosisBefore(definition, 'fix')).toBe('diagnose');
    // Never the diagnosis itself, a step at the top, nor a loop that has none.
    expect(diagnosisBefore(definition, 'diagnose')).toBeNull();
    expect(diagnosisBefore(definition, 'each')).toBeNull();
    expect(diagnosisBefore(nested, 'work')).toBeNull();
    expect(diagnosisBefore(definition, 'nope')).toBeNull();
  });

  it('a loop with no steps has no first step', () => {
    const empty = { name: 'x', children: new Map() } as unknown as WorkflowStep;
    const none = { name: 'y', children: null } as unknown as WorkflowStep;

    expect(() => firstChildOf(empty)).toThrow('the loop x has no steps');
    expect(() => firstChildOf(none)).toThrow('the loop y has no steps');
  });
});

describe('templates of the chained work — plan 34, B-04', () => {
  it('renders an empty list as nothing, keeping the delimiters — S-13', () => {
    const scope = { run: { handoffs: [] } };

    expect(interpolate('<<<\n{{ run.handoffs | summaries | bullets }}\n>>>', scope)).toBe(
      '<<<\n\n>>>',
    );
  });

  it('renders the summaries of the notes, in order, and nothing else of them — S-12', () => {
    const scope = {
      run: {
        handoffs: [
          { summary: 'um', remaining: ['x'] },
          { summary: 'dois', remaining: [] },
        ],
      },
    };

    expect(interpolate('{{ run.handoffs | summaries | bullets }}', scope)).toBe('- um\n- dois');
  });
});

/** Validation of a text, as the installation [installation] sees it. */
function errorsOf(body: string, installation: InstallationSnapshot = snapshot()): string[] {
  return keysOf(
    validateSemantics(definitionOf(workflowText(body)).definition, installation).errors,
  );
}

describe('validating the chained work — plan 34, B-04…B-07', () => {
  it('refuses a handoff on an engine without structured output — S-14', () => {
    const body =
      'steps:\n  s: { action: session.start, workspace: /w, prompt: p, permissions: ask-human, output: handoff, engine: bare }';

    expect(errorsOf(body)).toContain('workflow.error.outputUnavailable');
    expect(BARE_CAPABILITIES.structuredOutput).toBe(false);
    expect(
      errorsOf(body.replace(', engine: bare', '')).includes('workflow.error.outputUnavailable'),
    ).toBe(false);
  });

  it('refuses item outside a loop, and reads it inside one — S-20', () => {
    expect(errorsOf('steps:\n  a: { action: notify, message: "{{ item.label }}" }')).toContain(
      'workflow.error.templatePathInvalid',
    );
    expect(
      errorsOf(
        'steps:\n  each:\n    action: foreach\n    items: [a]\n    steps:\n      a: { action: notify, message: "{{ item.label }}" }',
      ),
    ).toEqual([]);
  });

  it('lets until read the steps of its own iteration, and a loop inside a loop read both — S-28', () => {
    expect(validateSemantics(definitionOf(NESTED).definition, snapshot()).errors).toEqual([]);
  });

  it('refuses maxIterations above the ceiling of the installation — S-31', () => {
    const { issues } = definitionOf(
      workflowText(
        'steps:\n  loop:\n    action: repeat\n    until: { now: { exists: true } }\n    maxIterations: 51\n    steps:\n      a: { action: notify, message: m }',
      ),
    );

    expect(issues).toEqual([
      expect.objectContaining({
        messageKey: 'workflow.error.aboveCeiling',
        params: { field: 'maxIterations', ceiling: 50 },
      }),
    ]);
  });
});

describe('fields of a plan that arrive one phase at a time — plan 34', () => {
  const catalogue: WorkflowCatalogue = {
    actions: new Map(),
    triggers: new Map(),
    fields: new Map([
      ['git', 34],
      ['output:handoff', 34],
    ]),
  };

  it('runs a field already turned on, and refuses the plan’s others', () => {
    const issues = checkAvailability(
      { git: {}, steps: { s: { action: 'x', output: 'handoff' } } },
      { ...catalogue, actions: new Map([['x', null]]) },
      {
        actions: new Set(['x']),
        triggers: new Set(),
        plans: new Set([32]),
        fields: new Set(['output:handoff']),
      },
    ).issues;

    expect(issues.map((issue) => issue.params['field'])).toEqual(['git']);
  });
});
