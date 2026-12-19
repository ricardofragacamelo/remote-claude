import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InstallationSettingsSection, engineSettingTexts } from '@/features/installation-settings';
import {
  AUDIENCE,
  COST,
  DATABASE_URL,
  LOG_LEVEL,
  OPERATORS,
  PERMISSION_TIMEOUT,
  POSTGRES_PASSWORD,
  REMINDER,
  RULE_MAX,
  SESSIONS,
  TIMEOUT,
  aSetting,
  aView,
  fakeInstallationSettingsApi,
  refusal,
  theView,
} from '../../../support/installation-settings';
import {
  group,
  mountSection,
  nameOf,
  row,
  rowNames,
  rows,
  titleOf,
} from '../../../support/installation-settings-screen';
import { render, translator } from '../../../support/render';
import { aViewport } from '../../../support/viewport';

const t = translator('en');

describe('the "Environment variables" section — ADR-033', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  describe('the four states', () => {
    it('says it is loading, then shows the groups', async () => {
      fakeInstallationSettingsApi(theView());
      render(<InstallationSettingsSection />);

      expect(
        screen.getByRole('status', { name: t('installationSettings.section.loading') }),
      ).toBeVisible();
      expect(
        screen.getByRole('button', { name: new RegExp(t('installationSettings.envFile.open')) }),
      ).toBeDisabled();
      expect(
        await screen.findByRole('button', {
          name: (name) => name.startsWith(titleOf('workflows')),
        }),
      ).toBeVisible();
      expect(screen.getByText(t('installationSettings.section.purpose'))).toBeVisible();
    });

    it('says what went wrong, and tries again', async () => {
      let attempt = 0;
      fakeInstallationSettingsApi(theView(), {
        get: () => {
          attempt += 1;
          return attempt === 1
            ? refusal('NETWORK_UNREACHABLE', 'common.error.offline')
            : () => Promise.resolve(theView());
        },
      });
      const user = userEvent.setup();
      render(<InstallationSettingsSection />);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(t('common.error.offline'));
      await user.click(within(alert).getByRole('button', { name: t('common.action.retry') }));

      expect(
        await screen.findByRole('button', {
          name: (name) => name.startsWith(titleOf('workflows')),
        }),
      ).toBeVisible();
    });

    it('shows the empty state with a way back when the list has nothing', async () => {
      fakeInstallationSettingsApi(aView([]));
      render(<InstallationSettingsSection />);

      expect(await screen.findByText(t('installationSettings.empty.title'))).toBeVisible();
      expect(screen.getByText(t('installationSettings.toolbar.total', { total: 0 }))).toBeVisible();
    });
  });

  describe('each variable — S-83, S-135', () => {
    it('shows its friendly name, the variable to copy, what it is for, its value and where it comes from — S-83', async () => {
      fakeInstallationSettingsApi(theView());
      const writeText = vi.fn().mockResolvedValue(undefined);
      const user = await mountSection();
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      await user.click(group('workflows'));
      const cost = row('workflowMaxCostUsd');

      expect(
        within(cost).getByRole('heading', { level: 4, name: nameOf('workflowMaxCostUsd') }),
      ).toBeVisible();
      expect(within(cost).getByText(COST.key)).toBeVisible();
      expect(within(cost).getByText(t('envVars.help.workflowMaxCostUsd'))).toBeVisible();
      expect(within(cost).getByText(t('installationSettings.source.database'))).toBeVisible();
      expect(within(cost).getByText(t('installationSettings.apply.runtime'))).toBeVisible();
      expect(
        within(cost).getByRole('textbox', {
          name: t('installationSettings.row.valueOf', { name: nameOf('workflowMaxCostUsd') }),
        }),
      ).toHaveValue('5');
      expect(
        within(cost).getByText(t('installationSettings.detail.environment', { value: '10' })),
      ).toBeVisible();

      await user.click(
        within(cost).getByRole('button', {
          name: t('installationSettings.row.copyKey', { key: COST.key }),
        }),
      );

      expect(writeText).toHaveBeenCalledWith(COST.key);
      expect(
        await within(cost).findByRole('button', { name: t('installationSettings.row.keyCopied') }),
      ).toBeVisible();
    });

    it('names the origin on every row, always visible, and what keeps a stored value out of force — S-135', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(
        screen.getByRole('button', { name: t('installationSettings.toolbar.openAll') }),
      );

      const origins: [string, string][] = [
        ['workflowMaxCostUsd', 'database'],
        ['workflowMaxTimeout', 'environment'],
        ['logLevel', 'default'],
        ['permissionTimeoutMs', 'commandLine'],
      ];
      for (const [id, source] of origins) {
        expect(
          within(row(id)).getByText(t(`installationSettings.source.${source}`)),
          id,
        ).toBeVisible();
      }
      expect(rowNames()).toHaveLength(theView().settings.length);
      for (const item of rows()) {
        const sources = ['commandLine', 'database', 'environment', 'default'].map((source) =>
          t(`installationSettings.source.${source}`),
        );
        expect(sources.some((label) => within(item).queryByText(label) !== null)).toBe(true);
      }

      const overridden = row('permissionTimeoutMs');
      expect(
        within(overridden).getByText(t('installationSettings.shadow.commandLine')),
      ).toBeVisible();
      expect(
        within(overridden).getByText(t('installationSettings.detail.inEffect', { value: '60000' })),
      ).toBeVisible();
      expect(
        within(overridden).getByText(
          t('installationSettings.detail.commandLine', { value: '60000' }),
        ),
      ).toBeVisible();
    });

    it('says a stored value is ignored when the backend started with --env-only — S-135, S-136', async () => {
      fakeInstallationSettingsApi(
        aView(
          [
            aSetting({
              storedValue: '5',
              revision: '1',
              environmentValue: '10',
              effectiveValue: '10',
              source: 'environment',
              shadowedBy: 'envOnly',
            }),
          ],
          {
            tableIgnored: true,
          },
        ),
      );
      const user = await mountSection();
      await user.click(group('workflows'));

      expect(
        within(row('workflowMaxCostUsd')).getByText(t('installationSettings.shadow.envOnly')),
      ).toBeVisible();
      expect(screen.getByText(t('installationSettings.callout.envOnlyTitle'))).toBeVisible();
      expect(screen.getByText(t('installationSettings.callout.envOnly'))).toBeVisible();
    });

    it('marks a changed row, and a pending one with its badge', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('openidConnect'));

      const audience = row('oidcAudience');
      expect(within(audience).getByText(t('installationSettings.badge.pending'))).toBeVisible();
      expect(within(audience).getByText(t('installationSettings.apply.restart'))).toBeVisible();
      expect(
        within(audience).getByText(
          t('installationSettings.detail.inEffect', { value: 'remote-claude' }),
        ),
      ).toBeVisible();
    });
  });

  describe('the groups as accordions — S-84, S-139, S-140', () => {
    it('opens the group a link names, and brings it into view — plan 37, B-15', async () => {
      fakeInstallationSettingsApi(theView());
      const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
      render(<InstallationSettingsSection group="sessions" />);

      expect(
        await screen.findByRole('button', { name: (name) => name.startsWith(titleOf('sessions')) }),
      ).toHaveAttribute('aria-expanded', 'true');
      expect(group('workflows')).toHaveAttribute('aria-expanded', 'false');
      await waitFor(() => {
        expect(scroll).toHaveBeenCalledTimes(1);
      });
      expect(scroll.mock.contexts[0]).toBe(document.getElementById('settings-group-sessions'));
    });

    it('shows each group closed, with its title, its count, how many changed and what it is for — S-84', async () => {
      fakeInstallationSettingsApi(theView());
      await mountSection();

      const workflows = group('workflows');
      expect(workflows).toHaveAttribute('aria-expanded', 'false');
      expect(workflows).toHaveTextContent(t('envVars.groupHelp.workflows'));
      expect(
        screen.getAllByText(t('installationSettings.group.changed', { count: 1 })),
      ).toHaveLength(2);
      expect(screen.getByText(t('installationSettings.group.changed', { count: 2 }))).toBeVisible();
      expect(
        screen.getAllByText(t('installationSettings.group.count', { count: 2 })).length,
      ).toBeGreaterThan(0);
      expect(
        screen.getByText(t('installationSettings.group.count', { count: 4 })),
      ).toBeInTheDocument();
      // Sessions has nothing changed: no badge for it.
      expect(screen.getAllByText(/ changed$/)).toHaveLength(3);
      expect(rowNames()).toEqual([]);
      expect(
        screen.getByText(t('installationSettings.toolbar.total', { total: 11 })),
      ).toBeVisible();
    });

    it('opens and closes by the mouse and by Enter or Space, and all at once — S-139', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();

      await user.click(group('sessions'));
      expect(group('sessions')).toHaveAttribute('aria-expanded', 'true');
      expect(
        document.getElementById(group('sessions').getAttribute('aria-controls') ?? ''),
      ).toContainElement(row('sessionMaxConcurrent'));
      await user.click(group('sessions'));
      expect(group('sessions')).toHaveAttribute('aria-expanded', 'false');

      group('workflows').focus();
      await user.keyboard('{Enter}');
      expect(group('workflows')).toHaveAttribute('aria-expanded', 'true');
      await user.keyboard(' ');
      expect(group('workflows')).toHaveAttribute('aria-expanded', 'false');

      await user.click(
        screen.getByRole('button', { name: t('installationSettings.toolbar.openAll') }),
      );
      for (const id of [
        'workflows',
        'sessions',
        'openidConnect',
        'logsAndDiagnostics',
        'postgresql',
        'permission',
      ]) {
        expect(group(id), id).toHaveAttribute('aria-expanded', 'true');
      }
      await user.click(
        screen.getByRole('button', { name: t('installationSettings.toolbar.closeAll') }),
      );
      expect(rowNames()).toEqual([]);
    });

    it('explains the group in a tip, by the mouse and by the focus, closed by Esc — S-140', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      const about = screen.getByRole('button', {
        name: t('installationSettings.group.about', { group: titleOf('sessions') }),
      });

      await user.hover(about);
      const tip = await screen.findByRole('tooltip');
      expect(tip).toHaveTextContent(t('installationSettings.group.what'));
      expect(tip).toHaveTextContent(t('envVars.groupHelp.sessions'));
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('tooltip')).toBeNull();
      });
      await user.unhover(about);

      act(() => {
        about.blur();
        about.focus();
      });
      expect(await screen.findByRole('tooltip')).toHaveTextContent(t('envVars.groupHelp.sessions'));
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('tooltip')).toBeNull();
      });
      expect(group('sessions')).toHaveAttribute('aria-expanded', 'false');
    });

    it('takes the title and the explanation of an engine’s own group from the engine', async () => {
      const remove = engineSettingTexts.register({
        id: 'acme',
        position: 100,
        textOf: (field, id) => `acme ${field} ${id}`,
      });
      fakeInstallationSettingsApi(
        aView([COST, aSetting({ key: 'ACME_HOME', id: 'home', group: 'own', engine: 'acme' })]),
      );
      try {
        const user = await mountSection();
        const own = screen.getByRole('button', {
          name: (name) => name.startsWith('acme group own'),
        });
        expect(own).toHaveTextContent('acme groupHelp own');
        await user.click(own);
        expect(screen.getByRole('listitem', { name: 'acme name home' })).toHaveTextContent(
          'acme help home',
        );
      } finally {
        remove();
      }
    });
  });

  describe('finding a variable — S-85, S-86, S-87, S-138, S-141', () => {
    it.each([
      ['the friendly name', 'Cost ceiling', ['workflowMaxCostUsd']],
      ['the variable', 'rc_session_max', ['sessionMaxConcurrent']],
      ['what it is for', 'trace, debug, info', ['logLevel']],
    ])(
      'finds by %s, opening the groups with results and hiding the rest — S-85, S-141',
      async (_how, query, ids) => {
        fakeInstallationSettingsApi(theView());
        const user = await mountSection();

        await user.type(
          screen.getByRole('searchbox', { name: t('installationSettings.toolbar.search') }),
          query,
        );

        expect(rowNames()).toEqual(ids.map((id) => nameOf(id)));
        expect(screen.getAllByRole('button', { expanded: true })).toHaveLength(1);
        expect(
          screen.getByText(t('installationSettings.toolbar.shown', { shown: 1, total: 11 })),
        ).toBeVisible();
        expect(
          screen.getByRole('button', { name: t('installationSettings.toolbar.openAll') }),
        ).toBeDisabled();
        expect(
          screen.getByRole('button', { name: t('installationSettings.toolbar.closeAll') }),
        ).toBeDisabled();
      },
    );

    it('finds in Portuguese, accents ignored — S-85', async () => {
      const pt = translator('pt-BR');
      fakeInstallationSettingsApi(theView());
      const user = await mountSection('pt-BR');

      await user.type(
        screen.getByRole('searchbox', { name: pt('installationSettings.toolbar.search') }),
        'sessoes simultaneas',
      );

      expect(rowNames()).toEqual([nameOf('sessionMaxConcurrent', pt)]);
      expect(group('sessions', pt)).toHaveAttribute('aria-expanded', 'true');
    });

    it.each([
      [
        'changed',
        [
          'workflowMaxCostUsd',
          'oidcAudience',
          'permissionRuleMaxLifetimeMs',
          'permissionTimeoutMs',
        ],
      ],
      [
        'runtime',
        [
          'workflowMaxCostUsd',
          'workflowMaxTimeout',
          'sessionMaxConcurrent',
          'logLevel',
          'permissionRuleMaxLifetimeMs',
          'permissionTimeoutMs',
        ],
      ],
      ['restart', ['oidcAudience']],
      [
        'file',
        ['databaseUrl', 'postgresPassword', 'operatorSubs', 'permissionRuleReminderIntervalMs'],
      ],
      ['rejected', ['permissionRuleMaxLifetimeMs']],
      ['commandLine', ['permissionTimeoutMs']],
      ['database', ['workflowMaxCostUsd']],
      ['default', ['logLevel', 'permissionRuleReminderIntervalMs']],
    ])('filters by "%s" — S-86, S-138', async (filter, ids) => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();

      await user.selectOptions(
        screen.getByRole('combobox', { name: t('installationSettings.toolbar.filter') }),
        t(`installationSettings.filter.${filter}`),
      );

      expect(rowNames()).toEqual(ids.map((id) => nameOf(id)));
    });

    it('filters by the environment too — S-138', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();

      await user.selectOptions(
        screen.getByRole('combobox', { name: t('installationSettings.toolbar.filter') }),
        'environment',
      );

      expect(rowNames()).toContain(nameOf('workflowMaxTimeout'));
      expect(rowNames()).not.toContain(nameOf('workflowMaxCostUsd'));
      expect(rowNames()).not.toContain(nameOf('permissionTimeoutMs'));
    });

    it('shows the empty state with "clear", which gives back the accordions as they were — S-87, S-141', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('logsAndDiagnostics'));

      await user.type(screen.getByRole('searchbox'), 'nothing is called like this');

      expect(screen.getByText(t('installationSettings.empty.title'))).toBeVisible();
      expect(screen.getByText(t('installationSettings.empty.description'))).toBeVisible();
      expect(screen.queryAllByRole('button', { expanded: false })).toEqual([]);

      await user.click(screen.getByRole('button', { name: t('installationSettings.empty.clear') }));

      expect(screen.getByRole('searchbox')).toHaveValue('');
      expect(
        screen.getByRole('combobox', { name: t('installationSettings.toolbar.filter') }),
      ).toHaveValue('all');
      expect(group('logsAndDiagnostics')).toHaveAttribute('aria-expanded', 'true');
      expect(group('workflows')).toHaveAttribute('aria-expanded', 'false');
      expect(rowNames()).toEqual([nameOf('logLevel')]);
    });
  });

  describe('who may change what — S-88, S-89, S-90, S-91', () => {
    it('shows everything read only to whoever is not an operator, saying why — S-88', async () => {
      fakeInstallationSettingsApi(theView({ canEdit: false }));
      const user = await mountSection();
      await user.click(
        screen.getByRole('button', { name: t('installationSettings.toolbar.openAll') }),
      );

      expect(screen.getByText(t('installationSettings.callout.readOnlyTitle'))).toBeVisible();
      expect(screen.getByText(t('installationSettings.callout.readOnly'))).toBeVisible();
      expect(screen.queryAllByRole('textbox')).toEqual([]);
      expect(screen.queryByRole('button', { name: t('installationSettings.row.save') })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Restore the default/ })).toBeNull();
      const cost = row('workflowMaxCostUsd');
      expect(within(cost).getByText('5')).toBeVisible();
      expect(within(cost).getByText(t('installationSettings.row.operatorOnly'))).toBeVisible();
    });

    it('says why a variable of the environment alone has no field, even for an operator — S-89', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('permission'));

      const operators = row('operatorSubs');
      expect(within(operators).queryByRole('textbox')).toBeNull();
      expect(within(operators).getByText('auth|1')).toBeVisible();
      expect(
        within(operators).getByText(t('installationSettings.fileReasonShort.authority')),
      ).toBeVisible();
      expect(within(operators).getByText(t('installationSettings.apply.file'))).toBeVisible();
      expect(
        within(row('permissionRuleReminderIntervalMs')).getByText(
          t('installationSettings.fileReasonShort.unread'),
        ),
      ).toBeVisible();
      expect(
        within(row('permissionRuleReminderIntervalMs')).getByText(
          t('installationSettings.value.codeDefault', { value: '3600000' }),
        ),
      ).toBeVisible();
    });

    it('shows a secret as set or empty, never its value — S-90', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('postgresql'));

      const url = row('databaseUrl');
      expect(within(url).getByText(t('installationSettings.value.secretSet'))).toBeVisible();
      expect(within(url).getByText(t('installationSettings.badge.secret'))).toBeVisible();
      expect(
        within(url).getByText(t('installationSettings.fileReasonShort.database')),
      ).toBeVisible();
      expect(within(url).queryByRole('list')).toBeNull();
      const password = row('postgresPassword');
      expect(within(password).getByText(t('installationSettings.value.secretEmpty'))).toBeVisible();
      expect(
        within(password).getByText(t('installationSettings.fileReasonShort.stack')),
      ).toBeVisible();
      expect(within(password).queryByText(/Environment:/)).toBeNull();
    });

    it('asks for a value the way it is: a number with its bounds, a list of options, free text — S-91', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(
        screen.getByRole('button', { name: t('installationSettings.toolbar.openAll') }),
      );

      const sessions = within(row('sessionMaxConcurrent')).getByRole('textbox');
      expect(sessions).toHaveAttribute('inputmode', 'numeric');
      expect(sessions).toHaveValue('8');
      expect(
        within(row('sessionMaxConcurrent')).getByText(
          t('installationSettings.detail.range', { min: '1', max: '50' }),
        ),
      ).toBeVisible();
      expect(
        within(row('sessionMaxConcurrent')).getByText(
          t('installationSettings.detail.codeDefault', { value: '10' }),
        ),
      ).toBeVisible();

      const level = within(row('logLevel')).getByRole('combobox', {
        name: t('installationSettings.row.valueOf', { name: nameOf('logLevel') }),
      });
      expect(
        within(level)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(LOG_LEVEL.options);
      expect(level).toHaveValue('info');

      const timeout = within(row('workflowMaxTimeout')).getByRole('textbox');
      expect(timeout).not.toHaveAttribute('inputmode');
      expect(timeout).toHaveValue('48h');
      expect(timeout).toHaveAttribute('placeholder', t('installationSettings.value.empty'));
    });

    it('keeps a value off the list of options selectable, as it is', async () => {
      fakeInstallationSettingsApi(
        aView([
          aSetting({
            ...LOG_LEVEL,
            storedValue: 'loud',
            effectiveValue: 'info',
            revision: '1',
            rejectedAtBoot: 'invalid',
          }),
          aSetting({
            ...LOG_LEVEL,
            key: 'RC_OTHER_LEVEL',
            id: 'logLevelOther',
            storedValue: '',
            revision: '1',
          }),
        ]),
      );
      const user = await mountSection();
      await user.click(group('logsAndDiagnostics'));

      const [first, second] = screen.getAllByRole('combobox', { name: /^Value of/ });
      expect(first).toHaveValue('loud');
      expect(within(first!).getAllByRole('option')[0]).toHaveTextContent('loud');
      expect(second).toHaveValue('');
      expect(within(second!).getAllByRole('option')[0]).toHaveTextContent(
        t('installationSettings.value.empty'),
      );
    });
  });

  describe('what holds for the whole section — S-93, S-98, S-136', () => {
    it('counts the changes waiting for a restart — S-93', async () => {
      fakeInstallationSettingsApi(theView());
      await mountSection();

      expect(
        screen.getByText(t('installationSettings.callout.pendingTitle', { count: 1 })),
      ).toBeVisible();
      expect(screen.getByText(t('installationSettings.callout.pending'))).toBeVisible();
    });

    it('warns of a value refused at start, on top and on its row — S-98', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();

      expect(
        screen.getByText(t('installationSettings.callout.rejectedTitle', { count: 1 })),
      ).toBeVisible();
      expect(screen.getByText(t('installationSettings.callout.rejected'))).toBeVisible();
      await user.click(group('permission'));
      const refused = row('permissionRuleMaxLifetimeMs');
      expect(within(refused).getByText(t('installationSettings.badge.rejected'))).toBeVisible();
      expect(
        within(refused).getByText(t('installationSettings.rejectedWhy.invalid')),
      ).toBeVisible();
      expect(
        within(refused).getByText(t('installationSettings.detail.inEffect', { value: '86400000' })),
      ).toBeVisible();
    });

    it('says the table is ignored when the backend started with --env-only — S-136', async () => {
      fakeInstallationSettingsApi(theView({ tableIgnored: true }));
      await mountSection();

      expect(screen.getByText(t('installationSettings.callout.envOnlyTitle'))).toBeVisible();
    });

    it('shows no callout when nothing holds for the whole section', async () => {
      fakeInstallationSettingsApi(aView([COST, TIMEOUT, SESSIONS]));
      await mountSection();

      expect(
        screen.queryByText(t('installationSettings.callout.pendingTitle', { count: 0 })),
      ).toBeNull();
      expect(screen.queryByText(t('installationSettings.callout.readOnlyTitle'))).toBeNull();
      expect(screen.queryByText(t('installationSettings.callout.envOnlyTitle'))).toBeNull();
      expect(screen.queryByText(/^Values refused at start/)).toBeNull();
    });
  });

  describe('the help — S-99, S-109, S-110', () => {
    it('explains the classes, the precedence, the file and the recovery by --env-only — S-99', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();

      await user.click(
        screen.getByRole('button', { name: t('installationSettings.section.help') }),
      );

      const help = await screen.findByRole('dialog');
      for (const key of [
        'installationSettings.help.what',
        'installationSettings.help.states',
        'installationSettings.help.notRecorded',
        'installationSettings.help.classesHeading',
        'installationSettings.help.classes',
        'installationSettings.help.precedenceHeading',
        'installationSettings.help.precedence',
        'installationSettings.help.fileHeading',
        'installationSettings.help.file',
        'installationSettings.help.recoveryHeading',
        'installationSettings.help.recovery',
      ]) {
        expect(within(help).getByText(t(key)), key).toBeVisible();
      }
      expect(t('installationSettings.help.precedence')).toMatch(
        /command line.*database.*environment.*default/s,
      );
      expect(t('installationSettings.help.recovery')).toContain('--env-only');

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
    });

    it('opens the help from the bottom on a phone', async () => {
      aViewport('phone');
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();

      await user.click(
        screen.getByRole('button', { name: t('installationSettings.section.help') }),
      );

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        t('installationSettings.help.recovery'),
      );
    });

    it('explains a variable in a tip — what it is for, what it does, when it takes effect — by the mouse, closed by Esc — S-109', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('workflows'));
      const about = within(row('workflowMaxCostUsd')).getByRole('button', {
        name: t('installationSettings.tip.label', { name: nameOf('workflowMaxCostUsd') }),
      });

      await user.hover(about);
      const tip = await screen.findByRole('tooltip');
      expect(tip).toHaveTextContent(t('installationSettings.tip.what'));
      expect(tip).toHaveTextContent(t('envVars.help.workflowMaxCostUsd'));
      expect(tip).toHaveTextContent(t('installationSettings.tip.impact'));
      expect(tip).toHaveTextContent(t('envVars.impact.workflowMaxCostUsd'));
      expect(tip).toHaveTextContent(t('installationSettings.tip.when'));
      expect(tip).toHaveTextContent(t('installationSettings.applyHelp.runtime'));
      expect(tip).not.toHaveTextContent(t('installationSettings.tip.why'));

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('tooltip')).toBeNull();
      });
    });

    it('opens the tip by the keyboard too — S-109', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('workflows'));
      const about = within(row('workflowMaxTimeout')).getByRole('button', {
        name: t('installationSettings.tip.label', { name: nameOf('workflowMaxTimeout') }),
      });

      act(() => {
        about.focus();
      });

      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        t('envVars.impact.workflowMaxTimeout'),
      );
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('tooltip')).toBeNull();
      });
      expect(about).toHaveFocus();
    });

    it('says why the screen does not change a variable of the environment, and when a restart one takes effect — S-110', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('postgresql'));

      await user.hover(within(row('databaseUrl')).getByRole('button', { name: /^About/ }));
      const tip = await screen.findByRole('tooltip');
      expect(tip).toHaveTextContent(t('installationSettings.tip.why'));
      expect(tip).toHaveTextContent(t('installationSettings.fileReason.database'));
      expect(tip).toHaveTextContent(t('installationSettings.applyHelp.file'));
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('tooltip')).toBeNull();
      });

      await user.click(group('openidConnect'));
      await user.hover(within(row('oidcAudience')).getByRole('button', { name: /^About/ }));
      expect(await screen.findByRole('tooltip')).toHaveTextContent(
        t('installationSettings.applyHelp.restart'),
      );
    });
  });

  it('reads the list once, and filters in memory — S-100', async () => {
    const server = fakeInstallationSettingsApi(theView());
    const user = await mountSection();

    await user.type(screen.getByRole('searchbox'), 'session');
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('installationSettings.toolbar.filter') }),
      'runtime',
    );
    await user.clear(screen.getByRole('searchbox'));

    expect(server.reads()).toBe(1);
  });

  it('has no accessibility violation, groups open — S-107', async () => {
    fakeInstallationSettingsApi(theView());
    const user = userEvent.setup();
    const { container } = render(<InstallationSettingsSection />);
    await screen.findByRole('button', { name: (name) => name.startsWith(titleOf('workflows')) });
    await user.click(
      screen.getByRole('button', { name: t('installationSettings.toolbar.openAll') }),
    );

    expect(await axe(container)).toHaveNoViolations();
  });

  it('keeps every fixture variable in its catalogue group', () => {
    for (const setting of [
      COST,
      TIMEOUT,
      SESSIONS,
      AUDIENCE,
      LOG_LEVEL,
      DATABASE_URL,
      POSTGRES_PASSWORD,
      OPERATORS,
      REMINDER,
      RULE_MAX,
      PERMISSION_TIMEOUT,
    ]) {
      expect(t(`envVars.name.${setting.id}`), setting.key).not.toBe(`envVars.name.${setting.id}`);
      expect(t(`envVars.group.${setting.group}`), setting.key).not.toBe(
        `envVars.group.${setting.group}`,
      );
    }
  });
});
