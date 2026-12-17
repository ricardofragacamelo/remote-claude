import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { DescribeWorkflow, ListActivationReview } from '@/features/workflow-editor';
import { useReviewsStore } from '@/features/workflow-editor/store/reviews.store';
import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { ActivationDialog } from '@/features/workflow/components/ActivationDialog';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { DEFAULTS, MODELS } from '../../../support/claude-settings';
import { anEngineList } from '../../../support/engines';
import { render, translator } from '../../../support/render';
import { aBuilderTurn, aConversation } from '../../../support/workflow-builder';
import { aDetail, aVersion, PLAIN_TEXT } from '../../../support/workflow-definitions';
import { aGraph, aNode } from '../../../support/workflow-graph';

vi.mock('@/features/editor', async () => (await import('../../../support/editor-fake')).editorFake);

const t = translator('en');
const PROPOSED = 'format: remote-claude/workflow@1\nname: new\n';

function Canvas({ label }: WorkflowGraphViewProps): React.JSX.Element {
  return <div role="group" aria-label={label} />;
}

type Reply = WorkflowBuilderConversation | AppError;

/** What the assistant answers: each opening, each request — the last one again and again. */
interface Script {
  opens?: Reply[];
  turns?: Reply[];
  creates?: (AppError | null)[];
  bind?: AppError | null;
}

function backend(script: Script = {}) {
  const calls: [string, string, unknown][] = [];
  const next = <T,>(queue: T[] | undefined, fallback: T): T =>
    (queue !== undefined && queue.length > 1 ? queue.shift() : queue?.[0]) ?? fallback;
  const answer = (reply: unknown): never =>
    (reply instanceof AppError ? Promise.reject(reply) : Promise.resolve(reply)) as never;
  vi.spyOn(api, 'get').mockImplementation((path: string) => {
    const fixed: Record<string, unknown> = {
      '/engines': anEngineList(),
      '/workspaces/open-folders': { folders: [{ path: '/srv/app' }] },
      '/workspaces/recent': { folders: [] },
      '/workflows/wf-1': aDetail('wf-1', aVersion(1, PLAIN_TEXT)),
    };
    if (path.includes('/models')) return answer({ models: MODELS });
    if (path.includes('/defaults')) return answer(DEFAULTS);
    return answer(fixed[path] ?? { folders: [] });
  });
  vi.spyOn(api, 'post').mockImplementation((path: string, body: unknown) => {
    calls.push(['post', path, body]);
    if (path === '/workflows') {
      return answer(next(script.creates, null) ?? aDetail('wf-9', aVersion(1, PROPOSED)));
    }
    return answer(
      path.endsWith('/turns')
        ? next(script.turns, aConversation())
        : next(script.opens, aConversation()),
    );
  });
  vi.spyOn(api, 'patch').mockImplementation((path: string, body: unknown) => {
    calls.push(['patch', path, body]);
    return answer(script.bind ?? aConversation());
  });
  const ended = vi.spyOn(api, 'delete').mockResolvedValue(undefined);
  setCanvasLoader(() => Promise.resolve(Canvas));
  return { calls, ended, user: userEvent.setup() };
}

afterEach(() => {
  setCanvasLoader();
  useReviewsStore.setState({ byVersion: new Map() });
  vi.restoreAllMocks();
  localStorage.clear();
});

const folder = () => screen.findByRole('combobox', { name: t('workflowEditor.builder.folder') });
/** Chooses the folder once the ones that can be chosen are read. */
async function chooseFolder(): Promise<void> {
  await within(await folder()).findByRole('option', { name: '/srv/app' });
  await userEvent.selectOptions(await folder(), '/srv/app');
}

const button = (key: string, params: Record<string, unknown> = {}) =>
  screen.getByRole('button', { name: t(key, params) });

describe('the review of an activation from the list — plan 41, B-13, D-16', () => {
  const reviewed = (id: string, findings: object[] = [], more: object = {}) =>
    aConversation({
      purpose: 'review',
      turns: [aBuilderTurn({ id, intent: 'review', findings: findings as never, ...more })],
    });
  const risk = { severity: 'high', step: 'each', text: 'no ceiling' };

  function dialog(script: Script) {
    const served = backend(script);
    const onSee = vi.fn();
    const onClose = vi.fn();
    const view = render(
      <ActivationDialog
        workflowId="wf-1"
        onClose={onClose}
        review={(about) => <ListActivationReview about={about} onSee={onSee} />}
      />,
    );
    return { ...served, ...view, onSee, onClose };
  }

  it('asks the folder, shows the risks and leads to the step; closing ends the conversation — S-95, S-96', async () => {
    const { calls, ended, user, onSee, unmount, container } = dialog({
      turns: [reviewed('r1', [risk])],
    });
    expect(await folder()).toBeVisible();
    expect(button('workflowEditor.review.ask')).toBeDisabled();
    await chooseFolder();
    await user.click(button('workflowEditor.review.ask'));

    await user.click(
      await screen.findByRole('button', {
        name: t('workflowEditor.findings.seeStep', { step: 'each' }),
      }),
    );
    expect(onSee).toHaveBeenCalledWith('each');
    expect(calls.map(([, path, body]) => [path, body])).toEqual([
      [
        '/workflow-builder/conversations',
        {
          workflowId: 'wf-1',
          workspace: '/srv/app',
          engine: null,
          model: null,
          effort: null,
          locale: 'en',
          purpose: 'review',
        },
      ],
      [
        '/workflow-builder/conversations/c1/turns',
        { prompt: t('workflowEditor.ask.reviewPrompt'), intent: 'review', yaml: PLAIN_TEXT },
      ],
    ]);
    expect(await axe(container)).toHaveNoViolations();
    unmount();
    expect(ended).toHaveBeenCalledWith('/workflow-builder/conversations/c1');
  });

  it('never stands in the way: the version is turned on with risks found — S-75', async () => {
    const { calls, user } = dialog({ turns: [reviewed('r1', [risk])] });
    await chooseFolder();
    await user.click(button('workflowEditor.review.ask'));
    await screen.findByText('no ceiling');
    await user.click(button('workflow.activation.confirm', { version: 1 }));
    expect(calls.at(-1)?.[1]).toBe('/workflows/wf-1/activation');
  });

  it('shows what was found when opened again, and asks once more only when told — S-76', async () => {
    const first = dialog({ turns: [reviewed('r1', [risk])] });
    await chooseFolder();
    await first.user.click(button('workflowEditor.review.ask'));
    await screen.findByText('no ceiling');
    first.unmount();
    vi.restoreAllMocks();

    const second = dialog({
      opens: [reviewed('old', [risk])],
      turns: [reviewed('r2', [], { reply: null })],
    });
    expect(await screen.findByText('no ceiling')).toBeVisible();
    expect(second.calls).toEqual([]);
    await second.user.click(button('workflowEditor.review.again'));
    expect(await screen.findByText(t('workflowEditor.findings.none'))).toBeVisible();
    expect(screen.queryByText('no ceiling')).toBeNull();
  });

  it('says why it did not come, whatever failed, and asks again — S-77', async () => {
    const full = new AppError('SESSION_LIMIT_REACHED', 'session.error.limitReached', 't');
    const failure = { code: 'X', messageKey: 'workflow.builder.limitReached', params: {} };
    const { user } = dialog({
      opens: [full, aConversation()],
      turns: [
        aConversation({
          turns: [aBuilderTurn({ id: 'x', status: 'failed', reply: null, failure })],
        }),
        aConversation({
          state: 'ended',
          endedReason: 'failed',
          turns: [aBuilderTurn({ id: 'x2' })],
        }),
      ],
    });
    await chooseFolder();
    await user.click(button('workflowEditor.review.ask'));
    expect(await screen.findByRole('alert')).not.toHaveTextContent('session.error');
    await user.click(button('workflowEditor.review.ask'));
    expect(await screen.findByRole('alert')).toHaveTextContent('reached a limit of its account');
    await user.click(button('workflowEditor.review.ask'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(t('workflow.error.builderEnded'));
    });
    expect(button('workflow.activation.confirm', { version: 1 })).toBeEnabled();
  });

  it('waits for nothing once closed before the answer — S-95', async () => {
    const { user, unmount } = dialog({ turns: [aConversation({ state: 'thinking' })] });
    await chooseFolder();
    await user.click(button('workflowEditor.review.ask'));
    expect(await screen.findByText(/reviewing this version/)).toBeVisible();
    unmount();
    expect(useReviewsStore.getState().byVersion.size).toBe(0);
  });
});

describe('describing a new workflow — plan 41, B-12', () => {
  const proposal = (valid = true) => ({
    yaml: PROPOSED,
    valid,
    errors: valid
      ? []
      : [{ path: '', line: null, column: null, messageKey: 'workflow.error.notYaml', params: {} }],
    rounds: 0,
    graph: valid ? aGraph([aNode('a', 'notify')], []) : null,
  });
  const creating = (more: Partial<WorkflowBuilderConversation> = {}) =>
    aConversation({ workflowId: null, purpose: 'create', ...more });
  const written = (valid = true) =>
    creating({ turns: [aBuilderTurn({ proposal: proposal(valid) })] });

  function describing(script: Script) {
    const served = backend(script);
    const onCreated = vi.fn();
    const onClose = vi.fn();
    const view = render(<DescribeWorkflow onCreated={onCreated} onClose={onClose} />);
    return { ...served, ...view, onCreated, onClose };
  }
  const wish = () => screen.getByRole('textbox', { name: t('workflowEditor.create.wish') });

  async function asked(user: ReturnType<typeof userEvent.setup>): Promise<void> {
    await user.type(wish(), ' tell me when the tests fail ');
    await chooseFolder();
    await user.click(button('workflowEditor.create.ask'));
    await screen.findByRole('region', { name: t('workflowEditor.builder.title') });
  }

  it('asks what is wanted and where, and keeps the way off until both — S-72', async () => {
    const { user } = describing({});
    const ask = () => button('workflowEditor.create.ask');
    expect(ask()).toBeDisabled();
    await chooseFolder();
    await user.type(wish(), '   ');
    expect(ask()).toBeDisabled();
    expect(wish()).toHaveAttribute('maxlength', '4000');
    await user.type(wish(), 'x');
    expect(ask()).toBeEnabled();
  });

  it('writes it live, makes it, and hands the conversation to its editor — S-67, S-68, S-71', async () => {
    const { calls, ended, user, onCreated, unmount } = describing({
      opens: [creating()],
      turns: [written()],
    });
    await user.type(wish(), ' tell me when the tests fail ');
    await chooseFolder();
    // The agent, its model and its effort — chosen after the folder, whose defaults they read.
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('workflowEditor.agent.engine') }),
      'claude',
    );
    const model = screen.getByRole('combobox', { name: t('workflowEditor.agent.model') });
    await within(model).findByRole('option', { name: 'Sonnet' });
    await user.selectOptions(model, 'sonnet');
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('workflowEditor.agent.effort') }),
      'low',
    );
    await user.click(button('workflowEditor.create.ask'));
    expect(
      await screen.findByRole('group', { name: t('workflowEditor.create.canvasLabel') }),
    ).toBeVisible();
    expect(calls.slice(0, 2).map(([, , body]) => body)).toEqual([
      {
        workflowId: null,
        workspace: '/srv/app',
        engine: 'claude',
        model: 'sonnet',
        effort: 'low',
        locale: 'en',
        purpose: 'create',
      },
      { prompt: 'tell me when the tests fail', yaml: '' },
    ]);
    await user.dblClick(button('workflowEditor.create.make'));
    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith('wf-9', 'c1');
    });
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(calls.slice(2)).toEqual([
      ['post', '/workflows', { yaml: PROPOSED }],
      ['patch', '/workflow-builder/conversations/c1', { workflowId: 'wf-9' }],
    ]);
    unmount();
    expect(ended).not.toHaveBeenCalled();
  });

  it('asks for a change in the same conversation, with no text — S-35', async () => {
    const { calls, user } = describing({ opens: [creating()], turns: [written()] });
    await asked(user);
    const box = await screen.findByRole('textbox', { name: t('workflowEditor.builder.prompt') });
    await waitFor(() => {
      expect(box).toBeEnabled();
    });
    await user.type(box, 'by e-mail{Enter}');
    await waitFor(() => {
      expect(calls.at(-1)?.[2]).toEqual({ prompt: 'by e-mail', yaml: '' });
    });
  });

  it('keeps the proposal when making it is refused, and tries again — S-70', async () => {
    const refusal = new AppError('INVALID_INPUT', 'workflow.error.importUnsupported', 't');
    const { user, onCreated } = describing({
      opens: [creating()],
      turns: [written()],
      creates: [refusal, null],
    });
    await asked(user);
    await waitFor(() => {
      expect(button('workflowEditor.create.make')).toBeEnabled();
    });
    await user.click(button('workflowEditor.create.make'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflow.error.importUnsupported'),
    );
    expect(
      screen.getByRole('group', { name: t('workflowEditor.create.canvasLabel') }),
    ).toBeVisible();
    await user.click(button('workflowEditor.create.make'));
    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith('wf-9', 'c1');
    });
  });

  it('opens the editor without the conversation when it could not go', async () => {
    const { ended, user, onCreated, unmount } = describing({
      opens: [creating()],
      turns: [written()],
      bind: new AppError('WORKFLOW_BUILDER_NOT_FOUND', 'workflow.error.builderNotFound', 't'),
    });
    await asked(user);
    await waitFor(() => {
      expect(button('workflowEditor.create.make')).toBeEnabled();
    });
    await user.click(button('workflowEditor.create.make'));
    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith('wf-9', null);
    });
    unmount();
    expect(ended).toHaveBeenCalled();
  });

  it('asks before closing while it works, and closes at once when it does not — S-69', async () => {
    const working = describing({
      opens: [creating()],
      turns: [creating({ state: 'thinking' })],
    });
    await asked(working.user);
    expect(screen.getByText(t('workflowEditor.create.waiting'))).toBeVisible();
    await working.user.click(button('workflow.create.cancel'));
    expect(working.onClose).not.toHaveBeenCalled();
    const confirm = () =>
      screen.getByRole('dialog', { name: t('workflowEditor.builder.endTitle') });
    await working.user.click(
      within(confirm()).getByRole('button', { name: t('workflowEditor.builder.keep') }),
    );
    expect(working.onClose).not.toHaveBeenCalled();
    await working.user.click(button('workflow.create.cancel'));
    await working.user.click(
      within(confirm()).getByRole('button', { name: t('workflowEditor.builder.end') }),
    );
    expect(working.onClose).toHaveBeenCalledOnce();
    working.unmount();
    expect(working.ended).toHaveBeenCalled();
    vi.restoreAllMocks();

    const idle = describing({});
    await idle.user.click(button('workflow.create.cancel'));
    expect(idle.onClose).toHaveBeenCalledOnce();
  });

  it('says a proposal with problems, with no drawing, and lets it be made; an ended one says why', async () => {
    const { user } = describing({ opens: [creating()], turns: [written(false)] });
    await asked(user);
    expect(
      await screen.findByText(t('workflowEditor.builder.invalid', { count: 1 })),
    ).toBeVisible();
    expect(button('workflowEditor.create.make')).toBeEnabled();
  });

  it('says why it could not start — S-42', async () => {
    const full = new AppError('WORKSPACE_NOT_ALLOWED', 'workspace.error.notAllowed', 't', {
      path: '/srv/app',
    });
    const { user, container } = describing({ opens: [full] });
    await user.type(wish(), 'x');
    await chooseFolder();
    await user.click(button('workflowEditor.create.ask'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workspace.error.notAllowed', { path: '/srv/app' }),
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
