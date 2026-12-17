import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Setting } from '@/features/installation-settings/types/installation-settings';
import {
  AUDIENCE,
  COST,
  LOG_LEVEL,
  PERMISSION_TIMEOUT,
  SESSIONS,
  aSetting,
  aView,
  deferred,
  fakeInstallationSettingsApi,
  refusal,
  stored,
  theView,
} from '../../../support/installation-settings';
import { group, mountSection, nameOf, row } from '../../../support/installation-settings-screen';
import { translator } from '../../../support/render';

const t = translator('en');

/** The field of a row, a text box or a list. */
function field(id: string): HTMLElement {
  return within(row(id)).getByLabelText(
    t('installationSettings.row.valueOf', { name: nameOf(id) }),
  );
}

function saveOf(id: string): HTMLElement {
  return within(row(id)).getByRole('button', { name: t('installationSettings.row.save') });
}

function restoreOf(id: string): HTMLElement {
  return within(row(id)).getByRole('button', {
    name: t('installationSettings.row.restoreLabel', { name: nameOf(id) }),
  });
}

/** Opens a group and replaces the text of a field. */
async function typeInto(
  user: Awaited<ReturnType<typeof mountSection>>,
  groupId: string,
  id: string,
  value: string,
): Promise<void> {
  await user.click(group(groupId));
  await user.clear(field(id));
  await user.type(field(id), value);
}

describe('changing a variable on the screen — S-92…S-97', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('saving', () => {
    it('offers "Save" only once the value differs, and says a runtime one is in force now — S-93', async () => {
      const server = fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('sessions'));

      expect(saveOf('sessionMaxConcurrent')).toBeDisabled();
      expect(
        within(row('sessionMaxConcurrent')).queryByRole('button', { name: /^Restore the default/ }),
      ).toBeNull();
      await user.clear(field('sessionMaxConcurrent'));
      await user.type(field('sessionMaxConcurrent'), '12');
      expect(saveOf('sessionMaxConcurrent')).toBeEnabled();

      await user.click(saveOf('sessionMaxConcurrent'));

      expect(
        await within(row('sessionMaxConcurrent')).findByText(
          t('installationSettings.saved.runtime'),
        ),
      ).toBeVisible();
      expect(server.changes()).toEqual([
        { method: 'PUT', key: SESSIONS.key, value: '12', ifMatch: '"0"' },
      ]);
      // The list is read again: the row now says where its value comes from, and can be restored.
      await waitFor(() => {
        expect(
          within(row('sessionMaxConcurrent')).getByText(t('installationSettings.source.database')),
        ).toBeVisible();
      });
      expect(restoreOf('sessionMaxConcurrent')).toBeEnabled();
      expect(field('sessionMaxConcurrent')).toHaveValue('12');
      expect(saveOf('sessionMaxConcurrent')).toBeDisabled();
    });

    it('stores with Enter, and says a restart one takes effect at the next start, counting it on top — S-93', async () => {
      fakeInstallationSettingsApi(
        aView([aSetting({ ...AUDIENCE, storedValue: null, pending: false, revision: '0' })]),
      );
      const user = await mountSection();
      expect(screen.queryByText(/^Changes waiting for a restart/)).toBeNull();

      await typeInto(user, 'openidConnect', 'oidcAudience', 'new-audience{Enter}');

      expect(
        await within(row('oidcAudience')).findByText(t('installationSettings.saved.restart')),
      ).toBeVisible();
      expect(
        await screen.findByText(t('installationSettings.callout.pendingTitle', { count: 1 })),
      ).toBeVisible();
      expect(
        within(row('oidcAudience')).getByText(t('installationSettings.badge.pending')),
      ).toBeVisible();
    });

    it('stores a choice of the list, and the empty value as a value of its own', async () => {
      const server = fakeInstallationSettingsApi(
        aView([
          LOG_LEVEL,
          aSetting({
            ...COST,
            storedValue: null,
            revision: '0',
            effectiveValue: '10',
            source: 'environment',
          }),
        ]),
      );
      const user = await mountSection();
      await user.click(group('logsAndDiagnostics'));
      await user.click(group('workflows'));

      await user.selectOptions(field('logLevel'), 'debug');
      await user.click(saveOf('logLevel'));
      await user.clear(field('workflowMaxCostUsd'));
      await user.click(saveOf('workflowMaxCostUsd'));

      await waitFor(() => {
        expect(server.changes()).toEqual([
          { method: 'PUT', key: 'LOG_LEVEL', value: 'debug', ifMatch: '"0"' },
          { method: 'PUT', key: COST.key, value: '', ifMatch: '"0"' },
        ]);
      });
    });

    it('does nothing on Enter while the value is the same', async () => {
      const server = fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('sessions'));

      await user.type(field('sessionMaxConcurrent'), '{Enter}');

      expect(server.changes()).toEqual([]);
    });
  });

  describe('a refusal', () => {
    it('shows the validator’s reason with the bound, marks the field and stores nothing — S-92', async () => {
      const server = fakeInstallationSettingsApi(theView(), {
        put: () =>
          refusal('INSTALLATION_SETTING_INVALID', 'installationSettings.error.invalid', {
            rule: 'min',
            min: 1,
          }),
      });
      const user = await mountSection();
      const reason = t('installationSettings.rule.min', { min: '1' });

      await typeInto(user, 'sessions', 'sessionMaxConcurrent', '0');
      await user.click(saveOf('sessionMaxConcurrent'));

      expect(await within(row('sessionMaxConcurrent')).findByText(reason)).toBeVisible();
      expect(field('sessionMaxConcurrent')).toHaveAttribute('aria-invalid', 'true');
      expect(field('sessionMaxConcurrent')).toHaveAccessibleDescription(reason);
      expect(field('sessionMaxConcurrent')).toHaveValue('0');
      expect(server.view.settings.find((setting) => setting.key === SESSIONS.key)).toEqual(
        SESSIONS,
      );
      expect(
        within(row('sessionMaxConcurrent')).getByText(t('installationSettings.source.environment')),
      ).toBeVisible();

      // Typing again clears the reason.
      await user.type(field('sessionMaxConcurrent'), '5');
      expect(field('sessionMaxConcurrent')).toHaveAttribute('aria-invalid', 'false');
      expect(within(row('sessionMaxConcurrent')).queryByText(reason)).toBeNull();
    });

    it.each([
      [{ rule: 'max', max: 50 }, 'installationSettings.rule.max', { max: '50' }],
      [
        { rule: 'relation', related: 'RC_SESSION_MIN_CONCURRENT' },
        'installationSettings.rule.relation',
        { related: 'RC_SESSION_MIN_CONCURRENT' },
      ],
      [{ rule: 'format' }, 'installationSettings.rule.format', {}],
    ])('names the bound or the other variable — S-92 (%j)', async (params, key, values) => {
      fakeInstallationSettingsApi(theView(), {
        put: () =>
          refusal('INSTALLATION_SETTING_INVALID', 'installationSettings.error.invalid', params),
      });
      const user = await mountSection();

      await typeInto(user, 'sessions', 'sessionMaxConcurrent', '99');
      await user.click(saveOf('sessionMaxConcurrent'));

      expect(await within(row('sessionMaxConcurrent')).findByText(t(key, values))).toBeVisible();
    });

    it('reads the variable again after another change came first, keeping what was typed to try again — S-95', async () => {
      const server = fakeInstallationSettingsApi(theView(), {
        put: (_key, value, current) => {
          const now = current.view.settings.find((setting) => setting.key === SESSIONS.key)!;
          if (now.revision === '0') {
            // Somebody else stored 20 a moment before.
            current.replace(stored(now, '20'));
            return refusal('INSTALLATION_SETTING_CHANGED', 'installationSettings.error.changed', {
              version: '1',
            });
          }
          return stored(now, value);
        },
      });
      const user = await mountSection();

      await typeInto(user, 'sessions', 'sessionMaxConcurrent', '12');
      await user.click(saveOf('sessionMaxConcurrent'));

      expect(
        await within(row('sessionMaxConcurrent')).findByText(
          t('installationSettings.error.changed'),
        ),
      ).toBeVisible();
      // The list was read again: the row now says the value comes from what somebody stored.
      await waitFor(() => {
        expect(
          within(row('sessionMaxConcurrent')).getByText(t('installationSettings.source.database')),
        ).toBeVisible();
      });
      expect(server.reads()).toBe(2);
      // And what the other person stored is said on the row, beside the typed text kept.
      expect(
        within(row('sessionMaxConcurrent')).getByText(
          t('installationSettings.detail.stored', { value: '20' }),
        ),
      ).toBeVisible();
      expect(field('sessionMaxConcurrent')).toHaveValue('12');

      await user.click(saveOf('sessionMaxConcurrent'));

      expect(
        await within(row('sessionMaxConcurrent')).findByText(
          t('installationSettings.saved.runtime'),
        ),
      ).toBeVisible();
      expect(server.changes().map((change) => change.ifMatch)).toEqual(['"0"', '"1"']);
    });

    it('shows the trail being down and leaves the value shown as it was — S-96', async () => {
      const server = fakeInstallationSettingsApi(theView(), {
        put: () => refusal('SERVICE_UNAVAILABLE', 'installationSettings.error.trailUnavailable'),
      });
      const user = await mountSection();

      await typeInto(user, 'workflows', 'workflowMaxCostUsd', '99');
      await user.click(saveOf('workflowMaxCostUsd'));

      expect(
        await within(row('workflowMaxCostUsd')).findByText(
          t('installationSettings.error.trailUnavailable'),
        ),
      ).toBeVisible();
      expect(server.view.settings[0]).toEqual(COST);
      expect(
        within(row('workflowMaxCostUsd')).getByText(
          t('installationSettings.detail.environment', { value: '10' }),
        ),
      ).toBeVisible();
      expect(
        within(row('workflowMaxCostUsd')).queryByText(t('installationSettings.saved.runtime')),
      ).toBeNull();
    });
  });

  it('asks once for a double click on "Save", and says it is saving meanwhile — S-97', async () => {
    const held = deferred<Setting>();
    const server = fakeInstallationSettingsApi(theView(), { put: () => () => held.promise });
    const user = await mountSection();
    await typeInto(user, 'sessions', 'sessionMaxConcurrent', '12');

    await user.dblClick(saveOf('sessionMaxConcurrent'));

    const saving = within(row('sessionMaxConcurrent')).getByRole('button', {
      name: t('installationSettings.row.saving'),
    });
    expect(saving).toBeDisabled();
    expect(field('sessionMaxConcurrent')).toBeDisabled();
    expect(server.changes()).toHaveLength(1);

    held.resolve(stored(SESSIONS, '12'));
    expect(
      await within(row('sessionMaxConcurrent')).findByText(t('installationSettings.saved.runtime')),
    ).toBeVisible();
    expect(server.changes()).toHaveLength(1);
  });

  describe('restoring the default — S-94', () => {
    it('asks first, saying the value that comes back and when, and restores on confirmation', async () => {
      const server = fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('workflows'));

      await user.click(restoreOf('workflowMaxCostUsd'));

      const dialog = await screen.findByRole('dialog', {
        name: t('installationSettings.restore.title', { name: nameOf('workflowMaxCostUsd') }),
      });
      expect(dialog).toHaveTextContent(
        t('installationSettings.restore.description', { value: '10' }),
      );
      expect(dialog).toHaveTextContent(t('installationSettings.restoreWhen.runtime'));
      const confirm = within(dialog).getByRole('button', {
        name: t('installationSettings.restore.confirm'),
      });
      expect(confirm).not.toHaveFocus();

      await user.click(confirm);

      expect(
        await within(row('workflowMaxCostUsd')).findByText(
          t('installationSettings.saved.restored'),
        ),
      ).toBeVisible();
      expect(server.changes()).toEqual([
        { method: 'DELETE', key: COST.key, value: undefined, ifMatch: '"3"' },
      ]);
      await waitFor(() => {
        expect(field('workflowMaxCostUsd')).toHaveValue('10');
      });
      expect(
        within(row('workflowMaxCostUsd')).queryByRole('button', { name: /^Restore the default/ }),
      ).toBeNull();
    });

    it('changes nothing when cancelled', async () => {
      const server = fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('workflows'));

      await user.click(restoreOf('workflowMaxCostUsd'));
      const dialog = await screen.findByRole('dialog');
      await user.click(
        within(dialog).getByRole('button', { name: t('installationSettings.restore.cancel') }),
      );

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(server.changes()).toEqual([]);
    });

    it.each([
      [
        'the command line’s value',
        PERMISSION_TIMEOUT,
        'permissionTimeoutMs',
        'permission',
        '60000',
      ],
      [
        'the code default',
        aSetting({ ...SESSIONS, environmentValue: null, storedValue: '3', revision: '1' }),
        'sessionMaxConcurrent',
        'sessions',
        t('installationSettings.value.codeDefault', { value: '10' }),
      ],
      [
        '"not set" with no default at all',
        aSetting({ storedValue: '3', revision: '1' }),
        'workflowMaxCostUsd',
        'workflows',
        t('installationSettings.value.unset'),
      ],
      [
        '"empty" for an empty environment',
        aSetting({ storedValue: '3', revision: '1', environmentValue: '' }),
        'workflowMaxCostUsd',
        'workflows',
        t('installationSettings.value.empty'),
      ],
    ])('says it brings back %s', async (_what, setting, id, groupId, value) => {
      fakeInstallationSettingsApi(aView([setting]));
      const user = await mountSection();
      await user.click(group(groupId));

      await user.click(restoreOf(id));

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        t('installationSettings.restore.description', { value }),
      );
    });

    it('says a restart one comes back at the next start', async () => {
      fakeInstallationSettingsApi(theView());
      const user = await mountSection();
      await user.click(group('openidConnect'));

      await user.click(restoreOf('oidcAudience'));

      expect(await screen.findByRole('dialog')).toHaveTextContent(
        t('installationSettings.restoreWhen.restart'),
      );
    });

    it('shows a refused restore where the field is', async () => {
      fakeInstallationSettingsApi(theView(), {
        remove: () => refusal('FORBIDDEN', 'installationSettings.error.operatorRequired'),
      });
      const user = await mountSection();
      await user.click(group('workflows'));

      await user.click(restoreOf('workflowMaxCostUsd'));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: t('installationSettings.restore.confirm'),
        }),
      );

      expect(
        await within(row('workflowMaxCostUsd')).findByText(
          t('installationSettings.error.operatorRequired'),
        ),
      ).toBeVisible();
    });
  });
});
