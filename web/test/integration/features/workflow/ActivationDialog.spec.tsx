import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { ActivationDialog } from '@/features/workflow/components/ActivationDialog';
import {
  aDetail,
  anActivation,
  anIssue,
  aRefusal,
  aVersion,
  aWorkflowsBackend,
  inFlight,
  PLAIN_TEXT,
  SENSITIVE_TEXT,
} from '../../../support/workflow-definitions';
import type { WorkflowsState } from '../../../support/workflow-definitions';
import { render, translator } from '../../../support/render';

vi.mock('@/features/editor', async () => (await import('../../../support/editor-fake')).editorFake);

const t = translator('en');

/** The review of `wf-1`, against what the backend holds. */
function review(state: WorkflowsState, locale: 'en' | 'pt-BR' = 'en') {
  const backend = aWorkflowsBackend(state);
  const onClose = vi.fn();
  render(<ActivationDialog workflowId="wf-1" onClose={onClose} />, locale);
  return { backend, onClose, user: userEvent.setup() };
}

/** `wf-1` never activated, its latest version holding [text]. */
const firstVersion = (text: string): WorkflowsState => ({
  details: { 'wf-1': aDetail('wf-1', aVersion(1, text)) },
});

const confirmOf = (version: number) =>
  screen.getByRole('button', { name: t('workflow.activation.confirm', { version }) });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the activation of a version — plan 32, F7', () => {
  it('shows the whole text without an active version, the sensitive lines first, and activates — S-189', async () => {
    const { backend, onClose, user } = review(firstVersion(SENSITIVE_TEXT));

    expect(
      await screen.findByRole('dialog', { name: t('workflow.activation.title', { name: 'wf-1' }) }),
    ).toBeVisible();
    expect(await screen.findByLabelText(t('workflow.activation.text'))).toHaveTextContent(
      'permissions: auto',
    );
    const sensitive = screen.getByRole('region', { name: t('workflow.activation.sensitive') });
    const lines = [...sensitive.querySelectorAll('[data-kind]')].map((item) => [
      item.getAttribute('data-kind'),
      item.textContent,
    ]);
    const kind = (name: string) => t(`workflow.activationKind.${name}`);
    expect(lines).toEqual([
      ['session', `Line 5 ${kind('session')} action: session.start`],
      ['folder', `Line 6 ${kind('folder')} workspace: /srv/app`],
      ['engine', `Line 7 ${kind('engine')} engine: other`],
      ['autonomy', `Line 8 ${kind('autonomy')} permissions: auto`],
      ['allow', `Line 9 ${kind('allow')} allow:`],
      ['allow', `Line 10 ${kind('allow')} - kind: read`],
      ['notify', `Line 12 ${kind('notify')} action: notify`],
    ]);

    await user.click(confirmOf(1));
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(backend.bodies('post', '/workflows/wf-1/activation')).toEqual([
      { version: 1, contentHash: 'sha256:v1' },
    ]);
  });

  it('diffs the new version against the active one — S-189', async () => {
    review({
      details: {
        'wf-1': aDetail('wf-1', aVersion(2, SENSITIVE_TEXT), { active: anActivation(1) }),
      },
      versions: { 'wf-1@1': aVersion(1, PLAIN_TEXT) },
    });

    expect(await screen.findByLabelText(t('workflow.activation.activeSide'))).toHaveTextContent(
      'name: plain',
    );
    expect(screen.getByLabelText(t('workflow.activation.newSide'))).toHaveTextContent(
      'name: review',
    );
    expect(screen.queryByLabelText(t('workflow.activation.text'))).toBeNull();
    expect(confirmOf(2)).toBeEnabled();
  });

  it('says each grant once, a step closed until it is opened, and what has no limit — plan 36, S-163, S-165', async () => {
    const session = (name: string, grants: readonly string[]) => [
      `  ${name}:`,
      '    action: session.start',
      '    permissions: auto',
      '    allow:',
      ...grants.map((grant) => `      - ${grant}`),
    ];
    const { user } = review(
      firstVersion(
        [
          'name: review',
          'limits: { timeout: 1h }',
          'steps:',
          ...session('plan', [
            '{ kind: file.read, under: /srv/app }',
            '{ kind: shell, command: "npm test" }',
          ]),
          ...session('fix', [
            '{ kind: shell, command: "npm test" }',
            '{ kind: file.edit, under: /srv/app/src }',
            '{ kind: web.fetch, under: docs }',
            '{ kind: mystery }',
          ]),
          '  check:',
          '    action: verify',
          '    command: npm run build',
        ].join('\n'),
      ),
    );

    const sensitive = await screen.findByRole('region', {
      name: t('workflow.activation.sensitive'),
    });
    const groups = [...sensitive.querySelectorAll('dl > div')].map((group) => [
      group.querySelector('dt')?.textContent,
      [...group.querySelectorAll('code')].map((scope) => scope.textContent),
    ]);
    expect(groups).toEqual([
      [t('workflow.activation.runs'), ['npm run build']],
      [t('workflow.activation.shell'), ['npm test']],
      [t('workflow.activation.edits'), ['/srv/app/src']],
      [t('workflow.activation.reads'), ['/srv/app']],
      [
        t('workflow.activation.others'),
        [`${t('sessions.kind.webFetch')}: docs`, '- { kind: mystery }'],
      ],
    ]);

    const step = within(sensitive).getByText('fix').closest('details');
    expect(step).not.toHaveAttribute('open');
    expect(step).toHaveTextContent(t('workflow.activation.grants', { amount: 4 }));
    await user.click(within(sensitive).getByText('fix'));
    expect(step).toHaveAttribute('open');

    expect(within(sensitive).getByText(t('workflow.activation.noCostLimit'))).toBeVisible();
    expect(within(sensitive).queryByText(t('workflow.activation.noTimeLimit'))).toBeNull();
  });

  it('names the lines written outside any step — plan 36, S-164', async () => {
    review(firstVersion('name: review\nengine: other\nsteps:\n  wait:\n    action: wait'));

    expect(await screen.findByText(t('workflow.activation.wholeWorkflow'))).toBeVisible();
  });

  it('says when nothing in the text hands anything out — S-189', async () => {
    review(firstVersion(PLAIN_TEXT));

    expect(await screen.findByText(t('workflow.activation.nothingSensitive'))).toBeVisible();
  });

  it('never offers to activate an invalid version, and says why — S-190', async () => {
    const errors = [
      anIssue({ messageKey: 'workflow.error.missingField', params: { field: 'steps' } }),
      anIssue({ path: '', line: null, messageKey: 'workflow.error.invalidShape' }),
    ];
    const { onClose, user } = review({
      details: { 'wf-1': aDetail('wf-1', aVersion(1, 'name: x', { valid: false, errors })) },
    });

    const reasons = await screen.findByRole('region', { name: t('workflow.activation.invalid') });
    expect(
      within(reasons)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      `${t('workflow.activation.line', { line: 3 })} ${t('workflow.error.missingField', { field: 'steps' })}`,
      t('workflow.error.invalidShape'),
    ]);
    expect(
      screen.queryByRole('button', { name: t('workflow.activation.confirm', { version: 1 }) }),
    ).toBeNull();

    await user.click(screen.getByRole('button', { name: t('workflow.activation.close') }));
    expect(onClose).toHaveBeenCalled();
  });

  it('says it is reading while the version is on its way, and offers nothing yet', async () => {
    const backend = aWorkflowsBackend();
    backend.answer('get', '/workflows/wf-1', inFlight());
    render(<ActivationDialog workflowId="wf-1" onClose={vi.fn()} />);

    expect(await screen.findByLabelText(t('workflow.activation.loading'))).toBeVisible();
    expect(screen.getByRole('button', { name: t('workflow.activation.close') })).toBeVisible();
  });

  it('says what failed when the workflow could not be read', async () => {
    review({});

    expect(await screen.findByText(t('workflow.error.notFound'))).toBeVisible();
  });

  it('holds the activation while it is sent', async () => {
    const { backend, user } = review(firstVersion(PLAIN_TEXT));
    backend.answer('post', '/workflows/wf-1/activation', inFlight());
    await screen.findByLabelText(t('workflow.activation.text'));

    await user.click(confirmOf(1));
    await waitFor(() => {
      expect(confirmOf(1)).toBeDisabled();
    });
  });

  it('says what the server refused, and stays open', async () => {
    const { backend, onClose, user } = review(firstVersion(PLAIN_TEXT));
    backend.answer('post', '/workflows/wf-1/activation', () =>
      Promise.reject(aRefusal('WORKFLOW_STALE', 'workflow.error.activationStale', { version: 1 })),
    );
    await screen.findByLabelText(t('workflow.activation.text'));

    await user.click(confirmOf(1));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflow.error.activationStale', { version: 1 }),
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('speaks Portuguese, and passes axe — S-194', async () => {
    const pt = translator('pt-BR');
    review(firstVersion(SENSITIVE_TEXT), 'pt-BR');

    expect(
      await screen.findByRole('dialog', {
        name: pt('workflow.activation.title', { name: 'wf-1' }),
      }),
    ).toBeVisible();
    expect(await screen.findByText(pt('workflow.activation.sensitive'))).toBeVisible();
    expect(screen.getByRole('button', { name: pt('workflow.activation.cancel') })).toBeVisible();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
