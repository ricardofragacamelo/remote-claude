import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DescribeWorkflow } from '@/features/workflow-editor';
import { render, translator } from '../../../support/render';
import { aBuilder, aBuilderTurn, aConversation } from '../../../support/workflow-builder';

vi.mock('@/features/editor', async () => (await import('../../../support/editor-fake')).editorFake);

const t = translator('en');

/** The builder the dialog is handed — a spy of every gesture, lost or not. */
const control = vi.hoisted(() => ({ current: null as unknown }));

vi.mock('@/features/workflow-editor/hooks/useBuilderConversation', async (actual) => ({
  ...(await actual<typeof import('@/features/workflow-editor/hooks/useBuilderConversation')>()),
  useBuilderConversation: () => control.current,
}));

describe('"Describe what I want" when its conversation was lost — the backend restarted', () => {
  it('says so instead of thinking forever, keeps "Create" off, and starts again on request', async () => {
    const user = userEvent.setup();
    const proposal = { yaml: 'name: x', valid: true, errors: [], graph: null };
    const builder = aBuilder({
      gone: true,
      conversation: aConversation({
        state: 'thinking',
        turns: [aBuilderTurn({ proposal: proposal as never })],
      }),
    });
    control.current = builder;
    const onClose = vi.fn();
    render(<DescribeWorkflow onCreated={vi.fn()} onClose={onClose} />);

    expect(screen.getByText(t('workflowEditor.builder.gone'))).toBeVisible();
    expect(screen.queryByText(/thinking/i)).toBeNull();
    expect(screen.getByRole('button', { name: t('workflowEditor.create.make') })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: t('workflowEditor.builder.again') }));
    expect(builder.end).toHaveBeenCalled();

    // Nothing is at work any longer: closing asks nothing.
    await user.click(screen.getByRole('button', { name: t('workflow.create.cancel') }));
    expect(onClose).toHaveBeenCalled();
  });
});
