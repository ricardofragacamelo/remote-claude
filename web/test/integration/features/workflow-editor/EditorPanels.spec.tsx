import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowDryRun, WorkflowOutlineInputsItem } from '@remote-claude/contracts';

import { ACTION_DRAG } from '@/features/workflow-flow';
import { ActionPalette } from '@/features/workflow-editor/components/ActionPalette';
import { DryRunPanel } from '@/features/workflow-editor/components/DryRunPanel';
import { EdgeConditionEditor } from '@/features/workflow-editor/components/EdgeConditionEditor';
import { ResumeBanner } from '@/features/workflow-editor/components/ResumeBanner';
import { SaveNotice } from '@/features/workflow-editor/components/SaveNotice';
import { WorkflowEditor } from '@/features/workflow-editor';
import { setCanvasLoader } from '@/features/workflow-flow';
import { useDryRun } from '@/features/workflow-editor/hooks/useDryRun';
import { useSaveWorkflow } from '@/features/workflow-editor/hooks/useSaveWorkflow';
import type { DryRunState } from '@/features/workflow-editor/hooks/useDryRun';
import type { TestCases } from '@/features/workflow-editor/hooks/useTestCases';
import type { TestSetup } from '@/features/workflow-editor/hooks/useTestSetup';
import { AppError } from '@/shared/api/errors';
import { providers, render, translator } from '../../../support/render';
import { aDetail, aVersion } from '../../../support/workflow-definitions';
import { anAction, anEditedWorkflow, anEditorBackend } from '../../../support/workflow-editor';

const t = translator('en');

function input(
  name: string,
  type: WorkflowOutlineInputsItem['type'],
  more: Partial<WorkflowOutlineInputsItem> = {},
): WorkflowOutlineInputsItem {
  return {
    name,
    type,
    label: name,
    defaultValue: null,
    options: [],
    mandatory: false,
    example: null,
    ...more,
  };
}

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

/** The start and the failures of a test: the first step, nothing failing. */
function aSetup(more: Partial<TestSetup> = {}): TestSetup {
  return { from: null, failures: [], begin: vi.fn(), toggle: vi.fn(), load: vi.fn(), ...more };
}

/** The test cases of a workflow with none. */
function noCases(more: Partial<TestCases> = {}): TestCases {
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

/** What every panel of a test takes besides its inputs and its test. */
const PANEL = { steps: ['pick', 'fix'], setup: aSetup(), cases: noCases(), text: 'steps: {}' };

const PENDING: WorkflowDryRun = {
  status: 'pending',
  path: [],
  pending: {
    key: 'pick/-/1',
    step: 'pick',
    options: [
      { branch: 0, to: 'fix', condition: 'a = 1' },
      { branch: 1, to: '$end', condition: null },
    ],
  },
  end: null,
  reason: null,
  edges: [],
  batches: [],
};

describe('the form of a test — plan 36, B-21', () => {
  it('reads each input as its type: a list by lines, a number, a flag, a text — empty ones left out', async () => {
    const test = aTest();
    render(
      <DryRunPanel
        inputs={[
          input('files', 'list', { example: 'a.md\n\n b.md ' }),
          input('count', 'number', { defaultValue: '3' }),
          input('dry', 'boolean', { example: 'true' }),
          input('note', 'text'),
          input('size', 'number'),
        ]}
        test={test}
        {...PANEL}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByLabelText('files')).toHaveValue('a.md\n\n b.md ');
    expect(screen.getByLabelText('count')).toHaveValue('3');

    fireEvent.change(screen.getByLabelText('note'), { target: { value: 'hello' } });
    fireEvent.change(screen.getByLabelText('files'), { target: { value: 'c.md' } });
    await user.click(screen.getByRole('button', { name: t('workflowEditor.test.run') }));

    expect(test.run).toHaveBeenCalledWith('steps: {}', {
      inputs: { files: ['c.md'], count: 3, dry: true, note: 'hello' },
      from: null,
      failures: [],
    });
  });

  it('says why the test was refused, where the flow would fail, and where it ends', () => {
    const { rerender } = render(
      <DryRunPanel
        inputs={[]}
        test={aTest({ error: new AppError('INVALID_INPUT', 'common.error.invalidInput', 'trace') })}
        {...PANEL}
      />,
    );
    expect(screen.getByText(t('common.error.invalidInput'))).toBeVisible();
    rerender(
      <DryRunPanel
        inputs={[]}
        test={aTest({
          result: { ...PENDING, status: 'finished', pending: null, end: 'fail', reason: null },
        })}
        {...PANEL}
      />,
    );
    // A failure with no reason given still says the flow would fail.
    expect(screen.getByRole('status').textContent?.trim()).toBe(
      t('workflowEditor.test.failed', { reason: '' }).trim(),
    );
  });

  it('offers each branch where it stopped and "always the first", all off while one flies', async () => {
    const test = aTest({ result: PENDING });
    const { rerender } = render(<DryRunPanel inputs={[]} test={test} {...PANEL} />);
    const user = userEvent.setup();
    const stop = screen.getByRole('region', { name: t('workflowEditor.test.choose') });

    await user.click(
      within(stop).getByRole('button', {
        name: t('workflowEditor.test.otherwise', { to: '$end' }),
      }),
    );
    await user.click(within(stop).getByRole('button', { name: t('workflowEditor.test.first') }));
    expect(test.choose).toHaveBeenCalledWith({ key: 'pick/-/1', branch: 1 });
    expect(test.first).toHaveBeenCalledTimes(1);

    rerender(<DryRunPanel inputs={[]} test={{ ...test, busy: true }} {...PANEL} />);
    for (const each of within(stop).getAllByRole('button')) {
      expect(each).toBeDisabled();
    }
    expect(screen.getByRole('button', { name: t('workflowEditor.test.run') })).toBeDisabled();
  });
});

describe('the test of a text, before it ran — plan 36, B-21', () => {
  it('chooses nothing and goes nowhere until a first test ran, and says an unknown failure', async () => {
    const backend = anEditorBackend({
      answer: (_, path) =>
        path === '/workflows/wf-1/dry-run' ? Promise.reject(new Error('socket closed')) : undefined,
    });
    const { result } = renderHook(() => useDryRun('wf-1'), { wrapper: providers() });
    result.current.choose({ key: 'a', branch: 0 });
    result.current.first();
    expect(backend.calls.filter((call) => call.path === '/workflows/wf-1/dry-run')).toEqual([]);

    result.current.run('steps: {}', { inputs: {}, from: null, failures: [] });
    await waitFor(() => {
      expect(result.current.error?.messageKey).toBe('common.error.unexpected');
    });
    expect(result.current.busy).toBe(false);
  });
});

describe('the condition of a branch — plan 36, B-16, S-78', () => {
  it('adds a comparison, joins by any, negates, and saves the `when` it says', async () => {
    const onSave = vi.fn();
    render(<EdgeConditionEditor to="fix" when={{ a: { equals: 1 } }} onSave={onSave} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: t('workflowEditor.condition.add') }));
    const [, second] = screen.getAllByLabelText(t('workflowEditor.condition.path'));
    fireEvent.change(second as HTMLElement, { target: { value: 'b' } });
    const [, operator] = screen.getAllByLabelText(t('workflowEditor.condition.operator'));
    await user.selectOptions(operator as HTMLElement, 'exists');
    await user.click(screen.getByLabelText(t('workflowEditor.condition.any')));
    await user.click(screen.getByLabelText(t('workflowEditor.condition.not')));
    await user.click(screen.getByLabelText(t('workflowEditor.condition.all')));
    await user.click(screen.getByLabelText(t('workflowEditor.condition.any')));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.condition.save') }));

    expect(onSave).toHaveBeenCalledWith({
      not: { any: [{ a: { equals: 1 } }, { b: { exists: true } }] },
    });
  });
});

describe('the palette — plan 36, B-16; plan 39, B-12', () => {
  const ACTIONS = [
    anAction('notify', { node: 'notify', helpKey: 'workflowAction.notify.help' }),
    anAction('decision.request', { node: 'human', helpKey: 'workflowAction.decisionRequest.help' }),
    anAction('session.start', { node: 'session', helpKey: 'workflowAction.sessionStart.help' }),
    anAction('email.send', { node: 'notify', available: false, plan: 37 }),
  ];
  const item = (label: string) => screen.getByRole('button', { name: new RegExp(`^${t(label)}`) });

  function palette(more: Partial<Parameters<typeof ActionPalette>[0]> = {}) {
    const onAdd = vi.fn();
    const onFold = vi.fn();
    const view = render(
      <ActionPalette
        actions={ACTIONS}
        after={null}
        onAdd={onAdd}
        folded={false}
        onFold={onFold}
        {...more}
      />,
    );
    return { onAdd, onFold, user: userEvent.setup(), ...view };
  }

  it('offers each action in its group, with what it does — S-53', () => {
    palette();
    const agent = screen.getByRole('group', { name: t('workflowEditor.palette.groupAgent') });
    expect(within(agent).getByRole('button', { name: /^Open a session/ })).toBeVisible();
    const people = screen.getByRole('group', { name: t('workflowEditor.palette.groupHuman') });
    expect(people).toHaveTextContent(t('workflowAction.decisionRequest.help'));
  });

  it('carries the action in a drag, and adds it on a click, saying where it goes — S-56', async () => {
    const { onAdd, user, rerender } = palette();
    expect(screen.getByText(t('workflowEditor.palette.atEnd'))).toBeVisible();
    const data = { setData: vi.fn() };
    fireEvent.dragStart(item('workflowAction.notify.label'), { dataTransfer: data });
    expect(data.setData).toHaveBeenCalledWith(ACTION_DRAG, 'notify');

    await user.click(item('workflowAction.notify.label'));
    expect(onAdd).toHaveBeenCalledWith(ACTIONS[0]);
    rerender(
      <ActionPalette
        actions={ACTIONS}
        after="review"
        onAdd={onAdd}
        folded={false}
        onFold={vi.fn()}
      />,
    );
    expect(
      screen.getByText(t('workflowEditor.palette.afterStep', { step: 'review' })),
    ).toBeVisible();
  });

  it('searches by name and by what it does, ignoring accents and case, and says when nothing — S-54', async () => {
    const { user } = palette();
    const search = screen.getByRole('searchbox', { name: t('workflowEditor.palette.search') });
    // Accent and case aside, the name and what it does both count.
    await user.type(search, 'DÉCISION');
    expect(screen.getByRole('button', { name: /^Ask a decision/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Send a notice/ })).toBeNull();
    await user.clear(search);
    await user.type(search, 'phone');
    expect(screen.getByRole('button', { name: /^Send a notice/ })).toBeVisible();
    await user.clear(search);
    await user.type(search, 'nothing at all here');
    expect(screen.getByText(t('workflowEditor.palette.nothing'))).toBeVisible();
  });

  it('puts the focus in the search with N, but N in a field types — S-55', async () => {
    const { user } = palette();
    const search = screen.getByRole('searchbox', { name: t('workflowEditor.palette.search') });
    await user.keyboard('n');
    expect(search).toHaveFocus();
    expect(search).toHaveValue('');
    await user.keyboard('n');
    expect(search).toHaveValue('n');
  });

  it('keeps what is not run here folded, off, with its plan — S-58', async () => {
    const { user } = palette();
    await user.click(screen.getByText(t('workflowEditor.palette.notHere', { count: 1 })));
    const email = item('workflowAction.emailSend.label');
    expect(email).toBeDisabled();
    expect(email).toHaveAttribute('title', t('workflowEditor.palette.unavailable', { plan: 37 }));
  });

  it('offers nothing to add while the text is not ready', () => {
    palette({ ready: false });
    expect(item('workflowAction.notify.label')).toBeDisabled();
    expect(item('workflowAction.notify.label')).toHaveAttribute('draggable', 'false');
  });

  it('folds to a strip of icons that still drag, and unfolds — S-59', async () => {
    const { onFold, user } = palette({ folded: true });
    expect(screen.queryByRole('searchbox')).toBeNull();
    const notify = screen.getByRole('button', { name: t('workflowAction.notify.label') });
    const data = { setData: vi.fn() };
    fireEvent.dragStart(notify, { dataTransfer: data });
    expect(data.setData).toHaveBeenCalledWith(ACTION_DRAG, 'notify');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.palette.unfold') }));
    expect(onFold).toHaveBeenCalledOnce();
  });
});

describe('what saving says — plan 36, B-18', () => {
  it('says a newer version saved elsewhere before anything, and opens it', async () => {
    const onOpenNewer = vi.fn();
    const { rerender } = render(
      <SaveNotice state={{ kind: 'saved', version: 4 }} newer onOpenNewer={onOpenNewer} />,
    );
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: t('workflowEditor.save.openNewer') }));
    expect(onOpenNewer).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent(t('workflowEditor.save.newer'));

    rerender(<SaveNotice state={{ kind: 'idle' }} newer={false} onOpenNewer={onOpenNewer} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('saving, by the hook — plan 36, B-18', () => {
  it('overwrites over the version read when no conflict is open, and says a copy that failed', async () => {
    const backend = anEditorBackend({
      answer: (verb, path) => {
        if (verb === 'put') {
          return Promise.reject(new Error('socket closed'));
        }
        return verb === 'post' && path === '/workflows'
          ? Promise.reject(new Error('socket closed'))
          : undefined;
      },
    });
    const { result } = renderHook(() => useSaveWorkflow('wf-1', 3), { wrapper: providers() });

    await act(async () => {
      await result.current.overwrite('steps: {}');
    });
    expect(backend.calls.find((call) => call.verb === 'put')?.path).toBe('/workflows/wf-1');
    expect(result.current.state).toMatchObject({
      kind: 'failed',
      error: { messageKey: 'common.error.unexpected' },
    });

    let copied: string | null = 'unset';
    await act(async () => {
      copied = await result.current.copy('steps: {}');
    });
    expect(copied).toBeNull();
    expect(result.current.state.kind).toBe('failed');
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.state.kind).toBe('idle');
  });
});

describe('editing to resume a run — plan 36, B-25', () => {
  const resuming = { runId: 'run-1', version: 2, step: 'review' };

  function banner(latest: number, valid: boolean, dirty = false) {
    const onResume = vi.fn();
    const onGiveUp = vi.fn();
    render(
      <ResumeBanner
        resuming={resuming}
        workflow={aDetail('wf-1', aVersion(latest, 'steps: {}', { valid }))}
        dirty={dirty}
        onResume={onResume}
        onGiveUp={onGiveUp}
      />,
    );
    return { onResume, onGiveUp, user: userEvent.setup() };
  }

  it('asks to save the fix first, with the version of the run unchanged or the text not saved', () => {
    banner(2, true);
    expect(screen.getByRole('status')).toHaveTextContent(t('workflowEditor.resume.save'));
    expect(screen.queryByRole('button', { name: t('workflowEditor.resume.back') })).toBeNull();
  });

  it('goes back to resume in the version saved and valid — S-127', async () => {
    const { onResume, user } = banner(3, true);
    expect(
      screen.getByRole('region', { name: t('workflowEditor.resume.title') }),
    ).toHaveTextContent(t('workflowEditor.resume.banner', { step: 'review', version: 2 }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.resume.back') }));
    expect(onResume).toHaveBeenCalledWith(3);
  });

  it('says a version with errors cannot resume the run, and gives up on asking — S-129, S-128', async () => {
    const { onGiveUp, user } = banner(3, false);
    expect(screen.getByRole('alert')).toHaveTextContent(
      t('workflowEditor.resume.invalid', { version: 3 }),
    );
    expect(screen.queryByRole('button', { name: t('workflowEditor.resume.back') })).toBeNull();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.resume.giveUp') }));
    expect(onGiveUp).toHaveBeenCalledTimes(1);
  });

  it('keeps the save first while the text has changes not saved', () => {
    banner(3, true, true);
    expect(screen.getByRole('status')).toHaveTextContent(t('workflowEditor.resume.save'));
  });

  it('shows the banner in the editor, going back by "back" when nothing else is given', async () => {
    setCanvasLoader(() => Promise.resolve(() => <div />));
    anEditorBackend({ details: { 'wf-1': anEditedWorkflow() } });
    const onBack = vi.fn();
    render(<WorkflowEditor workflowId="wf-1" onBack={onBack} resuming={resuming} />);
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: t('workflowEditor.resume.giveUp') }));
    expect(onBack).toHaveBeenCalledTimes(1);
    setCanvasLoader();
  });
});
