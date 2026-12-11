import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { WorkflowOutlineInputsItem } from '@remote-claude/contracts';

import { ManualRunDialog } from '@/features/workflow/components/ManualRunDialog';
import {
  anInput,
  aRefusal,
  aWorkflowsBackend,
  FOLDER,
  inFlight,
} from '../../../support/workflow-definitions';
import { render, translator } from '../../../support/render';

const t = translator('en');

const ROUTE = '/workflows/wf-1/runs';

/** One input of each type the form draws (S-195). */
const INPUTS = [
  anInput('topic', 'text', { mandatory: true, example: 'flaky tests' }),
  anInput('count', 'number', { defaultValue: '3' }),
  anInput('dry', 'boolean'),
  anInput('mode', 'enum', { options: ['fast', 'slow'] }),
  anInput('files', 'list'),
  anInput('target', 'path', { label: 'Target folder' }),
];

/** The form of a run of `review`, drawn from [inputs]. */
function open(
  inputs: readonly WorkflowOutlineInputsItem[] = INPUTS,
  locale: 'en' | 'pt-BR' = 'en',
) {
  const backend = aWorkflowsBackend();
  const onStarted = vi.fn();
  const onClose = vi.fn();
  render(
    <ManualRunDialog
      workflowId="wf-1"
      name="review"
      inputs={inputs}
      onStarted={onStarted}
      onClose={onClose}
    />,
    locale,
  );
  return { backend, onStarted, onClose, user: userEvent.setup() };
}

const field = (name: string) =>
  screen.getByLabelText(name, { exact: false, selector: 'input,select,textarea' });
const run = () => screen.getByRole('button', { name: t('workflow.run.confirm') });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a run by hand — plan 32, F7', () => {
  it('draws a field of each type with its default and example, and sends them typed — S-195', async () => {
    const { backend, onStarted, user } = open();

    expect(screen.getByText(t('workflow.run.required', { label: 'topic' }))).toBeVisible();
    expect(screen.getByText(t('workflow.run.example', { example: 'flaky tests' }))).toBeVisible();
    expect(field('count')).toHaveValue(3);
    expect(
      within(field('dry'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([t('workflow.run.choose'), t('workflow.run.yes'), t('workflow.run.no')]);

    await user.type(field('topic'), 'flaky');
    await user.clear(field('count'));
    await user.type(field('count'), '5');
    await user.selectOptions(field('dry'), 'false');
    await user.selectOptions(field('mode'), 'slow');
    await user.type(field('files'), 'a.ts{Enter}  {Enter}b.ts');
    const folder = screen.getByRole('combobox', { name: 'Target folder' });
    await within(folder).findByRole('option', { name: FOLDER });
    await user.selectOptions(folder, FOLDER);
    await user.click(run());

    await waitFor(() => {
      expect(onStarted).toHaveBeenCalledWith('run-9');
    });
    expect(backend.bodies('post', ROUTE)).toEqual([
      {
        inputs: {
          topic: 'flaky',
          count: 5,
          dry: false,
          mode: 'slow',
          files: ['a.ts', 'b.ts'],
          target: FOLDER,
        },
      },
    ]);
  });

  it('leaves out what was left empty, for its default — S-195', async () => {
    const { backend, user } = open();

    await user.selectOptions(field('dry'), 'true');
    await user.selectOptions(field('dry'), '');
    const folder = screen.getByRole('combobox', { name: 'Target folder' });
    await within(folder).findByRole('option', { name: FOLDER });
    await user.selectOptions(folder, FOLDER);
    await user.selectOptions(folder, '');
    await user.click(run());

    await waitFor(() => {
      expect(backend.bodies('post', ROUTE)).toEqual([{ inputs: { count: 3 } }]);
    });
  });

  it('marks each field the backend refused, with why — S-196', async () => {
    const { backend, onStarted, user } = open();
    backend.answer('post', ROUTE, () =>
      Promise.reject(
        aRefusal('VALIDATION_FAILED', 'workflow.error.inputsInvalid', {}, [
          { field: 'topic', rule: 'required' },
          { field: 'count', rule: 'type' },
          { field: 'mode', rule: 'unknown' },
          { field: 'target', rule: 'required' },
          { field: 'files', rule: 'maxItems' },
        ]),
      ),
    );
    await user.click(run());

    await waitFor(() => {
      expect(field('topic')).toHaveAttribute('aria-invalid', 'true');
    });
    expect(field('topic')).toHaveAccessibleDescription(t('workflow.runRule.required'));
    expect(field('count')).toHaveAccessibleDescription(t('workflow.runRule.type'));
    expect(field('mode')).toHaveAccessibleDescription(t('workflow.runRule.unknown'));
    // More items than a run takes says so in its own words (plan 34, S-23).
    expect(field('files')).toHaveAccessibleDescription(t('workflow.runRule.maxItems'));
    expect(field('dry')).toHaveAttribute('aria-invalid', 'false');
    expect(screen.getAllByRole('alert')).toHaveLength(5);
    expect(screen.queryByText(t('workflow.error.inputsInvalid'))).toBeNull();
    expect(onStarted).not.toHaveBeenCalled();
  });

  it('says a refusal of no field in words, holds the run while it is sent, and cancels', async () => {
    const { backend, onClose, user } = open([]);
    expect(screen.getByText(t('workflow.run.noInputs'))).toBeVisible();
    backend.answer('post', ROUTE, () =>
      Promise.reject(aRefusal('WORKFLOW_NOT_ACTIVE', 'workflow.error.notActive')),
    );
    await user.click(run());
    expect(await screen.findByRole('alert')).toHaveTextContent(t('workflow.error.notActive'));

    backend.answer('post', ROUTE, inFlight());
    await user.click(run());
    await waitFor(() => {
      expect(run()).toBeDisabled();
    });
    await user.click(screen.getByRole('button', { name: t('workflow.run.cancel') }));
    expect(onClose).toHaveBeenCalled();
  });

  it('says, translated, that the run waits in the queue while the workflows are paused — S-228', async () => {
    const { backend, onStarted, onClose, user } = open([]);
    backend.answer('post', ROUTE, () => Promise.resolve({ runId: null, held: true }));
    await user.click(run());

    expect(await screen.findByRole('status')).toHaveTextContent(t('workflow.run.held'));
    expect(run()).toBeDisabled();
    expect(onStarted).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: t('workflow.run.close') }));
    expect(onClose).toHaveBeenCalled();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('speaks Portuguese, and passes axe — S-194', async () => {
    const pt = translator('pt-BR');
    open(INPUTS, 'pt-BR');

    expect(
      screen.getByRole('dialog', { name: pt('workflow.run.title', { name: 'review' }) }),
    ).toBeVisible();
    expect(screen.getByText(pt('workflow.run.required', { label: 'topic' }))).toBeVisible();
    await screen.findByRole('option', { name: FOLDER });
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
