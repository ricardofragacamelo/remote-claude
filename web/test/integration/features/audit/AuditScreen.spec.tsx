import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { AuditScreen } from '@/features/audit';
import * as follow from '@/features/audit/services/audit-follow.service';
import type { AuditFollowListener } from '@/features/audit/services/audit-follow.service';
import { executeCommand } from '@/features/commands';
import type { AuditSearch } from '@/features/audit';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { AN_INVOCATION_ID, anEmptyTrail, anInvocation } from '../../../support/audit-trail';
import { render, translator } from '../../../support/render';
import { aViewport } from '../../../support/viewport';

const t = translator('en');
/** How the fact of the approved phone reads, in its row. */
const PIXEL = t('audit.eventKind.deviceApproved', { subject: 'Pixel 8' });
const ULID = AN_INVOCATION_ID;
const SESSION = '01J0ABCDEFGHJKMNPQRSTVWXYZ';

const SUMMARY = {
  total: 3,
  byDecision: { notAsked: 1, allowed: 1, denied: 1 },
  byOutcome: { succeeded: 1, failed: 1, interrupted: 0, refused: 0, none: 1 },
  running: 0,
  byKind: [{ kind: 'shell', count: 3 }],
  byFolder: [{ folder: '/srv/app', count: 3 }],
  oldestAvailable: null,
  lastPurgeAt: null,
};

const FACETS = {
  sessions: [
    {
      sessionId: '01J0ABCDEFGHJKMNPQRSTVWXYZ',
      folder: '/srv/app',
      title: 'refactor the parser',
      conversation: { engine: 'claude', id: 'c-1' },
      firstAt: '2026-12-05T10:00:00.000Z',
      lastAt: '2026-12-05T10:00:00.000Z',
      count: 3,
    },
  ],
  kinds: [
    {
      kind: 'shell',
      count: 3,
      tools: [
        {
          native: 'Bash',
          engine: 'claude',
          label: { messageKey: 'sessions.tool.other', params: { name: 'Bash' } },
          count: 3,
        },
      ],
    },
  ],
  folders: [{ folder: '/srv/app', count: 3 }],
};

function page(items: unknown[], nextCursor: string | null = null) {
  return { items, nextCursor, head: 'a.10.2' };
}

/** Answers each route of the trail as the test says. */
function serve(timeline: (path: string) => unknown, extra: Record<string, unknown> = {}) {
  return vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path.startsWith('/audit/timeline')) return Promise.resolve(timeline(path));
    if (path.startsWith('/audit/summary')) return Promise.resolve(SUMMARY);
    if (path.startsWith('/audit/facets')) return Promise.resolve(FACETS);
    if (path.startsWith('/audit/views')) return Promise.resolve({ views: [], limit: 50 });
    for (const [prefix, answer] of Object.entries(extra)) {
      if (path.startsWith(prefix)) return Promise.resolve(answer);
    }
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

function mount(search: AuditSearch = {}) {
  const onSearch = vi.fn();
  const onOpenRule = vi.fn();
  const onOpenPage = vi.fn();
  const onOpenDevice = vi.fn();
  const onOpenConversation = vi.fn();
  const onOpenSession = vi.fn();
  const screenOf = (current: AuditSearch) => (
    <AuditScreen
      search={current}
      onSearch={onSearch}
      onOpenRule={onOpenRule}
      onOpenDevice={onOpenDevice}
      onOpenConversation={onOpenConversation}
      onOpenSession={onOpenSession}
      onOpenPage={onOpenPage}
      linkOf={(id) => `https://rc.local/audit/invocations/${id}`}
    />
  );
  const view = render(screenOf(search));
  return {
    ...view,
    onSearch,
    onOpenRule,
    onOpenPage,
    onOpenDevice,
    onOpenConversation,
    onOpenSession,
    /** The same screen, with the search the URL now says. */
    searchAgain: (next: AuditSearch) => view.rerender(screenOf(next)),
  };
}

const EVENT = {
  id: '01JF00000000000000000000E1',
  kind: 'device.approved',
  subjectId: 'd-1',
  subjectLabel: 'Pixel 8',
  details: {},
  at: '2026-12-05T10:00:00.000Z',
};

/** Runs a command of the screen, the way the palette and a shortcut do. */
async function run(id: string): Promise<void> {
  await act(async () => {
    await executeCommand(id, t as never);
  });
}

/** Right-clicks the row of `text`, and picks `action` from its menu. */
async function fromTheMenu(text: string, action: string): Promise<void> {
  const row = (await screen.findByText(text)).closest('tr') as HTMLElement;
  await userEvent.pointer({ keys: '[MouseRight]', target: row });
  await userEvent.click(await screen.findByRole('menuitem', { name: action }));
}

/** The screen of the trail, through what a person sees and clicks — plan 14, F2. */
describe('the audit trail screen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows one row per invocation with the command at a glance, the decision and the outcome — S-140 in small', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'invocation', invocation: anInvocation() }]));
    mount();

    expect(await screen.findByText('pnpm test')).toBeInTheDocument();
    expect(screen.getByText(t('audit.chipDecision.allowedByYou'))).toBeInTheDocument();
    const list = screen.getByRole('group', { name: t('audit.list.title') });
    expect(within(list).getByText(t('audit.chipOutcome.failed'))).toBeInTheDocument();
  });

  it('a card of the summary applies its filter — S-79', async () => {
    aViewport('desktop');
    serve(() => page([]));
    const { onSearch } = mount();

    await userEvent.click(
      within(await screen.findByRole('list', { name: t('audit.summary.label') })).getByRole(
        'button',
        { name: new RegExp(`^${t('audit.summary.denied')}`) },
      ),
    );

    expect(onSearch).toHaveBeenCalledWith({ decision: ['denied'] });
  });

  it('the session is chosen by folder, title and date, never typed — S-84', async () => {
    aViewport('desktop');
    serve(() => page([]));
    mount();

    expect(
      await screen.findByRole('option', { name: new RegExp('app · refactor the parser') }),
    ).toBeInTheDocument();
  });

  it('a group that crosses pages is one header — S-81', async () => {
    aViewport('desktop');
    serve((path) =>
      path.includes('cursor=')
        ? page([
            {
              type: 'invocation',
              invocation: anInvocation({ id: '01JF0000000000000000000003', toolUseId: 'tu-3' }),
            },
          ])
        : page([{ type: 'invocation', invocation: anInvocation() }], 'next'),
    );
    mount({ group: 'folder' });

    await userEvent.click(await screen.findByRole('button', { name: t('audit.list.loadMore') }));

    await waitFor(() => expect(screen.getAllByText('pnpm test')).toHaveLength(2));
    expect(screen.getAllByRole('heading', { name: /\/srv\/app/ })).toHaveLength(1);
  });

  it('a "load more" that fails keeps what is on screen, with the reason — S-85', async () => {
    aViewport('desktop');
    let calls = 0;
    vi.spyOn(api, 'get').mockImplementation((path: string) => {
      if (path.startsWith('/audit/timeline')) {
        calls += 1;
        return calls === 1
          ? Promise.resolve(page([{ type: 'invocation', invocation: anInvocation() }], 'next'))
          : Promise.reject({
              code: 'NETWORK_UNREACHABLE',
              messageKey: 'common.error.offline',
              params: {},
              traceId: 't',
            });
      }
      return Promise.resolve(
        path.startsWith('/audit/summary')
          ? SUMMARY
          : path.startsWith('/audit/facets')
            ? FACETS
            : { views: [], limit: 50 },
      );
    });
    mount();

    await userEvent.click(await screen.findByRole('button', { name: t('audit.list.loadMore') }));

    expect(await screen.findByText(t('common.error.offline'))).toBeInTheDocument();
    expect(screen.getByText('pnpm test')).toBeInTheDocument();
  });

  it('somebody else`s session from a link is said, with the way back — S-87', async () => {
    aViewport('desktop');
    vi.spyOn(api, 'get').mockImplementation((path: string) =>
      path.startsWith('/audit/timeline')
        ? Promise.reject({
            code: 'FORBIDDEN',
            messageKey: 'audit.error.forbidden',
            params: {},
            traceId: 't',
          })
        : Promise.resolve(
            path.startsWith('/audit/summary')
              ? SUMMARY
              : path.startsWith('/audit/facets')
                ? FACETS
                : { views: [], limit: 50 },
          ),
    );
    mount({ session: '01J0ABCDEFGHJKMNPQRSTVWXY1' });

    expect(await screen.findByText(t('audit.error.forbidden'))).toBeInTheDocument();
  });

  it('the search waits for the typing to settle, and says a term is too short — S-88', async () => {
    aViewport('desktop');
    serve(() => page([]));
    const { onSearch } = mount();

    await userEvent.type(await screen.findByLabelText(t('audit.filter.search')), 'rm');
    expect(screen.getByText(t('audit.filter.searchTooShort', { count: 3 }))).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(t('audit.filter.search')), ' -rf');
    await waitFor(() =>
      expect(onSearch).toHaveBeenLastCalledWith({ q: 'rm -rf' }, { replace: true }),
    );
  });

  it('an empty trail teaches the next step; a filtered one offers to clear — S-112', async () => {
    aViewport('desktop');
    serve(() => page([]));
    const { unmount } = mount();
    expect(await screen.findByText(t('audit.list.emptyTitle'))).toBeInTheDocument();
    unmount();

    const { onSearch } = mount({ kind: 'shell' });
    await userEvent.click(await screen.findByRole('button', { name: t('audit.filter.clearAll') }));
    expect(onSearch).toHaveBeenCalledWith({});
  });

  it('opens the story beside the list, and copies the input — S-91 in small, S-93', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'invocation', invocation: anInvocation() }]), {
      '/audit/invocations/': {
        invocation: anInvocation(),
        steps: [
          {
            entryId: 'e1',
            step: 'recorded',
            at: '2026-12-05T10:00:00.000Z',
            traceId: null,
            answeredByYou: false,
            deviceId: null,
            deviceName: null,
            ip: null,
            scope: null,
            resolvedFrom: null,
            ruleId: null,
            auto: null,
            outcome: null,
          },
          {
            entryId: 'e2',
            step: 'allowed',
            at: '2026-12-05T10:00:05.000Z',
            traceId: null,
            answeredByYou: true,
            deviceId: null,
            deviceName: null,
            ip: '198.51.100.7',
            scope: 'once',
            resolvedFrom: 'web',
            ruleId: null,
            auto: false,
            outcome: null,
          },
        ],
      },
    });
    const write = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: write } });
    mount({ open: ULID });

    expect(
      await screen.findByText(new RegExp(t('audit.detail.address', { ip: '198.51.100.7' }))),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getAllByRole('button', { name: t('audit.action.copyInput') })[0] as HTMLElement,
    );
    expect(write).toHaveBeenCalledWith(JSON.stringify({ command: 'pnpm test' }, null, 2));
  });

  it('below md, the rows are cards and opening goes to the page of the item — S-90, S-97', async () => {
    aViewport('phone');
    serve(() => page([{ type: 'invocation', invocation: anInvocation() }]));
    const { onOpenPage } = mount();

    await userEvent.click(await screen.findByText('pnpm test'));

    expect(onOpenPage).toHaveBeenCalledWith(ULID);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('has no violation the axe can find — S-113', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'invocation', invocation: anInvocation() }]));
    const { container } = mount();
    await screen.findByText('pnpm test');

    expect(await axe(container)).toHaveNoViolations();
  });

  it('the keyboard moves between rows and Enter opens one — S-82', async () => {
    aViewport('desktop');
    serve(() =>
      page([
        { type: 'invocation', invocation: anInvocation() },
        {
          type: 'invocation',
          invocation: anInvocation({
            id: '01JF0000000000000000000002',
            toolUseId: 'tu-2',
            subject: { command: 'pnpm lint' },
          }),
        },
      ]),
    );
    const { onSearch } = mount();
    const rows = await screen.findAllByRole('button', { name: /pnpm/ });

    act(() => (rows[0] as HTMLElement).focus());
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(rows[1]);
    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(rows[0]);
    await run('audit.next');
    expect(document.activeElement).toBe(rows[1]);
    await userEvent.keyboard('{Enter}');

    expect(onSearch).toHaveBeenCalledWith(
      { open: '01JF0000000000000000000002' },
      { replace: true },
    );
  });
});

/** What the rows, the panel, the commands and the live trail do — plan 14, B-19, B-21, B-24, B-25. */
describe('the audit trail screen, acted on', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('the menu of a row filters by its session, kind, tool and folder, and copies — S-83', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'invocation', invocation: anInvocation() }]));
    const write = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: write } });
    const { onSearch } = mount({ preset: 'today' });

    await fromTheMenu('pnpm test', t('audit.action.filterSession'));
    await fromTheMenu('pnpm test', t('audit.action.filterKind'));
    await fromTheMenu('pnpm test', t('audit.action.filterTool'));
    await fromTheMenu('pnpm test', t('audit.action.filterFolder'));
    await fromTheMenu('pnpm test', t('audit.action.copyInput'));
    await fromTheMenu('pnpm test', t('audit.action.copyLink'));

    expect(onSearch.mock.calls.map(([next]) => next)).toEqual([
      { preset: 'today', session: '01J0ABCDEFGHJKMNPQRSTVWXYZ' },
      { preset: 'today', kind: 'shell' },
      { preset: 'today', tool: 'Bash' },
      { preset: 'today', folder: '/srv/app' },
    ]);
    expect(write).toHaveBeenCalledWith(JSON.stringify({ command: 'pnpm test' }, null, 2));
    expect(write).toHaveBeenCalledWith(`https://rc.local/audit/invocations/${ULID}`);
  });

  it('a fact of the account is a row of its own, and opens beside the list', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'event', event: EVENT }, { type: 'mystery' }]));
    const { onSearch } = mount();

    await fromTheMenu(PIXEL, t('audit.action.open'));

    expect(onSearch).toHaveBeenCalledWith({ open: `e:${EVENT.id}` }, { replace: true });
  });

  it('the fact open is shown beside the list; one no longer on screen says so', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'event', event: EVENT }]));
    const { unmount } = mount({ open: `e:${EVENT.id}` });
    const panel = await screen.findByRole('complementary', { name: t('audit.detail.title') });
    expect(await within(panel).findByText(PIXEL)).toBeInTheDocument();
    unmount();

    mount({ open: 'e:01JF00000000000000000000E9' });
    expect(await screen.findByText(t('audit.detail.eventGoneTitle'))).toBeInTheDocument();
  });

  it('an invocation that cannot be read says why, beside the list; the panel closes — S-96', async () => {
    aViewport('desktop');
    vi.spyOn(api, 'get').mockImplementation((path: string) => {
      if (path.startsWith('/audit/invocations/')) {
        return Promise.reject(
          new AppError('AUDIT_ENTRY_NOT_FOUND', 'audit.error.entryNotFound', 't-1'),
        );
      }
      return Promise.resolve(
        path.startsWith('/audit/timeline') ? page([]) : (anEmptyTrail(path) ?? {}),
      );
    });
    const { onSearch } = mount({ open: ULID, kind: 'shell' });

    expect(await screen.findByText(t('audit.error.entryNotFound'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t('audit.detail.close') }));

    expect(onSearch).toHaveBeenCalledWith({ kind: 'shell' }, { replace: true });
  });

  it('the commands close the detail, copy its link, clear the filters and find the search — S-111', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'invocation', invocation: anInvocation() }]), {
      '/audit/invocations/': { invocation: anInvocation(), steps: [] },
    });
    const write = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: write } });
    const { onSearch } = mount({ open: ULID, kind: 'shell' });
    await screen.findByText(t('audit.detail.story'));

    await run('audit.copyLink');
    await run('audit.closeDetail');
    // The focus goes back to the row the detail was of — S-82.
    expect(document.activeElement).toBe(screen.getAllByRole('button', { name: /pnpm/ })[0]);
    await run('audit.clearFilters');
    await run('audit.focusSearch');
    await run('audit.previous');

    expect(write).toHaveBeenCalledWith(`https://rc.local/audit/invocations/${ULID}`);
    expect(onSearch).toHaveBeenCalledWith({ kind: 'shell' }, { replace: true });
    expect(onSearch).toHaveBeenCalledWith({ open: ULID });
    expect(document.activeElement).toBe(screen.getAllByRole('button', { name: /pnpm/ })[0]);
  });

  it('says how many arrived with the list open, and a click reads it again — S-106; a stale list says so', async () => {
    aViewport('desktop');
    const get = serve(() => page([{ type: 'invocation', invocation: anInvocation() }]));
    let heard: AuditFollowListener | null = null;
    vi.spyOn(follow, 'followAudit').mockImplementation((_head, listener) => {
      heard = listener;
      return () => undefined;
    });
    mount();
    await screen.findByText('pnpm test');
    await waitFor(() => expect(heard).not.toBeNull());

    act(() => heard?.onArrival({ added: 2, updated: 1, head: 'a.12.2' }));
    expect(await screen.findByText(t('audit.live.added', { count: 2 }))).toBeVisible();
    const before = get.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: t('audit.live.show') }));
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(before));

    act(() => heard?.onStale());
    expect(await screen.findByText(t('audit.live.stale'))).toBeVisible();
  });

  it('a period closed in the past is not followed — S-108', async () => {
    aViewport('desktop');
    serve(() => page([]));
    const spy = vi.spyOn(follow, 'followAudit');

    mount({ preset: 'custom', from: '2026-01-01T00:00:00.000Z', to: '2026-01-02T00:00:00.000Z' });
    await screen.findByText(t('audit.list.emptyFilteredTitle'));

    expect(spy).not.toHaveBeenCalled();
  });

  it('every selector is a choice, and choosing nothing takes the filter away — S-84', async () => {
    aViewport('desktop');
    vi.spyOn(api, 'get').mockImplementation((path: string) => {
      if (path.startsWith('/audit/facets')) {
        return Promise.resolve({
          ...FACETS,
          sessions: [{ ...FACETS.sessions[0], folder: null, title: null }],
          kinds: [...FACETS.kinds, { kind: null, count: 1, tools: [] }],
          folders: [...FACETS.folders, { folder: null, count: 1 }],
        });
      }
      return Promise.resolve(
        path.startsWith('/audit/timeline') ? page([]) : (anEmptyTrail(path) ?? {}),
      );
    });
    const user = userEvent.setup();
    const { onSearch } = mount({ kind: 'shell', folder: '/srv/app', session: SESSION });

    const session = await screen.findByLabelText(t('audit.filter.session'));
    expect(
      await within(session).findByRole('option', {
        name: new RegExp(t('audit.filter.untitled')),
      }),
    ).toBeInTheDocument();
    await user.selectOptions(session, '');
    await user.selectOptions(screen.getByLabelText(t('audit.filter.kind')), '');
    await user.selectOptions(screen.getByLabelText(t('audit.filter.folder')), '');
    await user.selectOptions(screen.getByLabelText(t('audit.filter.group')), 'folder');
    await user.selectOptions(screen.getByLabelText(t('audit.filter.sort')), 'duration:asc');
    await user.selectOptions(screen.getByLabelText(t('audit.filter.sort')), 'moment:desc');

    expect(onSearch.mock.calls.map(([next]) => next)).toEqual([
      { kind: 'shell', folder: '/srv/app' },
      { folder: '/srv/app', session: SESSION },
      { kind: 'shell', session: SESSION },
      { kind: 'shell', folder: '/srv/app', session: SESSION, group: 'folder' },
      { kind: 'shell', folder: '/srv/app', session: SESSION, sort: 'duration', order: 'asc' },
      { kind: 'shell', folder: '/srv/app', session: SESSION },
    ]);
  });

  it('the chips toggle the period, the decision and the outcome; a filter chip removes its filter — S-79', async () => {
    aViewport('desktop');
    serve(() => page([]));
    const user = userEvent.setup();
    const { onSearch } = mount({ preset: 'today', decision: ['denied'], group: 'kind' });

    await user.click(await screen.findByRole('button', { name: t('audit.period.today') }));
    await user.click(screen.getByRole('button', { name: t('audit.period.days7') }));
    await user.click(screen.getByRole('button', { name: t('audit.filterDecision.denied') }));
    await user.click(screen.getByRole('button', { name: t('audit.filterDecision.allowed') }));
    await user.click(screen.getByRole('button', { name: t('audit.filterOutcome.failed') }));
    await user.selectOptions(screen.getByLabelText(t('audit.filter.group')), 'none');
    await user.click(
      screen.getByRole('button', {
        name: t('audit.filter.remove', { filter: t('audit.filterField.decision') }),
      }),
    );
    await user.click(
      within(screen.getByRole('list', { name: t('audit.filter.active') })).getByRole('button', {
        name: t('audit.filter.clearAll'),
      }),
    );

    expect(onSearch.mock.calls.map(([next]) => next)).toEqual([
      { decision: ['denied'], group: 'kind' },
      { preset: '7d', decision: ['denied'], group: 'kind' },
      { preset: 'today', group: 'kind' },
      { preset: 'today', decision: ['denied', 'allowed'], group: 'kind' },
      { preset: 'today', decision: ['denied'], group: 'kind', outcome: ['failed'] },
      { preset: 'today', decision: ['denied'] },
      { preset: 'today', group: 'kind' },
      { group: 'kind' },
    ]);
  });

  it('a search cleared, or too short, is no search', async () => {
    aViewport('desktop');
    serve(() => page([]));
    const user = userEvent.setup();
    const { onSearch } = mount({ q: 'pnpm' });

    await user.clear(await screen.findByLabelText(t('audit.filter.search')));

    await waitFor(() => expect(onSearch).toHaveBeenLastCalledWith({}, { replace: true }));
  });

  it('an empty trail with filters offers to clear them — S-112', async () => {
    aViewport('desktop');
    serve(() => page([]));
    const { onSearch } = mount({ kind: 'shell' });
    await screen.findByText(t('audit.list.emptyFilteredTitle'));

    // The last "clear all" is the empty state's own; the first is the row of the filter chips.
    await userEvent.click(
      screen.getAllByRole('button', { name: t('audit.filter.clearAll') }).at(-1) as HTMLElement,
    );

    expect(onSearch).toHaveBeenCalledWith({});
  });

  it('every decision and outcome has its chip, a folder not recorded and a duration not measured say so — S-140', async () => {
    aViewport('desktop');
    const at = (n: number) => `01JF00000000000000000000${String(n).padStart(2, '0')}`;
    serve(() =>
      page(
        [
          anInvocation({ id: at(11), decision: { ...anInvocation().decision, state: 'denied' } }),
          anInvocation({
            id: at(12),
            outcome: { state: 'refused', durationMs: null, exitCode: null, at: null },
          }),
          anInvocation({
            id: at(13),
            outcome: { state: 'running', durationMs: null, exitCode: null, at: null },
          }),
          anInvocation({
            id: at(14),
            folder: null,
            outcome: { state: 'succeeded', durationMs: 40, exitCode: 0, at: null },
            label: { messageKey: 'sessions.tool.bash', params: { command: 'ls', big: { a: 1 } } },
          }),
        ].map((invocation) => ({ type: 'invocation', invocation })),
      ),
    );
    mount();

    const list = await screen.findByRole('group', { name: t('audit.list.title') });
    expect(await within(list).findByText(t('audit.chipDecision.denied'))).toBeInTheDocument();
    expect(within(list).getByText(t('audit.chipOutcome.refused'))).toBeInTheDocument();
    expect(within(list).getByText(t('audit.chipOutcome.running'))).toBeInTheDocument();
    expect(within(list).getByText(t('audit.chipOutcome.succeeded'))).toBeInTheDocument();
    expect(within(list).getByText(t('audit.row.noFolder'))).toBeInTheDocument();
    expect(within(list).getAllByText('—').length).toBeGreaterThan(0);
  });

  it('the story beside the list filters by its session and its folder; a key that is not one does nothing', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'invocation', invocation: anInvocation() }]), {
      '/audit/invocations/': { invocation: anInvocation(), steps: [] },
    });
    const user = userEvent.setup();
    const { onSearch } = mount({ open: ULID });
    const panel = await screen.findByRole('complementary', { name: t('audit.detail.title') });

    await user.click(
      await within(panel).findByRole('button', { name: t('audit.action.filterSession') }),
    );
    await user.click(within(panel).getByRole('button', { name: t('audit.action.filterFolder') }));
    const row = screen.getAllByRole('button', { name: /pnpm/ })[0] as HTMLElement;
    act(() => row.focus());
    await user.keyboard('x');

    expect(onSearch.mock.calls.map(([next]) => next)).toEqual([
      { open: ULID, session: '01J0ABCDEFGHJKMNPQRSTVWXYZ' },
      { open: ULID, folder: '/srv/app' },
    ]);
    expect(document.activeElement).toBe(row);
  });

  it('the link of a fact is copied from its menu; a move with no rows does nothing', async () => {
    aViewport('desktop');
    serve(() => page([{ type: 'event', event: EVENT }]));
    const write = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: write } });
    mount();

    await fromTheMenu(PIXEL, t('audit.action.copyLink'));

    expect(write).toHaveBeenCalledWith(`https://rc.local/audit/invocations/e:${EVENT.id}`);
  });

  it('a move with no rows to move to does nothing', async () => {
    aViewport('desktop');
    serve(() => page([]));
    mount();
    await screen.findByText(t('audit.list.emptyTitle'));

    await run('audit.next');

    expect(document.activeElement).toBe(document.body);
  });

  it('a new filter drops the answer still coming for the one before — S-78', async () => {
    aViewport('desktop');
    let late: (page: unknown) => void = () => undefined;
    vi.spyOn(api, 'get').mockImplementation((path: string) => {
      if (path.startsWith('/audit/timeline') && path.includes('kind=shell')) {
        return new Promise((resolve) => (late = resolve));
      }
      if (path.startsWith('/audit/timeline')) {
        return Promise.resolve(
          page([
            { type: 'invocation', invocation: anInvocation({ subject: { command: 'pnpm lint' } }) },
          ]),
        );
      }
      return Promise.resolve(anEmptyTrail(path) ?? {});
    });
    const { searchAgain } = mount({ kind: 'shell' });

    searchAgain({ kind: 'search' });
    expect(await screen.findByText('pnpm lint')).toBeInTheDocument();
    act(() => late(page([{ type: 'invocation', invocation: anInvocation() }])));

    await waitFor(() => expect(screen.queryByText('pnpm test')).toBeNull());
    expect(screen.getByText('pnpm lint')).toBeInTheDocument();
  });

  it('the control that closes the detail is named and has its tooltip — S-110', async () => {
    aViewport('desktop');
    serve(() => page([]), { '/audit/invocations/': { invocation: anInvocation(), steps: [] } });
    mount({ open: ULID });

    expect(await screen.findByRole('button', { name: t('audit.detail.close') })).toHaveAttribute(
      'title',
      t('audit.detail.close'),
    );
  });

  it('while each region reads, it keeps its place and says it is reading — S-86', async () => {
    aViewport('desktop');
    vi.spyOn(api, 'get').mockImplementation(() => new Promise(() => undefined));
    mount({ open: ULID });

    expect(await screen.findByRole('list', { name: t('audit.summary.label') })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(screen.getByRole('status', { name: t('audit.list.loading') })).toBeInTheDocument();
    expect(screen.getByText(t('audit.detail.loading'))).toBeInTheDocument();
  });

  it('opens the conversation the invocation ran in, at the call; without one, says why — S-119, S-122', async () => {
    aViewport('desktop');
    serve(() => page([]), { '/audit/invocations/': { invocation: anInvocation(), steps: [] } });
    const user = userEvent.setup();
    const { onOpenConversation, unmount } = mount({ open: ULID });

    await user.click(
      await screen.findByRole('button', { name: t('audit.action.openConversation') }),
    );
    expect(onOpenConversation).toHaveBeenCalledWith({
      folder: '/srv/app',
      conversation: { engine: 'claude', id: 'c-1' },
      toolUseId: 'tu-1',
    });
    unmount();

    vi.restoreAllMocks();
    serve(() => page([]), {
      '/audit/invocations/': { invocation: anInvocation({ conversation: null }), steps: [] },
    });
    mount({ open: ULID });
    expect(await screen.findByText(t('audit.detail.noConversation'))).toBeVisible();
    expect(screen.queryByRole('button', { name: t('audit.action.openConversation') })).toBeNull();
  });

  it('shows what a call that wrote a file changed, from the trail, and opens its live session — S-123', async () => {
    aViewport('desktop');
    const edit = anInvocation({ kind: 'file.edit', subject: { paths: ['/srv/app/a.ts'] } });
    let failing = true;
    vi.spyOn(api, 'get').mockImplementation((path: string) => {
      if (path.endsWith('/diff')) {
        if (failing) {
          failing = false;
          return Promise.reject(
            new AppError('SERVICE_UNAVAILABLE', 'common.error.unexpected', 't'),
          );
        }
        return Promise.resolve({
          path: '/srv/app/a.ts',
          kind: 'file.edit',
          pending: false,
          scope: 'edit',
          before: { state: 'unavailable', reason: 'noSnapshot' },
          after: { state: 'unavailable', reason: 'laterWrite' },
          hunks: [
            {
              id: 'h1',
              oldStart: 1,
              oldLines: 1,
              newStart: 1,
              newLines: 1,
              lines: [
                { kind: 'removed', text: 'one' },
                { kind: 'added', text: 'two' },
              ],
            },
          ],
        });
      }
      if (path.startsWith('/audit/invocations/')) {
        return Promise.resolve({ invocation: edit, steps: [], sessionLive: true });
      }
      return Promise.resolve(
        path.startsWith('/audit/timeline') ? page([]) : (anEmptyTrail(path) ?? {}),
      );
    });
    const user = userEvent.setup();
    const { onOpenSession } = mount({ open: ULID });

    await user.click(await screen.findByRole('button', { name: t('audit.diff.show') }));
    await user.click(await screen.findByRole('button', { name: t('common.action.retry') }));
    expect(await screen.findByText(t('audit.diff.fromTrail'))).toBeVisible();
    expect(screen.getByText('two')).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('audit.diff.openSession') }));

    expect(onOpenSession).toHaveBeenCalledWith({
      folder: '/srv/app',
      sessionId: '01J0ABCDEFGHJKMNPQRSTVWXYZ',
    });
  });

  it('a call that wrote no file offers no diff', async () => {
    aViewport('desktop');
    serve(() => page([]), { '/audit/invocations/': { invocation: anInvocation(), steps: [] } });
    mount({ open: ULID });

    await screen.findByText(t('audit.detail.story'));
    expect(screen.queryByRole('button', { name: t('audit.diff.show') })).toBeNull();
  });
});
