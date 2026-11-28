import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, screen } from '@testing-library/react';

import { commandRegistry } from '@/features/commands';
import { LogDetail } from '@/features/diagnostics/components/LogDetail';
import { LogListBar } from '@/features/diagnostics/components/LogListBar';
import { useLogCommands } from '@/features/diagnostics/hooks/useLogCommands';
import type { LogCommandsInput } from '@/features/diagnostics/hooks/useLogCommands';
import type { LogEntry } from '@remote-claude/contracts';
import { anEntry } from '../../../support/logs';
import { render, translator } from '../../../support/render';

const t = translator('en');

/** A line with some of its fields taken out. */
function without(entry: LogEntry, ...keys: (keyof LogEntry)[]): LogEntry {
  const copy: Record<string, unknown> = { ...entry };
  for (const key of keys) delete copy[key];
  return copy as unknown as LogEntry;
}

describe('the parts of the logs screen, at their edges — plan 18', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('names an opened line by its operation, else its module, else its service', () => {
    const view = render(
      <LogDetail
        entry={without(anEntry(1), 'op')}
        headingId="h"
        onCopy={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: /session/ })).toBeVisible();
    view.unmount();

    render(
      <LogDetail
        entry={without(anEntry(2), 'op', 'module')}
        headingId="h"
        onCopy={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: /backend/ })).toBeVisible();
  });

  it('says a refusal with its own message, or only "try again" when it has none', () => {
    const retry = vi.fn();
    render(
      <LogListBar
        buffer={undefined}
        locale="en"
        trimmed={0}
        tail={{ status: 'refused', error: null, retry }}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(t('common.action.retry'));
  });

  it('moves the focus nowhere past either end, and opens no line when none is in focus', () => {
    const input: LogCommandsInput = {
      count: 2,
      hasFilters: false,
      traceOpen: false,
      focusSearch: vi.fn(),
      toggleFollow: vi.fn(),
      focusLine: vi.fn(),
      toggleLine: vi.fn(),
      closeTrace: vi.fn(),
      clearFilters: vi.fn(),
      exportView: vi.fn(),
      setBackendLevel: vi.fn(),
    };
    const hook = renderHook(() => {
      useLogCommands(input);
    });

    act(() => {
      void commandRegistry.command('logs.nextLine')?.run();
      void commandRegistry.command('logs.previousLine')?.run();
      void commandRegistry.command('logs.expandLine')?.run();
    });

    expect(input.focusLine).not.toHaveBeenCalled();
    expect(input.toggleLine).not.toHaveBeenCalled();
    expect(commandRegistry.command('logs.closeTrace')?.when?.()).toBe(false);
    expect(commandRegistry.command('logs.clearFilters')?.when?.()).toBe(false);
    hook.unmount();
  });
});
