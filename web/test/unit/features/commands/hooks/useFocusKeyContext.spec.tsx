import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useFocusKeyContext } from '@/features/commands';
import { bindingFor } from '@/features/commands/hooks/useKeybindings';
import { createCommandRegistry } from '@/features/commands/store/command-registry';
import { isKeyContextActive } from '@/features/commands/store/key-contexts';
import { KEY_CONTEXTS } from '@/features/commands/types/command';
import type { Keybinding } from '@/features/commands';

const STEP = 'step';
const OTHER_STEP = 'other step';
const OUTSIDE = 'outside';

function Canvas() {
  const focus = useFocusKeyContext('workflowEditor');
  return (
    <div data-testid="canvas" {...focus}>
      <button type="button">{STEP}</button>
      <button type="button">{OTHER_STEP}</button>
    </div>
  );
}

function Screen() {
  return (
    <>
      <Canvas />
      <button type="button">{OUTSIDE}</button>
    </>
  );
}

describe('the shortcuts of the workflow editor live by the focus — plan 40, B-03, D-03', () => {
  it('is the most specific context, after every other — S-08', () => {
    expect(KEY_CONTEXTS.at(-1)).toBe('workflowEditor');
  });

  it('refuses a key bound twice in it, and lets the explorer keep the same one — S-08', () => {
    const registry = createCommandRegistry('commands');
    registry.bind({ command: 'workflowEditor.remove', key: 'Delete', context: 'workflowEditor' });

    expect(() =>
      registry.bind({ command: 'workflowEditor.other', key: 'Delete', context: 'workflowEditor' }),
    ).toThrow('is already bound to "workflowEditor.remove" in workflowEditor');
    expect(() =>
      registry.bind({ command: 'explorer.delete', key: 'Delete', context: 'explorer' }),
    ).not.toThrow();
  });

  it('is live while the focus is in the canvas, moving inside it, and not after — S-09', () => {
    render(<Screen />);
    expect(isKeyContextActive('workflowEditor')).toBe(false);

    fireEvent.focus(screen.getByRole('button', { name: 'step' }));
    expect(isKeyContextActive('workflowEditor')).toBe(true);

    fireEvent.blur(screen.getByRole('button', { name: 'step' }), {
      relatedTarget: screen.getByRole('button', { name: 'other step' }),
    });
    expect(isKeyContextActive('workflowEditor')).toBe(true);

    fireEvent.blur(screen.getByRole('button', { name: 'other step' }), {
      relatedTarget: screen.getByRole('button', { name: 'outside' }),
    });
    expect(isKeyContextActive('workflowEditor')).toBe(false);
  });

  it('sends a Delete to the explorer when its context is the live one, never to the canvas — S-09', () => {
    const bindings: Keybinding[] = [
      { command: 'workflowEditor.remove', key: 'Delete', context: 'workflowEditor' },
      { command: 'explorer.delete', key: 'Delete', context: 'explorer' },
    ];
    const only =
      (live: Keybinding['context']) =>
      (context: Keybinding['context']): boolean =>
        context === live;

    expect(bindingFor(bindings, 'Delete', false, only('explorer'))?.command).toBe(
      'explorer.delete',
    );
    expect(bindingFor(bindings, 'Delete', false, only('workflowEditor'))?.command).toBe(
      'workflowEditor.remove',
    );
    expect(bindingFor(bindings, 'Delete', false, only('global'))).toBeUndefined();
  });

  it('lets go of the context when the canvas leaves the screen', () => {
    const { unmount } = render(<Screen />);
    fireEvent.focus(screen.getByRole('button', { name: 'step' }));
    expect(isKeyContextActive('workflowEditor')).toBe(true);

    unmount();
    expect(isKeyContextActive('workflowEditor')).toBe(false);
  });
});
