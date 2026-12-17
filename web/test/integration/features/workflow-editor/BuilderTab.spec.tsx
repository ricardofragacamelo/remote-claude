import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import { writeVisitor } from '@/shared/lib/visitor-storage';
import { forgetWorkflowModels } from '@/features/workflow-editor/lib/workflow-models';
import { api } from '@/shared/api/api';
import { DEFAULTS } from '../../../support/claude-settings';
import { anEngineList } from '../../../support/engines';
import { render, translator } from '../../../support/render';
import { anEditedWorkflow, anEditorBackend } from '../../../support/workflow-editor';

const t = translator('en');
const PROPOSED = 'format: remote-claude/workflow@1\nname: "Proposed"\ntrigger: { on: manual }\n';

function Canvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return <div role="group" aria-label={props.label} />;
}

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  vi.restoreAllMocks();
  localStorage.clear();
});

const conversation = (
  more: Partial<WorkflowBuilderConversation> = {},
): WorkflowBuilderConversation => ({
  id: 'c1',
  workflowId: 'wf-1',
  sessionId: 's1',
  workspace: '/srv/app',
  model: null,
  state: 'ready',
  round: 0,
  maxRounds: 3,
  endedReason: null,
  turns: [
    {
      id: 't1',
      prompt: 'a notice',
      at: '2026-12-14T10:00:00.000Z',
      status: 'answered',
      reply: 'Here.',
      proposal: { yaml: PROPOSED, valid: true, errors: [], rounds: 0, graph: null },
      failure: null,
      sent: 1,
    },
  ],
  ...more,
});

/** What an engine answers the agent picker: its defaults, and no model. */
function engineRead(path: string): unknown {
  return path.includes('/defaults') ? DEFAULTS : { models: [] };
}

function open() {
  anEditorBackend({
    answer: (verb, path) => {
      if (verb === 'get' && path === '/engines') {
        return Promise.resolve(anEngineList());
      }
      if (verb === 'get' && path === '/workspaces/open-folders') {
        return Promise.resolve({ folders: [{ path: '/srv/app' }] });
      }
      if (verb === 'get' && path.startsWith('/workspaces/recent')) {
        return Promise.resolve({ folders: [] });
      }
      if (verb === 'get' && path.startsWith('/engines/')) {
        return Promise.resolve(engineRead(path));
      }
      if (path.startsWith('/workflow-builder/conversations')) {
        return Promise.resolve(conversation());
      }
      return undefined;
    },
  });
  const removed = vi.spyOn(api, 'delete').mockResolvedValue(undefined);
  setCanvasLoader(() => Promise.resolve(Canvas));
  const view = render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} />);
  return { ...view, removed, user: userEvent.setup() };
}

describe('the column of the assistant in the editor — plan 38, B-13; plan 39, B-11', () => {
  it('opens from the bar, keeps its conversation closed and open, applies as one undoable edit, and ends with the editor — S-64, S-72, S-63, S-94', async () => {
    writeVisitor('workflowEditor.mode', 'text');
    const { user, unmount, removed } = open();
    const assistant = () => screen.getByRole('button', { name: t('workflowEditor.top.assistant') });

    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.top.assistant') }),
    );
    await user.selectOptions(
      await screen.findByRole('combobox', { name: t('workflowEditor.builder.folder') }),
      '/srv/app',
    );
    await user.click(screen.getByRole('button', { name: t('workflowEditor.builder.start') }));
    expect(await screen.findByText('Here.')).toBeVisible();

    // Closing the column keeps the conversation: open again, the same one (S-94).
    await user.click(assistant());
    expect(screen.queryByText('Here.')).toBeNull();
    await user.click(assistant());
    expect(await screen.findByText('Here.')).toBeVisible();
    expect(removed).not.toHaveBeenCalled();

    const text = screen.getByRole('textbox', { name: t('workflowEditor.text.label') });
    expect(text).toHaveValue(anEditedWorkflow().latest.source);
    await user.click(screen.getByRole('button', { name: t('workflowEditor.builder.apply') }));
    await waitFor(() => {
      expect(text).toHaveValue(PROPOSED);
    });
    // Applied, never saved: no version was written.
    expect(vi.mocked(api.put)).not.toHaveBeenCalled();

    unmount();
    expect(removed).toHaveBeenCalledWith('/workflow-builder/conversations/c1');
    expect(removed).toHaveBeenCalledTimes(1);
  });
});
