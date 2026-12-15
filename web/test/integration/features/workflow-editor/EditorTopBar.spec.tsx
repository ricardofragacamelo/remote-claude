import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { EditorTopBar } from '@/features/workflow-editor/components/EditorTopBar';
import type {
  EditorStatus,
  EditorTopBarProps,
} from '@/features/workflow-editor/components/EditorTopBar';
import { render, translator } from '../../../support/render';
import { anEditedWorkflow } from '../../../support/workflow-editor';
import { aViewport } from '../../../support/viewport';

const t = translator('en');

afterEach(() => {
  vi.unstubAllGlobals();
});

function aStatus(more: Partial<EditorStatus> = {}): EditorStatus {
  return {
    dirty: false,
    problems: 0,
    canUndo: false,
    canRedo: false,
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onProblems: vi.fn(),
    ...more,
  };
}

function props(more: Partial<EditorTopBarProps> = {}): EditorTopBarProps {
  return {
    workflow: anEditedWorkflow(null),
    onBack: vi.fn(),
    status: aStatus(),
    mode: 'design',
    onMode: vi.fn(),
    assistant: false,
    onAssistant: vi.fn(),
    onTest: vi.fn(),
    onSave: vi.fn(),
    onSaveAndActivate: vi.fn(),
    activateBlocked: null,
    busy: false,
    ...more,
  };
}

describe('the bar on top of the editor — plan 36, B-08; plan 39, B-10', () => {
  it('runs Test, Save and Save and activate, and keeps the last off with its reason', async () => {
    const bar = props();
    const { rerender } = render(<EditorTopBar {...bar} />);
    const user = userEvent.setup();

    expect(screen.getByText(t('workflowEditor.top.inactive'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.test') }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.save') }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.saveAndActivate') }));
    expect(
      [bar.onTest, bar.onSave, bar.onSaveAndActivate].map(
        (handler) => (handler as ReturnType<typeof vi.fn>).mock.calls.length,
      ),
    ).toEqual([1, 1, 1]);

    rerender(<EditorTopBar {...props({ activateBlocked: 'the text has errors', busy: true })} />);
    expect(screen.getByRole('button', { name: t('workflowEditor.top.save') })).toBeDisabled();
    const activate = screen.getByRole('button', { name: t('workflowEditor.top.saveAndActivate') });
    expect(activate).toBeDisabled();
    expect(activate).toHaveAttribute('title', 'the text has errors');
  });

  it('says saved or not, and comes back to saved — S-43', () => {
    const { rerender } = render(<EditorTopBar {...props()} />);
    expect(screen.getByText(t('workflowEditor.top.saved'))).toBeVisible();
    rerender(<EditorTopBar {...props({ status: aStatus({ dirty: true }) })} />);
    expect(screen.getByText(t('workflowEditor.top.unsaved'))).toBeVisible();
    rerender(<EditorTopBar {...props()} />);
    expect(screen.getByText(t('workflowEditor.top.saved'))).toBeVisible();
  });

  it('says valid, or how many problems, and opens them on a click — S-44', async () => {
    const onProblems = vi.fn();
    const { rerender } = render(<EditorTopBar {...props({ status: aStatus({ onProblems }) })} />);
    expect(screen.getByRole('button', { name: t('workflowEditor.top.valid') })).toBeVisible();

    rerender(<EditorTopBar {...props({ status: aStatus({ problems: 2, onProblems }) })} />);
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: t('workflowEditor.top.problems', { count: 2 }) }));
    expect(onProblems).toHaveBeenCalledOnce();
  });

  it('undoes and redoes, off with nothing to do, the key in the name — S-45, S-46', async () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const { rerender } = render(<EditorTopBar {...props()} />);
    expect(screen.getByRole('button', { name: t('workflowEditor.top.undo') })).toBeDisabled();
    expect(screen.getByRole('button', { name: t('workflowEditor.top.redo') })).toBeDisabled();
    expect(t('workflowEditor.top.undo')).toContain('Ctrl+Z');

    rerender(
      <EditorTopBar
        {...props({ status: aStatus({ canUndo: true, canRedo: true, onUndo, onRedo }) })}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.undo') }));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.redo') }));
    expect([onUndo.mock.calls.length, onRedo.mock.calls.length]).toEqual([1, 1]);
  });

  it('changes the mode, and opens and closes the assistant — S-47', async () => {
    const onMode = vi.fn();
    const onAssistant = vi.fn();
    const { rerender } = render(<EditorTopBar {...props({ onMode, onAssistant })} />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.modeText') }));
    expect(onMode).toHaveBeenCalledWith('text');
    const assistant = screen.getByRole('button', { name: t('workflowEditor.top.assistant') });
    expect(assistant).toHaveAttribute('aria-pressed', 'false');
    await user.click(assistant);
    expect(onAssistant).toHaveBeenCalledOnce();
    rerender(<EditorTopBar {...props({ onMode, onAssistant, assistant: true })} />);
    expect(screen.getByRole('button', { name: t('workflowEditor.top.assistant') })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('puts the mode and the history in a menu below md, still reachable — S-48', async () => {
    aViewport('phone');
    const onMode = vi.fn();
    const onUndo = vi.fn();
    render(<EditorTopBar {...props({ onMode, status: aStatus({ canUndo: true, onUndo }) })} />);
    const user = userEvent.setup();
    expect(screen.queryByRole('group', { name: t('workflowEditor.top.mode') })).toBeNull();

    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.more') }));
    await user.click(
      await screen.findByRole('menuitem', { name: t('workflowEditor.top.modeText') }),
    );
    expect(onMode).toHaveBeenCalledWith('text');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.more') }));
    await user.click(await screen.findByRole('menuitem', { name: t('workflowEditor.top.undo') }));
    expect(onUndo).toHaveBeenCalledOnce();
  });
});
