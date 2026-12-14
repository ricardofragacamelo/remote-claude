import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowDryRun, WorkflowOutlineInputsItem } from '@remote-claude/contracts';

import { ACTION_DRAG } from '@/features/workflow-flow';
import { ActionPalette } from '@/features/workflow-editor/components/ActionPalette';
import { DryRunPanel } from '@/features/workflow-editor/components/DryRunPanel';
import { EdgeConditionEditor } from '@/features/workflow-editor/components/EdgeConditionEditor';
import { SaveNotice } from '@/features/workflow-editor/components/SaveNotice';
import { useDryRun } from '@/features/workflow-editor/hooks/useDryRun';
import { useSaveWorkflow } from '@/features/workflow-editor/hooks/useSaveWorkflow';
import type { DryRunState } from '@/features/workflow-editor/hooks/useDryRun';
import { AppError } from '@/shared/api/errors';
import { providers, render, translator } from '../../../support/render';
import { anAction, anEditorBackend } from '../../../support/workflow-editor';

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
    run: vi.fn(),
    choose: vi.fn(),
    first: vi.fn(),
    ...more,
  };
}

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
    const onRun = vi.fn();
    render(
      <DryRunPanel
        inputs={[
          input('files', 'list', { example: 'a.md\n\n b.md ' }),
          input('count', 'number', { defaultValue: '3' }),
          input('dry', 'boolean', { example: 'true' }),
          input('note', 'text'),
          input('size', 'number'),
        ]}
        test={aTest()}
        onRun={onRun}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByLabelText('files')).toHaveValue('a.md\n\n b.md ');
    expect(screen.getByLabelText('count')).toHaveValue('3');

    fireEvent.change(screen.getByLabelText('note'), { target: { value: 'hello' } });
    fireEvent.change(screen.getByLabelText('files'), { target: { value: 'c.md' } });
    await user.click(screen.getByRole('button', { name: t('workflowEditor.test.run') }));

    expect(onRun).toHaveBeenCalledWith({ files: ['c.md'], count: 3, dry: true, note: 'hello' });
  });

  it('says why the test was refused, where the flow would fail, and where it ends', () => {
    const { rerender } = render(
      <DryRunPanel
        inputs={[]}
        test={aTest({ error: new AppError('INVALID_INPUT', 'common.error.invalidInput', 'trace') })}
        onRun={vi.fn()}
      />,
    );
    expect(screen.getByText(t('common.error.invalidInput'))).toBeVisible();
    rerender(
      <DryRunPanel
        inputs={[]}
        test={aTest({
          result: { ...PENDING, status: 'finished', pending: null, end: 'fail', reason: null },
        })}
        onRun={vi.fn()}
      />,
    );
    // A failure with no reason given still says the flow would fail.
    expect(screen.getByRole('status').textContent?.trim()).toBe(
      t('workflowEditor.test.failed', { reason: '' }).trim(),
    );
  });

  it('offers each branch where it stopped and "always the first", all off while one flies', async () => {
    const test = aTest({ result: PENDING });
    const { rerender } = render(<DryRunPanel inputs={[]} test={test} onRun={vi.fn()} />);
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

    rerender(<DryRunPanel inputs={[]} test={{ ...test, busy: true }} onRun={vi.fn()} />);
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

    result.current.run('steps: {}', {});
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

describe('the palette — plan 36, B-16, S-77', () => {
  it('carries the action in a drag, adds one first by keyboard, and leaves an unavailable one off', async () => {
    const onAdd = vi.fn();
    render(
      <ActionPalette
        actions={[
          anAction('notify', { node: 'notify' }),
          anAction('email.send', { node: 'nowhere', available: false, plan: null }),
        ]}
        steps={[]}
        onAdd={onAdd}
      />,
    );
    const user = userEvent.setup();
    const notify = screen.getByRole('button', { name: t('workflowAction.notify.label') });
    const data = { setData: vi.fn() };
    fireEvent.dragStart(notify, { dataTransfer: data });
    expect(data.setData).toHaveBeenCalledWith(ACTION_DRAG, 'notify');

    const unavailable = screen.getByRole('button', { name: t('workflowAction.emailSend.label') });
    expect(unavailable).toBeDisabled();
    expect(unavailable).toHaveAttribute(
      'title',
      t('workflowEditor.palette.unavailable', { plan: 0 }),
    );

    await user.click(notify);
    await user.click(screen.getByRole('button', { name: t('workflowEditor.palette.add') }));
    expect(onAdd).toHaveBeenCalledWith('notify', null);
    expect(screen.queryByRole('button', { name: t('workflowEditor.palette.add') })).toBeNull();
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
