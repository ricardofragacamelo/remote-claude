import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { EditorTopBar } from '@/features/workflow-editor/components/EditorTopBar';
import { render, translator } from '../../../support/render';
import { anEditedWorkflow } from '../../../support/workflow-editor';

const t = translator('en');

describe('the bar on top of the editor — plan 36, B-08', () => {
  it('runs Test, Save and Save and activate, and keeps the last off with its reason', async () => {
    const onTest = vi.fn();
    const onSave = vi.fn();
    const onSaveAndActivate = vi.fn();
    const { rerender } = render(
      <EditorTopBar
        workflow={anEditedWorkflow(null)}
        onBack={vi.fn()}
        onTest={onTest}
        onSave={onSave}
        onSaveAndActivate={onSaveAndActivate}
        activateBlocked={null}
      />,
    );
    const user = userEvent.setup();

    expect(screen.getByText(t('workflowEditor.top.inactive'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.test') }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.save') }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.saveAndActivate') }));
    expect([onTest, onSave, onSaveAndActivate].map((handler) => handler.mock.calls.length)).toEqual(
      [1, 1, 1],
    );

    rerender(
      <EditorTopBar
        workflow={anEditedWorkflow(null)}
        onBack={vi.fn()}
        onSave={onSave}
        onSaveAndActivate={onSaveAndActivate}
        activateBlocked="the text has errors"
        busy
      />,
    );
    expect(screen.getByRole('button', { name: t('workflowEditor.top.save') })).toBeDisabled();
    const activate = screen.getByRole('button', { name: t('workflowEditor.top.saveAndActivate') });
    expect(activate).toBeDisabled();
    expect(activate).toHaveAttribute('title', 'the text has errors');
  });
});
