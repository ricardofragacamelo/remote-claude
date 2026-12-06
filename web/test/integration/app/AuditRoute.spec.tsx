import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { auditLinkOf } from '@/app/AuditRoute';
import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { navigation } from '@/shared/lib/navigation';
import { mountApp } from '../../support/app';
import { AN_INVOCATION_ID, anEmptyTrail, anInvocation } from '../../support/audit-trail';
import { translator } from '../../support/render';
import { aViewport } from '../../support/viewport';

const t = translator('en');
/** How the fact of the approved phone reads, in its row. */
const PIXEL = t('audit.eventKind.deviceApproved', { subject: 'Pixel 8' });
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

const ruled = anInvocation({
  decision: {
    state: 'allowed',
    auto: true,
    ruleId: 'rule_1',
    scope: 'always',
    resolvedFrom: null,
    deviceId: null,
    at: '2026-09-24T12:00:00.000Z',
  },
});

const revokedRule = {
  id: 'rule_1',
  scope: 'always',
  kind: 'file.write',
  toolName: 'file.write',
  pattern: 'file.write(/workspace/summary.md)',
  engine: null,
  disabled: null,
  decision: 'allow',
  projectPath: null,
  grantedBy: 'auth|42',
  grantedAt: '2026-09-20T10:00:00.000Z',
  expiresAt: '2026-12-19T10:00:00.000Z',
  status: 'revoked',
  revokedAt: '2026-09-24T13:00:00.000Z',
  etag: '"etag-1"',
  expiryCeiling: '2027-09-20T10:00:00.000Z',
};

/** The trail answering with these items, and every other route of the frame quiet. */
function serve(items: unknown[] = [], extra: (path: string) => unknown = () => undefined) {
  return vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path.startsWith('/audit/timeline')) {
      return Promise.resolve({ items, nextCursor: null, head: 'a.1.0' });
    }
    return Promise.resolve(
      extra(path) ?? anEmptyTrail(path) ?? { entries: [], events: [], nextCursor: null },
    );
  });
}

/** `/audit` and its item pages, reached by their links alone — which is what routes are for. */
function mountAt(url: string) {
  const mounted = mountApp(url);

  return { ...mounted, location: () => mounted.router.state.location };
}

describe('the audit route', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    aViewport('desktop');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('asks an anonymous visitor to sign in, and reads nothing first', async () => {
    vi.spyOn(authService, 'renewSession').mockRejectedValue(new Error('no cookie'));
    const get = vi.spyOn(api, 'get');

    mountAt('/audit');

    expect(await screen.findByText(t('auth.signIn.title'))).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('comes back to the filtered trail, or to the invocation, after signing in — S-43, S-76', async () => {
    vi.spyOn(authService, 'renewSession').mockRejectedValue(new Error('no cookie'));
    const login = vi
      .spyOn(authService, 'beginLogin')
      .mockResolvedValue('https://provider.test/authorize');
    vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);

    mountAt(`/audit/invocations/${AN_INVOCATION_ID}`);
    await userEvent.click(await screen.findByRole('button', { name: t('auth.signIn.action') }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith(`/audit/invocations/${AN_INVOCATION_ID}`);
    });
  });

  it('reads the trail with the filters the link carries, an older link too — the URL is the state', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    const get = serve();

    mountAt('/audit?toolName=Bash&decision=denied&preset=7d');

    expect(await screen.findByText(t('audit.list.emptyFilteredTitle'))).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(
      expect.stringMatching(/^\/audit\/timeline\?tool=Bash&decision=denied&from=/),
    );
    expect(screen.getByRole('heading', { name: t('audit.screen.title') })).toBeInTheDocument();
  });

  it('puts a filter chosen in the URL, and reads the trail again with it — S-76', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    const get = serve();
    const user = userEvent.setup();
    const mounted = mountAt('/audit');
    await screen.findByText(t('audit.list.emptyTitle'));

    await user.click(screen.getByRole('button', { name: t('audit.filterDecision.denied') }));

    await waitFor(() => {
      expect(mounted.location().search).toEqual({ decision: ['denied'] });
    });
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith(
        expect.stringMatching(/^\/audit\/timeline\?.*decision=denied/),
      );
    });
  });

  it('opens the rule that answered from the menu of the row — S-50, S-83', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    const get = serve([{ type: 'invocation', invocation: ruled }], (path) => {
      if (path.includes('/permission-rules/summary')) {
        return {
          byStatus: { active: 0, expired: 0, revoked: 1, disabled: 0 },
          byDecision: { allow: 0, deny: 0 },
          byScope: { project: 0, always: 0 },
          expiringBefore: 0,
        };
      }
      if (path.includes('/permission-rules/rule_1/invocations')) {
        return { invocations: [], nextCursor: null };
      }
      if (path.includes('/history')) {
        return { events: [] };
      }
      if (path.endsWith('/permission-rules/rule_1')) {
        return revokedRule;
      }
      return path.startsWith('/permission-rules') ? { rules: [], nextCursor: null } : undefined;
    });
    const user = userEvent.setup();
    const mounted = mountAt('/audit');

    const row = (await screen.findByText('pnpm test')).closest('tr') as HTMLElement;
    await user.pointer({ keys: '[MouseRight]', target: row });
    await user.click(await screen.findByRole('menuitem', { name: t('audit.action.openRule') }));

    await waitFor(() => {
      expect(mounted.location().pathname).toBe('/rules/rule_1');
    });
    expect(get).toHaveBeenCalledWith('/permission-rules/rule_1');
  });

  it('lives in its own screen of the frame, with its help — S-136', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve();

    mountAt('/audit');

    expect(
      await screen.findByRole('heading', { level: 1, name: t('audit.screen.title') }),
    ).toBeVisible();
    expect(screen.getByText(t('audit.screen.purpose'))).toBeVisible();
    expect(screen.getByRole('button', { name: t('help.panel.open') })).toBeVisible();
  });

  it('opens an invocation at its permanent address, with the way back — S-96', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve([], (path) =>
      path.startsWith('/audit/invocations/') ? { invocation: ruled, steps: [] } : undefined,
    );
    const user = userEvent.setup();
    const mounted = mountAt(`/audit/invocations/${AN_INVOCATION_ID}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: t('audit.detail.title') }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('audit.detail.back') }));

    await waitFor(() => {
      expect(mounted.location().pathname).toBe('/audit');
    });
  });

  it('opens a fact of the account at its permanent address', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve([], (path) =>
      path.startsWith('/audit/events/')
        ? {
            event: {
              id: 'E1',
              kind: 'device.approved',
              subjectId: 'd-1',
              subjectLabel: 'Pixel 8',
              at: '2026-12-05T10:00:00.000Z',
              details: {},
            },
          }
        : undefined,
    );

    mountAt('/audit/events/E1');

    expect(
      await screen.findByRole('heading', { level: 1, name: t('audit.event.title') }),
    ).toBeVisible();
  });

  it('the link of an item is its permanent address', () => {
    expect(auditLinkOf('01JF', 'https://rc.local')).toBe('https://rc.local/audit/invocations/01JF');
    expect(auditLinkOf('e:E 1', 'https://rc.local')).toBe('https://rc.local/audit/events/E%201');
  });

  it('leads to the rules from the navigation, lit on the trail — S-90', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve();
    const user = userEvent.setup();
    const mounted = mountAt('/audit?decision=allowed');

    expect(await screen.findByRole('link', { name: t('navigation.entry.audit') })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(screen.getByRole('link', { name: t('navigation.entry.rules') }));

    await waitFor(() => {
      expect(mounted.location().pathname).toBe('/rules');
    });
  });

  it.each(['light', 'dark'] as const)(
    'has no accessibility violation, with the detail and the help open, in the %s theme — S-113',
    async (theme) => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
      serve([{ type: 'invocation', invocation: ruled }], (path) =>
        path.startsWith('/audit/invocations/') ? { invocation: ruled, steps: [] } : undefined,
      );
      const user = userEvent.setup();
      const { container } = mountAt(`/audit?open=${AN_INVOCATION_ID}`);
      await screen.findByText(t('audit.detail.story'));
      await user.click(screen.getByRole('button', { name: t('help.panel.open') }));
      await screen.findByText(t('audit.help.glossaryHeading'));

      expect(await axe(container)).toHaveNoViolations();
      document.documentElement.classList.remove('dark');
    },
  );

  it.each(['en', 'pt-BR'] as const)(
    'has its help in %s: the words, why the record comes first, the retention, what is not kept — S-109',
    async (locale) => {
      const tr = translator(locale);
      vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
      serve();
      const user = userEvent.setup();
      mountApp('/audit', locale);

      await user.click(await screen.findByRole('button', { name: tr('help.panel.open') }));

      // The facts, the diff, the rule and the export too — S-139.
      for (const part of [
        'glossary',
        'recordedFirst',
        'retention',
        'answerer',
        'facts',
        'diff',
        'rules',
        'exporting',
      ]) {
        expect(await screen.findByText(tr(`audit.help.${part}Heading`))).toBeVisible();
      }
    },
  );

  it('below md, a row opens the page of its item — S-97', async () => {
    aViewport('phone');
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve([
      { type: 'invocation', invocation: ruled },
      {
        type: 'event',
        event: {
          id: 'E1',
          kind: 'device.approved',
          subjectId: 'd-1',
          subjectLabel: 'Pixel 8',
          details: {},
          at: '2026-12-05T10:00:00.000Z',
        },
      },
    ]);
    const user = userEvent.setup();
    const mounted = mountAt('/audit');

    await screen.findByText(PIXEL);
    const scroller = () => document.querySelector('[data-screen-scroll]') as HTMLElement;
    scroller().scrollTop = 240;
    await user.click(screen.getByText(PIXEL));
    await waitFor(() => expect(mounted.location().pathname).toBe('/audit/events/E1'));
    mounted.router.history.back();
    // Back on the list, it is where it was — S-97.
    await waitFor(() => expect(scroller().scrollTop).toBe(240));
    await user.click(await screen.findByText('pnpm test'));
    await waitFor(() =>
      expect(mounted.location().pathname).toBe(`/audit/invocations/${AN_INVOCATION_ID}`),
    );
  });

  it('from the page of an invocation, filters the trail by its session or its folder', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve([], (path) =>
      path.startsWith('/audit/invocations/') ? { invocation: ruled, steps: [] } : undefined,
    );
    const user = userEvent.setup();
    const mounted = mountAt(`/audit/invocations/${AN_INVOCATION_ID}`);

    const write = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: write } });
    await user.click(await screen.findByRole('button', { name: t('audit.action.copyLink') }));
    expect(await screen.findByRole('button', { name: t('audit.detail.copied') })).toBeVisible();
    expect(write).toHaveBeenCalledWith(auditLinkOf(AN_INVOCATION_ID));
    await user.click(screen.getByRole('button', { name: t('audit.action.filterFolder') }));
    await waitFor(() => expect(mounted.location().search).toEqual({ folder: '/srv/app' }));
    mounted.router.history.back();
    await user.click(await screen.findByRole('button', { name: t('audit.action.filterSession') }));
    await waitFor(() => expect(mounted.location().search).toEqual({ session: ruled.sessionId }));
  });

  it('a page whose item the retention took says so; one that failed offers to try again — S-95', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    let attempts = 0;
    serve([], (path) => {
      if (path.startsWith('/audit/invocations/')) {
        return Promise.reject(
          new AppError('AUDIT_ENTRY_PURGED', 'audit.error.entryPurged', 't-1', { days: 90 }),
        );
      }
      if (path.startsWith('/audit/events/E0')) {
        return Promise.reject(
          new AppError('AUDIT_ENTRY_PURGED', 'audit.error.entryPurged', 't-3', { days: 90 }),
        );
      }
      if (path.startsWith('/audit/events/')) {
        attempts += 1;
        return Promise.reject(
          new AppError('SERVICE_UNAVAILABLE', 'common.error.unexpected', 't-2'),
        );
      }
      return undefined;
    });
    const user = userEvent.setup();
    const { unmount } = mountAt(`/audit/invocations/${AN_INVOCATION_ID}`);
    expect(await screen.findByText(t('audit.detail.purgedTitle'))).toBeVisible();
    unmount();
    const purged = mountAt('/audit/events/E0');
    expect(await screen.findByText(t('audit.detail.purgedTitle'))).toBeVisible();
    purged.unmount();

    const mounted = mountAt('/audit/events/E1');
    await user.click(await screen.findByRole('button', { name: t('common.action.retry') }));
    await waitFor(() => expect(attempts).toBe(2));
    await user.click(screen.getByRole('button', { name: t('audit.detail.back') }));
    await waitFor(() => expect(mounted.location().pathname).toBe('/audit'));
  });

  it('from the page of an invocation, opens its conversation in the panel of its folder — S-119', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve([], (path) =>
      path.startsWith('/audit/invocations/') ? { invocation: ruled, steps: [] } : undefined,
    );
    const user = userEvent.setup();
    const mounted = mountAt(`/audit/invocations/${AN_INVOCATION_ID}`);

    await user.click(
      await screen.findByRole('button', { name: t('audit.action.openConversation') }),
    );

    await waitFor(() => expect(mounted.location().pathname).toBe('/workbench'));
    expect(mounted.location().search).toMatchObject({
      folder: '/srv/app',
      conversation: 'claude:c-1',
      around: 'tu-1',
    });
  });

  it('from the page of a fact of a phone, opens the phone on the devices screen — B-26', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve([], (path) =>
      path.startsWith('/audit/events/')
        ? {
            event: {
              id: 'E1',
              kind: 'device.approved',
              subjectId: 'dev_1',
              subjectLabel: 'Pixel 8',
              details: {},
              at: '2026-12-05T10:00:00.000Z',
            },
          }
        : undefined,
    );
    const user = userEvent.setup();
    const mounted = mountAt('/audit/events/E1');

    await user.click(await screen.findByRole('button', { name: t('audit.event.openDevice') }));

    await waitFor(() => expect(mounted.location().pathname).toBe('/devices'));
    expect(mounted.location().search).toMatchObject({ device: 'dev_1', status: 'all' });
  });

  it('from the page of an invocation with its session live, opens the session — S-123', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    const edit = anInvocation({ kind: 'file.write' });
    serve([], (path) =>
      path.startsWith('/audit/invocations/')
        ? { invocation: edit, steps: [], sessionLive: true }
        : undefined,
    );
    const user = userEvent.setup();
    const mounted = mountAt(`/audit/invocations/${AN_INVOCATION_ID}`);

    await user.click(await screen.findByRole('button', { name: t('audit.diff.openSession') }));

    await waitFor(() => expect(mounted.location().pathname).toBe('/workbench'));
    expect(mounted.location().search).toMatchObject({
      folder: '/srv/app',
      session: edit.sessionId,
    });
  });

  it('opens the invocation of a tool card by its pair; a pair not written yet offers to try again — S-137, S-138', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    let written = false;
    serve([], (path) => {
      if (path.startsWith('/audit/invocations?')) {
        return written
          ? { invocation: ruled, steps: [] }
          : Promise.reject(new AppError('AUDIT_ENTRY_NOT_FOUND', 'audit.error.entryNotFound', 't'));
      }
      return undefined;
    });
    const user = userEvent.setup();
    mountAt(`/audit/calls/${ruled.sessionId}/tu-1`);

    expect(await screen.findByText(t('audit.error.entryNotFound'))).toBeVisible();
    written = true;
    await user.click(screen.getByRole('button', { name: t('common.action.retry') }));

    expect(await screen.findByText(t('audit.detail.story'))).toBeVisible();
    expect(api.get).toHaveBeenCalledWith(
      `/audit/invocations?sessionId=${ruled.sessionId}&toolUseId=tu-1`,
    );
  });

  it('an invocation alone, with no tool use, opens its conversation without a call to show', async () => {
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    serve([], (path) =>
      path.startsWith('/audit/invocations/')
        ? { invocation: { ...ruled, toolUseId: null }, steps: [] }
        : undefined,
    );
    const user = userEvent.setup();
    const mounted = mountAt(`/audit/invocations/${AN_INVOCATION_ID}`);

    await user.click(
      await screen.findByRole('button', { name: t('audit.action.openConversation') }),
    );

    await waitFor(() => expect(mounted.location().pathname).toBe('/workbench'));
    expect(mounted.location().search).not.toHaveProperty('around');
  });
});
