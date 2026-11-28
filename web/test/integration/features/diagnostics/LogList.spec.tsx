import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';

import { LogList } from '@/features/diagnostics/components/LogList';
import type { LogEntry, LogRow } from '@/features/diagnostics/types/logs';
import { anEntry } from '../../../support/logs';
import { render, translator } from '../../../support/render';

const t = translator('en');

function rows(count: number): LogRow[] {
  return Array.from({ length: count }, (_, at) => {
    const entry = anEntry(at + 1);
    return { kind: 'entry', key: entry.cursor, entry };
  });
}

function mount(
  list: readonly LogRow[],
  focus: { index: number; token: number } | null = null,
  wrap = false,
) {
  return render(
    <LogList
      rows={list}
      expanded={null}
      wrap={wrap}
      clock={{ mode: 'utc', locale: 'en', now: new Date() }}
      received={0}
      focus={focus}
      label={t('diagnostics.logs.listLabel')}
      actionsFor={() => []}
      onToggle={vi.fn()}
      onTrace={vi.fn()}
    />,
  );
}

describe('the list of lines — plan 18, B-17', () => {
  it('holds twenty thousand lines and draws only the visible ones and a margin — S-59', () => {
    mount(rows(20_000));

    const items = within(
      screen.getByRole('list', { name: t('diagnostics.logs.listLabel') }),
    ).getAllByRole('listitem');

    expect(items.length).toBeLessThan(60);
    expect(items[0]).toHaveAttribute('aria-setsize', '20000');
    expect(items[0]).toHaveAttribute('aria-posinset', '1');
    expect(screen.queryByText('line 20000')).toBeNull();
  });

  it('draws and focuses the line the keyboard is on, wherever it is', () => {
    mount(rows(20_000), { index: 15_000, token: 1 });

    const focused = screen.getByRole('button', { name: /line 15001/ });
    expect(focused).toHaveFocus();
    expect(focused.closest('li')).toHaveAttribute('aria-posinset', '15001');
  });

  it('draws a line with no module or operation by what it has', () => {
    const entry: Record<string, unknown> = { ...anEntry(1) };
    delete entry['module'];
    delete entry['op'];
    mount([{ kind: 'entry', key: 'e7.1', entry: entry as unknown as LogEntry }]);

    expect(screen.getByText('backend')).toBeInTheDocument();
  });

  it('scrolls up to the line the keyboard went back to', () => {
    const lines = rows(100);
    const view = mount(lines);
    const list = screen.getByRole('list', { name: t('diagnostics.logs.listLabel') });
    const scroller = list.parentElement as HTMLElement;
    scroller.scrollTop = 1000;
    view.rerender(
      <LogList
        rows={lines}
        expanded={null}
        wrap={false}
        clock={{ mode: 'utc', locale: 'en', now: new Date() }}
        received={0}
        focus={{ index: 1, token: 1 }}
        label={t('diagnostics.logs.listLabel')}
        actionsFor={() => []}
        onToggle={vi.fn()}
        onTrace={vi.fn()}
      />,
    );

    expect(scroller.scrollTop).toBe(22);
  });

  it('gives a wrapped line three rows of height', () => {
    mount(rows(3), null, true);

    const list = screen.getByRole('list', { name: t('diagnostics.logs.listLabel') });
    expect(list.style.height).toBe('198px');
  });
});
