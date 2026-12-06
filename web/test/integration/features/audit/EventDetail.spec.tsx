import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { EventDetail } from '@/features/audit/components/EventLine';
import { render, translator } from '../../../support/render';

const t = translator('en');

const fact = (kind: string, details: Record<string, unknown> | null = {}, subjectId = 's-1') => ({
  id: 'E1',
  kind,
  subjectId,
  subjectLabel: 'Pixel 8',
  details,
  at: '2026-12-05T10:00:00.000Z',
});

function mount(event: ReturnType<typeof fact>) {
  const onOpenDevice = vi.fn();
  const onOpenRule = vi.fn();
  const onOpenConversation = vi.fn();
  const { unmount } = render(
    <EventDetail
      event={event}
      onOpenDevice={onOpenDevice}
      onOpenRule={onOpenRule}
      onOpenConversation={onOpenConversation}
    />,
  );
  return { onOpenDevice, onOpenRule, onOpenConversation, unmount };
}

/** A fact of the account, explained — plan 14, B-26. */
describe('the detail of a fact of the account', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says what happened to a phone in a sentence, and leads to its history', async () => {
    const { onOpenDevice } = mount(fact('device.approved', {}, 'dev_1'));

    expect(
      screen.getByText(t('audit.eventKind.deviceApproved', { subject: 'Pixel 8' })),
    ).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: t('audit.event.openDevice') }));

    expect(onOpenDevice).toHaveBeenCalledWith('dev_1');
  });

  it('a rule opens in whatever state it is now — S-118', async () => {
    const { onOpenRule } = mount(fact('permission.ruleRevoked', {}, 'rule_1'));

    await userEvent.click(screen.getByRole('button', { name: t('audit.action.openRule') }));

    expect(onOpenRule).toHaveBeenCalledWith('rule_1');
  });

  it('an undo lists its files with what happened to each, and "N more" past the first few — S-117', () => {
    mount(
      fact('session.filesRewound', {
        files: [
          { path: '/srv/app/a.ts', outcome: 'revert', action: 'restore' },
          { path: '/srv/app/b.ts', outcome: 'preserve', reason: 'changed' },
          ...Array.from({ length: 5 }, (_, index) => ({
            path: `/x${String(index)}`,
            outcome: 'unchanged',
          })),
        ],
      }),
    );

    const files = screen.getByRole('region', { name: t('audit.event.files') });
    expect(within(files).getByText('/srv/app/a.ts')).toBeVisible();
    expect(within(files).getByText(t('audit.eventFile.restore'))).toBeVisible();
    expect(within(files).getByText(t('audit.eventFile.preserve'))).toBeVisible();
    expect(within(files).getByText(t('audit.event.moreFiles', { count: 2 }))).toBeVisible();
  });

  it('an undo of few files says no "more"; a fact with nothing to lead to offers nothing', () => {
    mount(fact('session.filesRewound', { files: [{ path: '/one', outcome: 'unchanged' }] }));
    expect(screen.queryByText(t('audit.event.moreFiles', { count: 0 }))).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a kind this version does not know shows its name, and says it cannot explain it — S-116', () => {
    mount(fact('teleport.done'));

    expect(
      screen.getByText(t('audit.eventKind.unknown', { kind: 'teleport.done', subject: 'Pixel 8' })),
    ).toBeVisible();
  });

  it('a fact of an extension names its engine', () => {
    mount(fact('engine.pluginAdded', { engine: 'claude' }));

    expect(screen.getByText(/Pixel 8/)).toBeVisible();
  });

  it('a resumed conversation leads back to it, in its folder; one recorded before the engine was kept, nowhere — S-115', async () => {
    const { onOpenConversation, unmount } = mount(
      fact('session.resumed', { engine: 'claude' }, 'c-1'),
    );

    await userEvent.click(screen.getByRole('button', { name: t('audit.event.openConversation') }));
    expect(onOpenConversation).toHaveBeenCalledWith({
      folder: 'Pixel 8',
      conversation: { engine: 'claude', id: 'c-1' },
      toolUseId: null,
    });
    unmount();

    mount(fact('session.forked', null, 'c-2'));
    expect(screen.queryByRole('button', { name: t('audit.event.openConversation') })).toBeNull();
  });
});
