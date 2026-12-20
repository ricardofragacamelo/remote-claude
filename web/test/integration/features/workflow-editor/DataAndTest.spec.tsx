import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  WorkflowDryRun,
  WorkflowScopeItem,
  WorkflowTestCase,
  WorkflowTestCaseResult,
} from '@remote-claude/contracts';

import { DataPanel } from '@/features/workflow-editor/components/DataPanel';
import { DryRunPanel } from '@/features/workflow-editor/components/DryRunPanel';
import { TestCasesPanel } from '@/features/workflow-editor/components/TestCasesPanel';
import { InsertionProvider } from '@/features/workflow-editor/components/fields/value-insertion';
import { SCOPE_PAUSE_MS, useDataScope } from '@/features/workflow-editor/hooks/useDataScope';
import { useDryRun } from '@/features/workflow-editor/hooks/useDryRun';
import type { DryRunState } from '@/features/workflow-editor/hooks/useDryRun';
import { caseInput, useTestCases } from '@/features/workflow-editor/hooks/useTestCases';
import type { TestCases } from '@/features/workflow-editor/hooks/useTestCases';
import { useTestSetup } from '@/features/workflow-editor/hooks/useTestSetup';
import type { TestSetup } from '@/features/workflow-editor/hooks/useTestSetup';
import { optionsOf } from '@/features/workflow-editor/lib/scope-options';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { providers, render, translator } from '../../../support/render';
import { aField, aFieldContext, changes, FieldHarness } from '../../../support/workflow-fields';
import { anEditorBackend } from '../../../support/workflow-editor';

const t = translator('en');

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const ITEMS: WorkflowScopeItem[] = [
  {
    expression: 'inputs.repo',
    group: 'inputs',
    type: 'text',
    description: 'Repository',
    messageKey: null,
    example: '"acme"',
    step: null,
  },
  {
    expression: 'steps.check.output.passed',
    group: 'maybe',
    type: 'boolean',
    description: null,
    messageKey: null,
    example: null,
    step: 'check',
  },
  {
    expression: 'run.id',
    group: 'run',
    type: 'text',
    description: null,
    messageKey: 'workflow.scope.runId',
    example: null,
    step: null,
  },
];

const OPTIONS = optionsOf(ITEMS, t);

describe('the data scope of a step — plan 42, B-09', () => {
  it('asks once after the text rests, and again for another step — S-65', async () => {
    vi.useFakeTimers();
    const backend = anEditorBackend({
      answer: (_, path) =>
        path === '/workflows/scope'
          ? Promise.resolve({ step: 'a', items: ITEMS, sketch: false })
          : undefined,
    });
    const { result, rerender } = renderHook(({ text, step }) => useDataScope(text, step, true), {
      initialProps: { text: 'a', step: 'a' as string | null },
      wrapper: providers(),
    });
    rerender({ text: 'ab', step: 'a' });
    rerender({ text: 'abc', step: 'a' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SCOPE_PAUSE_MS);
    });

    const asked = backend.calls.filter((call) => call.path === '/workflows/scope');
    expect(asked).toEqual([
      { verb: 'post', path: '/workflows/scope', body: { yaml: 'abc', step: 'a' } },
    ]);
    expect(result.current.items).toEqual(ITEMS);
  });

  it('says a refusal of the scope, and asks nothing while the text does not read — S-64', async () => {
    const backend = anEditorBackend({
      answer: (_, path) =>
        path === '/workflows/scope'
          ? Promise.reject(new AppError('WORKFLOW_YAML_INVALID', 'workflow.error.yamlInvalid', 't'))
          : undefined,
    });
    const { result, rerender } = renderHook(({ on }) => useDataScope('x', 'a', on), {
      initialProps: { on: true },
      wrapper: providers(),
    });
    await waitFor(() => {
      expect(result.current.error?.messageKey).toBe('workflow.error.yamlInvalid');
    });
    rerender({ on: false });
    expect(result.current).toEqual({ items: null, error: null, loading: false });
    expect(backend.calls.filter((call) => call.path === '/workflows/scope')).toHaveLength(1);
  });

  it('drops the answer of a request a newer text cancelled', async () => {
    vi.useFakeTimers();
    vi.spyOn(api, 'post').mockImplementation(
      (_path: string, _body: unknown, options?: { signal?: AbortSignal }) =>
        new Promise((_, reject) => {
          options?.signal?.addEventListener('abort', () => {
            reject(new Error('aborted'));
          });
        }) as never,
    );
    const { result, rerender } = renderHook(({ text }) => useDataScope(text, 'a', true), {
      initialProps: { text: 'a' },
      wrapper: providers(),
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SCOPE_PAUSE_MS);
    });
    expect(result.current.loading).toBe(true);
    rerender({ text: 'b' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.error).toBeNull();
  });

  it('says an unknown failure as unexpected', async () => {
    anEditorBackend({
      answer: (_, path) =>
        path === '/workflows/scope' ? Promise.reject(new Error('down')) : undefined,
    });
    const { result } = renderHook(() => useDataScope('x', null, true), { wrapper: providers() });
    await waitFor(() => {
      expect(result.current.error?.messageKey).toBe('common.error.unexpected');
    });
  });
});

describe('"Available data" — plan 42, B-09, D-10', () => {
  const scope = { items: ITEMS, error: null, loading: false };

  it('shows the groups with the type, what each is and an example — S-61', () => {
    render(<DataPanel scope={scope} options={OPTIONS} />);

    for (const group of ['inputs', 'maybe', 'run']) {
      expect(
        screen.getByRole('heading', { name: t(`workflowEditor.dataGroup.${group}`) }),
      ).toBeVisible();
    }
    expect(screen.getByText('Repository')).toBeVisible();
    expect(screen.getByText(t('workflowEditor.data.example', { example: '"acme"' }))).toBeVisible();
    expect(screen.getByText(t('workflow.scope.runId'))).toBeVisible();
    expect(screen.getByText(t('workflowEditor.data.maybe'))).toBeVisible();
  });

  it('inserts into the field with the focus, at its cursor — S-62, S-138', async () => {
    const onChange = changes();
    render(
      <InsertionProvider>
        <FieldHarness
          field={aField('prompt', 'longTemplate')}
          initial="Hi !"
          context={aFieldContext({ completions: OPTIONS })}
          onChange={onChange}
        />
        <DataPanel scope={scope} options={OPTIONS} />
      </InsertionProvider>,
    );
    const box = screen.getByRole('textbox');
    box.focus();
    (box as HTMLTextAreaElement).setSelectionRange(3, 3);
    fireEvent.mouseDown(screen.getByRole('button', { name: /inputs\.repo/ }));
    fireEvent.click(screen.getByRole('button', { name: /inputs\.repo/ }));

    expect(onChange).toHaveBeenLastCalledWith('Hi {{ inputs.repo }}!');
    expect(
      screen.getByText(t('workflowEditor.data.inserted', { value: '{{ inputs.repo }}' })),
    ).toBeVisible();
    // The "insert a value" of the box lists the same scope, by group (S-138).
    const insert = screen.getByRole('combobox', { name: t('workflowEditor.longText.insert') });
    expect(
      within(insert).getByRole('group', { name: t('workflowEditor.dataGroup.maybe') }),
    ).toBeDefined();
  });

  it('inserts into a line of template too, and copies with no field in focus — S-63, S-69', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });
    const onChange = changes();
    render(
      <InsertionProvider>
        <FieldHarness
          field={aField('title', 'template')}
          initial="a"
          context={aFieldContext({ completions: OPTIONS })}
          onChange={onChange}
        />
        <DataPanel scope={scope} options={OPTIONS} />
      </InsertionProvider>,
    );
    const line = screen.getByRole('combobox');
    line.focus();
    (line as HTMLInputElement).setSelectionRange(1, 1);
    fireEvent.click(screen.getByRole('button', { name: /run\.id/ }));
    expect(onChange).toHaveBeenLastCalledWith('a{{ run.id }}');

    line.blur();
    fireEvent.click(screen.getByRole('button', { name: /run\.id/ }));
    await waitFor(() => {
      expect(
        screen.getByText(t('workflowEditor.data.copied', { value: '{{ run.id }}' })),
      ).toBeVisible();
    });
    expect(writeText).toHaveBeenCalledWith('{{ run.id }}');
  });

  it('says the error of the scope and goes on with what it has — S-64', () => {
    render(
      <DataPanel
        scope={{
          items: null,
          error: new AppError('WORKFLOW_YAML_INVALID', 'workflow.error.yamlInvalid', 't'),
          loading: false,
        }}
        options={[]}
      />,
    );
    expect(
      screen.getByText(
        t('workflowEditor.data.unavailable', { reason: t('workflow.error.yamlInvalid') }),
      ),
    ).toBeVisible();
  });

  it('says it reads, and says a copy the browser refused, with the value to copy by hand', async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn(() => Promise.reject(new Error('no'))) },
    });
    render(<DataPanel scope={{ items: null, error: null, loading: true }} options={OPTIONS} />);
    expect(screen.getByText(t('workflowEditor.data.loading'))).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /run\.id/ }));
    expect(
      await screen.findByText(t('workflowEditor.data.refused', { value: '{{ run.id }}' })),
    ).toBeVisible();
  });
});

function aTest(more: Partial<DryRunState> = {}): DryRunState {
  return {
    result: null,
    error: null,
    busy: false,
    asked: null,
    run: vi.fn(),
    replay: vi.fn(),
    choose: vi.fn(),
    first: vi.fn(),
    ...more,
  };
}

function aSetup(more: Partial<TestSetup> = {}): TestSetup {
  return { from: null, failures: [], begin: vi.fn(), toggle: vi.fn(), load: vi.fn(), ...more };
}

function someCases(more: Partial<TestCases> = {}): TestCases {
  return {
    cases: [],
    limit: 50,
    loading: false,
    error: null,
    results: new Map(),
    running: false,
    runError: null,
    create: vi.fn(() => Promise.resolve(null)),
    change: vi.fn(() => Promise.resolve(null)),
    remove: vi.fn(() => Promise.resolve(null)),
    runAll: vi.fn(),
    ...more,
  };
}

const STEP = {
  index: 0,
  step: 'check',
  action: 'verify',
  loop: null,
  item: null,
  label: null,
  visit: 1,
  prompt: null,
  next: 'fix',
  decidedBy: 'flow' as const,
  errors: [],
  simulated: true,
  remediation: null,
};

const FAILED: WorkflowDryRun = {
  status: 'finished',
  path: [STEP, { ...STEP, index: 1, step: 'fix', simulated: false, next: '$end' }],
  pending: null,
  end: 'end',
  reason: null,
  edges: [],
  batches: [],
};

describe('the test from a step and its failures — plan 42, B-11', () => {
  it('begins where chosen, adds and takes out failures, and runs with them — S-70, S-71', async () => {
    const test = aTest();
    const setup = aSetup({ from: 'fix', failures: ['check'] });
    render(
      <DryRunPanel
        inputs={[]}
        test={test}
        steps={['check', 'fix']}
        setup={setup}
        cases={someCases()}
        text="t"
      />,
    );
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText(t('workflowEditor.test.from')), '');
    expect(setup.begin).toHaveBeenCalledWith(null);
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('workflowEditor.test.addFailure') }),
      'fix',
    );
    expect(setup.toggle).toHaveBeenCalledWith('fix');
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.test.unfail', { step: 'check' }) }),
    );
    expect(setup.toggle).toHaveBeenCalledWith('check');
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.test.runFrom', { step: 'fix' }) }),
    );
    expect(test.run).toHaveBeenCalledWith('t', { inputs: {}, from: 'fix', failures: ['check'] });
  });

  it('marks the failure the test made, apart from a real one — S-72', () => {
    render(
      <DryRunPanel
        inputs={[]}
        test={aTest({ result: FAILED })}
        steps={[]}
        setup={aSetup()}
        cases={someCases()}
        text="t"
      />,
    );
    const path = screen.getByRole('list', { name: t('workflowEditor.test.path') });
    expect(within(path).getAllByText(t('workflowEditor.test.simulated'))).toHaveLength(1);
  });

  it('asks a value for a reference no example gives, and goes on with it — S-73', async () => {
    const test = aTest({
      result: {
        ...FAILED,
        status: 'pending',
        end: null,
        pending: {
          kind: 'branch',
          key: 'decide/-/1',
          step: 'decide',
          options: [{ branch: 0, to: 'ok', condition: 'x = 1', remediation: null }],
          missing: ['steps.check.output.passed'],
        },
      },
    });
    render(
      <DryRunPanel
        inputs={[]}
        test={test}
        steps={[]}
        setup={aSetup()}
        cases={someCases()}
        text="t"
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('steps.check.output.passed'), 'true');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.test.useValue') }));

    expect(test.choose).toHaveBeenCalledWith({ key: 'steps.check.output.passed', value: 'true' });
  });

  it('asks the remediation of a delivery that failed, and says the one chosen — S-141', async () => {
    const test = aTest({
      result: {
        ...FAILED,
        status: 'pending',
        end: null,
        path: [{ ...STEP, step: 'hook', remediation: 'ignoreAndContinue' }],
        pending: {
          kind: 'remediation',
          key: 'hook/-/1/remediation',
          step: 'hook',
          options: [
            { branch: 0, to: 'next', condition: null, remediation: 'retry' },
            { branch: 1, to: 'next', condition: null, remediation: 'ignoreAndContinue' },
          ],
          missing: [],
        },
      },
    });
    render(
      <DryRunPanel
        inputs={[]}
        test={test}
        steps={[]}
        setup={aSetup()}
        cases={someCases()}
        text="t"
      />,
    );
    expect(screen.getByText(t('workflowEditor.test.remedy', { step: 'hook' }))).toBeVisible();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: t('workflowEditor.testRemedy.retry') }));

    expect(test.choose).toHaveBeenCalledWith({ key: 'hook/-/1/remediation', branch: 0 });
    expect(
      screen.getAllByText(t('workflowEditor.testRemedy.ignoreAndContinue')).length,
    ).toBeGreaterThan(1);
  });

  it('keeps the start and the failures the text still has — S-74', () => {
    const { result, rerender } = renderHook(({ steps }) => useTestSetup(steps), {
      initialProps: { steps: ['a', 'b', 'c'] },
    });
    act(() => {
      result.current.begin('b');
      result.current.toggle('b');
      result.current.toggle('c');
    });
    expect(result.current).toMatchObject({ from: 'b', failures: ['b', 'c'] });
    act(() => {
      result.current.toggle('c');
    });
    expect(result.current.failures).toEqual(['b']);
    rerender({ steps: ['a', 'c'] });
    expect(result.current).toMatchObject({ from: null, failures: [] });
    act(() => {
      result.current.load('a', ['a', 'c']);
    });
    expect(result.current).toMatchObject({ from: 'a', failures: ['a', 'c'] });
  });

  it('asks with the start and the failures, then the answers on top — B-11', async () => {
    const backend = anEditorBackend({
      answer: (_, path) =>
        path === '/workflows/wf-1/dry-run' ? Promise.resolve(FAILED) : undefined,
    });
    const { result } = renderHook(() => useDryRun('wf-1'), { wrapper: providers() });
    act(() => {
      result.current.run('text', { inputs: { a: 1 }, from: 'check', failures: ['check'] });
    });
    await waitFor(() => {
      expect(result.current.result).toEqual(FAILED);
    });
    act(() => {
      result.current.choose({ key: 'k', value: 'v' });
    });
    act(() => {
      result.current.replay('other', {
        inputs: {},
        from: null,
        failures: [],
        choices: [{ key: 'x', branch: 1 }],
      });
    });
    const bodies = backend.calls
      .filter((call) => call.path === '/workflows/wf-1/dry-run')
      .map((call) => call.body);
    expect(bodies).toEqual([
      {
        yaml: 'text',
        version: null,
        inputs: { a: 1 },
        choices: [],
        firstBranch: false,
        from: 'check',
        failures: ['check'],
      },
      {
        yaml: 'text',
        version: null,
        inputs: { a: 1 },
        choices: [{ key: 'k', value: 'v' }],
        firstBranch: false,
        from: 'check',
        failures: ['check'],
      },
      {
        yaml: 'other',
        version: null,
        inputs: {},
        choices: [{ key: 'x', branch: 1 }],
        firstBranch: false,
        from: null,
        failures: [],
      },
    ]);
    await waitFor(() => {
      expect(result.current.asked?.choices).toEqual([{ key: 'x', branch: 1 }]);
    });
  });
});

const A_CASE: WorkflowTestCase = {
  id: 'c1',
  name: 'happy',
  inputs: { repo: 'acme' },
  choices: [{ key: 'k', branch: 0 }],
  failures: ['check'],
  from: 'check',
  expectedPath: ['check', 'fix'],
  createdAt: '2026-12-19T10:00:00.000Z',
  updatedAt: '2026-12-19T10:00:00.000Z',
};

const CURRENT = { inputs: {}, choices: [], failures: [], from: null };

describe('the test cases — plan 42, B-12', () => {
  it('saves the case with the way the test went as the one expected — S-75', async () => {
    const cases = someCases();
    render(
      <TestCasesPanel
        cases={cases}
        current={CURRENT}
        path={['check', 'fix']}
        text="t"
        onOpen={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(t('workflowEditor.cases.name')), '  happy ');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.cases.save') }));

    expect(cases.create).toHaveBeenCalledWith({
      ...CURRENT,
      name: 'happy',
      expectedPath: ['check', 'fix'],
    });
    expect(screen.getByLabelText(t('workflowEditor.cases.name'))).toHaveValue('');
  });

  it('expects no way without a test that ended, or when the person says so', async () => {
    const cases = someCases();
    const { rerender } = render(
      <TestCasesPanel cases={cases} current={CURRENT} path={null} text="t" onOpen={vi.fn()} />,
    );
    expect(screen.getByRole('checkbox')).toBeDisabled();
    rerender(
      <TestCasesPanel cases={cases} current={CURRENT} path={['a']} text="t" onOpen={vi.fn()} />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('checkbox'));
    await user.type(screen.getByLabelText(t('workflowEditor.cases.name')), 'x');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.cases.save') }));
    expect(cases.create).toHaveBeenCalledWith({ ...CURRENT, name: 'x', expectedPath: null });
  });

  it('says a taken name on the field, and the ceiling on the button — S-77, S-78', async () => {
    const cases = someCases({
      create: vi.fn(() =>
        Promise.resolve(
          new AppError('WORKFLOW_TEST_CASE_NAME_TAKEN', 'workflow.error.testCaseNameTaken', 't', {
            name: 'x',
          }),
        ),
      ),
    });
    const { rerender } = render(
      <TestCasesPanel cases={cases} current={CURRENT} path={null} text="t" onOpen={vi.fn()} />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(t('workflowEditor.cases.name')), 'x');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.cases.save') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflow.error.testCaseNameTaken', { name: 'x' }),
    );
    expect(screen.getByLabelText(t('workflowEditor.cases.name'))).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    const full = Array.from({ length: 50 }, (_, index) => ({
      ...A_CASE,
      id: `c${String(index)}`,
      name: `n${String(index)}`,
    }));
    rerender(
      <TestCasesPanel
        cases={{ ...cases, cases: full }}
        current={CURRENT}
        path={null}
        text="t"
        onOpen={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: t('workflowEditor.cases.full', { limit: 50 }) }),
    ).toBeDisabled();
  });

  it('renames, deletes, opens and says each result — S-76, S-79', async () => {
    const onOpen = vi.fn();
    const results = new Map<string, WorkflowTestCaseResult>([
      [
        'c1',
        {
          caseId: 'c1',
          name: 'happy',
          outcome: 'diverged',
          path: ['check', 'x'],
          divergence: { index: 1, expected: 'fix', actual: 'x' },
          messageKey: null,
          params: null,
        },
      ],
      [
        'c2',
        {
          caseId: 'c2',
          name: 'gone',
          outcome: 'error',
          path: [],
          divergence: null,
          messageKey: 'workflow.error.dryRunUnknownStep',
          params: { step: 'q' },
        },
      ],
      [
        'c3',
        {
          caseId: 'c3',
          name: 'end',
          outcome: 'diverged',
          path: ['check'],
          divergence: { index: 1, expected: null, actual: null },
          messageKey: null,
          params: null,
        },
      ],
    ]);
    const cases = someCases({
      cases: [A_CASE, { ...A_CASE, id: 'c2', name: 'gone' }, { ...A_CASE, id: 'c3', name: 'end' }],
      results,
      remove: vi.fn(() =>
        Promise.resolve(
          new AppError('WORKFLOW_TEST_CASE_NOT_FOUND', 'workflow.error.testCaseNotFound', 't'),
        ),
      ),
    });
    render(<TestCasesPanel cases={cases} current={CURRENT} path={null} text="t" onOpen={onOpen} />);
    const user = userEvent.setup();
    expect(
      screen.getByText(t('workflowEditor.cases.diverged', { step: 'x', expected: 'fix' })),
    ).toBeVisible();
    expect(screen.getByText(t('workflow.error.dryRunUnknownStep', { step: 'q' }))).toBeVisible();
    const theEnd = t('workflowEditor.cases.theEnd');
    expect(
      screen.getByText(t('workflowEditor.cases.diverged', { step: theEnd, expected: theEnd })),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'happy' }));
    expect(onOpen).toHaveBeenCalledWith(A_CASE);

    const [rename] = screen.getAllByRole('button', { name: t('workflowEditor.cases.rename') });
    await user.click(rename as HTMLElement);
    const field = screen.getByLabelText(t('workflowEditor.cases.newName'));
    await user.clear(field);
    await user.type(field, 'sunny{Enter}');
    const input = caseInput(A_CASE);
    expect(cases.change).toHaveBeenCalledWith('c1', { ...input, name: 'sunny' });

    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.cases.remove', { name: 'gone' }) }),
    );
    expect(cases.remove).toHaveBeenCalledWith('c2');
    expect(await screen.findByText(t('workflow.error.testCaseNotFound'))).toBeVisible();
  });

  it('runs all over the text, once while one flies, and teaches the first with none — S-80, S-81', async () => {
    const empty = someCases();
    const { rerender } = render(
      <TestCasesPanel cases={empty} current={CURRENT} path={null} text="t" onOpen={vi.fn()} />,
    );
    expect(screen.getByText(t('workflowEditor.cases.emptyTitle'))).toBeVisible();
    expect(screen.getByRole('button', { name: t('workflowEditor.cases.runAll') })).toBeDisabled();

    const some = someCases({ cases: [A_CASE] });
    rerender(
      <TestCasesPanel cases={some} current={CURRENT} path={null} text="text" onOpen={vi.fn()} />,
    );
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: t('workflowEditor.cases.runAll') }));
    expect(some.runAll).toHaveBeenCalledWith('text');
    rerender(
      <TestCasesPanel
        cases={{
          ...some,
          running: true,
          runError: new AppError('X', 'common.error.unexpected', 't'),
        }}
        current={CURRENT}
        path={null}
        text="text"
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: t('workflowEditor.cases.running') })).toBeDisabled();
    expect(screen.getByText(t('common.error.unexpected'))).toBeVisible();
  });

  it('opens a case into the test: its inputs, its start, its failures and its answers', async () => {
    const test = aTest();
    const setup = aSetup();
    render(
      <DryRunPanel
        inputs={[
          {
            name: 'repo',
            type: 'text',
            label: 'Repo',
            example: null,
            defaultValue: null,
            options: [],
            required: false,
          } as never,
        ]}
        test={test}
        steps={['check']}
        setup={setup}
        cases={someCases({ cases: [A_CASE] })}
        text="t"
      />,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'happy' }));

    expect(screen.getByLabelText('Repo')).toHaveValue('acme');
    expect(setup.load).toHaveBeenCalledWith('check', ['check']);
    expect(test.replay).toHaveBeenCalledWith('t', {
      inputs: { repo: 'acme' },
      from: 'check',
      failures: ['check'],
      choices: [{ key: 'k', branch: 0 }],
    });
  });
});

describe('the cases of a workflow, against the backend — plan 42, B-12', () => {
  it('lists, saves, changes, deletes and runs all, reading the list again after each', async () => {
    const run = {
      results: [
        {
          caseId: 'c1',
          name: 'happy',
          outcome: 'passed',
          path: [],
          divergence: null,
          messageKey: null,
          params: null,
        },
      ],
    };
    let calls = 0;
    const backend = anEditorBackend({
      answer: (verb, path) => {
        if (path === '/workflows/wf-1/test-cases' && verb === 'get') {
          calls += 1;
          return Promise.resolve({ cases: [A_CASE], limit: 50 });
        }
        if (path === '/workflows/wf-1/test-cases' && verb === 'post') {
          return Promise.resolve(A_CASE);
        }
        if (path === '/workflows/wf-1/test-cases/run') {
          return Promise.resolve(run);
        }
        return undefined;
      },
    });
    vi.spyOn(api, 'patch').mockImplementation(() => Promise.resolve(A_CASE) as never);
    vi.spyOn(api, 'delete').mockImplementation(
      () =>
        Promise.reject(
          new AppError('WORKFLOW_TEST_CASE_NOT_FOUND', 'workflow.error.testCaseNotFound', 't'),
        ) as never,
    );
    const { result } = renderHook(() => useTestCases('wf-1'), { wrapper: providers() });
    await waitFor(() => {
      expect(result.current.cases).toEqual([A_CASE]);
    });
    const input = caseInput(A_CASE);
    await act(async () => {
      expect(await result.current.create(input)).toBeNull();
      expect(await result.current.change('c1', input)).toBeNull();
      expect((await result.current.remove('c1'))?.messageKey).toBe(
        'workflow.error.testCaseNotFound',
      );
    });
    await waitFor(() => {
      expect(calls).toBeGreaterThanOrEqual(4);
    });
    act(() => {
      result.current.runAll('text');
      result.current.runAll('text');
    });
    await waitFor(() => {
      expect(result.current.results.get('c1')?.outcome).toBe('passed');
    });
    expect(
      backend.calls.filter((call) => call.path === '/workflows/wf-1/test-cases/run'),
    ).toHaveLength(1);
  });

  it('says a list or a run it could not read', async () => {
    anEditorBackend({
      answer: (_, path) =>
        path.startsWith('/workflows/wf-1/test-cases')
          ? Promise.reject(new Error('down'))
          : undefined,
    });
    const { result } = renderHook(() => useTestCases('wf-1'), { wrapper: providers() });
    act(() => {
      result.current.runAll('text');
    });
    await waitFor(() => {
      expect(result.current.runError?.messageKey).toBe('common.error.unexpected');
    });
    await waitFor(() => {
      expect(result.current.error?.messageKey).toBe('common.error.unexpected');
    });
    expect(result.current.running).toBe(false);
  });
});
