import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { WorkflowSchedule, WorkflowScheduleMiss } from '@remote-claude/contracts';

import { WorkflowsScreen } from '@/features/workflow';
import { formatMoment, otherZoneTime, viewerZone } from '@/shared/lib/moment';
import { aSummary, aWorkflowsBackend } from '../../../support/workflow-definitions';
import { render, translator } from '../../../support/render';

vi.mock('@/features/editor', async () => (await import('../../../support/editor-fake')).editorFake);

afterEach(() => {
  vi.restoreAllMocks();
});

const NEXT = '2099-01-02T12:00:00.000Z';
const LAST = '2026-12-17T12:00:00.000Z';

/** A schedule in the reader's own zone, nothing missed. */
function aSchedule(overrides: Partial<WorkflowSchedule> = {}): WorkflowSchedule {
  return {
    cron: '0 12 * * *',
    timezone: viewerZone(),
    nextFireAt: NEXT,
    lastFiredAt: LAST,
    missed: [],
    ...overrides,
  };
}

/** The list with [items], read. */
async function show(items: ReturnType<typeof aSummary>[], locale: 'en' | 'pt-BR' = 'en') {
  aWorkflowsBackend({ items });
  const view = render(<WorkflowsScreen onSave={vi.fn()} onOpenRun={vi.fn()} />, locale);
  await screen.findByRole('rowheader', { name: items[0]?.name ?? '' });
  return view;
}

const cellOf = (name: string): HTMLElement => {
  const row = screen.getByRole('rowheader', { name }).closest('tr') as HTMLElement;
  return within(row).getAllByRole('cell')[2] as HTMLElement;
};

describe('the schedule in the list of workflows — plan 37, B-16', () => {
  it('shows the next time in the reader’s zone, and the last — S-96', async () => {
    const t = translator('en');
    const view = await show([
      aSummary('nightly', { schedule: aSchedule() }),
      aSummary('manual', { schedule: null }),
    ]);

    expect(
      screen.getByRole('columnheader', { name: t('workflow.list.schedule') }),
    ).toBeInTheDocument();
    const cell = cellOf('nightly');
    expect(within(cell).getByTestId('schedule-next')).toHaveTextContent(
      t('workflow.schedule.next', { time: formatMoment(NEXT, 'en') }),
    );
    expect(
      within(cell).getByText(t('workflow.schedule.last', { time: formatMoment(LAST, 'en') })),
    ).toBeVisible();
    // Its own zone is the reader's: nothing beside the time.
    expect(within(cell).queryByText(/ in /)).not.toBeInTheDocument();
    expect(within(cellOf('manual')).getByText(t('workflow.schedule.none'))).toBeVisible();
    expect(await axe(view.container)).toHaveNoViolations();
  });

  it('puts the workflow’s own zone beside the time when it reads it differently — S-96', async () => {
    const t = translator('pt-BR');
    const zone = viewerZone() === 'Asia/Tokyo' ? 'America/Sao_Paulo' : 'Asia/Tokyo';
    await show(
      [aSummary('nightly', { schedule: aSchedule({ timezone: zone, lastFiredAt: null }) })],
      'pt-BR',
    );
    const cell = cellOf('nightly');
    const theirs = otherZoneTime(NEXT, zone, 'pt-BR') as string;
    expect(
      within(cell).getByText(t('workflow.schedule.inZone', { time: theirs, zone })),
    ).toHaveAttribute('title', t('workflow.schedule.zoneTip', { zone }));
    expect(within(cell).getByText(t('workflow.schedule.neverFired'))).toBeVisible();
  });

  it('says nothing is scheduled while the workflows are paused', async () => {
    const t = translator('en');
    await show([aSummary('nightly', { schedule: aSchedule({ nextFireAt: null }) })]);
    expect(within(cellOf('nightly')).getByText(t('workflow.schedule.paused'))).toBeVisible();
  });

  it('counts the missed times and lists each with its reason and “and N more” — S-97', async () => {
    const t = translator('en');
    const user = userEvent.setup();
    const missed: WorkflowScheduleMiss[] = [
      { at: '2026-12-18T12:00:00.000Z', reason: 'backendDown', skipped: 2 },
      { at: '2026-12-16T12:00:00.000Z', reason: 'concurrency', skipped: 0 },
      {
        at: '2026-12-15T12:00:00.000Z',
        // A reason of a later backend, which this client does not know.
        reason: 'meteor' as WorkflowScheduleMiss['reason'],
        skipped: 0,
      },
    ];
    await show([aSummary('nightly', { schedule: aSchedule({ missed }) })]);

    await user.click(
      within(cellOf('nightly')).getByRole('button', {
        name: t('workflow.schedule.missed', { count: 5 }),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: t('workflow.schedule.missedTitle') });
    expect(within(dialog).getByText(t('workflow.schedule.missedHelp'))).toBeVisible();
    const items = within(within(dialog).getByRole('list')).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      `${formatMoment(missed[0]!.at, 'en')}${t('workflow.missReason.backendDown')}${t('workflow.schedule.andMore', { count: 2 })}`,
      `${formatMoment(missed[1]!.at, 'en')}${t('workflow.missReason.concurrency')}`,
      `${formatMoment(missed[2]!.at, 'en')}${t('workflow.missReason.unknown')}`,
    ]);
    expect(await axe(dialog)).toHaveNoViolations();

    await user.click(within(dialog).getByRole('button', { name: t('workflow.schedule.close') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(
      within(cellOf('nightly')).getByRole('button', {
        name: t('workflow.schedule.missed', { count: 5 }),
      }),
    );
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
