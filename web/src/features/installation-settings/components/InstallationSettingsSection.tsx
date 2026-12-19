import { CircleHelp, FileDown } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/components/EmptyState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { Button } from '@/shared/components/ui/button';
import { useEnvFile } from '../hooks/useEnvFile';
import { useInstallationSettings } from '../hooks/useInstallationSettings';
import { groupElementId, useLinkedGroup } from '../hooks/useLinkedGroup';
import { useSettingsView } from '../hooks/useSettingsView';
import { useSettingTexts } from '../hooks/useSettingTexts';
import type { Setting } from '../types/installation-settings';
import { EnvFileDialog } from './EnvFileDialog';
import { InstallationSettingsHelp } from './InstallationSettingsHelp';
import { SettingGroupPanel } from './SettingGroupPanel';
import { SettingsCallouts } from './SettingsCallouts';
import { SettingsToolbar } from './SettingsToolbar';

/**
 * "Environment variables" (ADR-033): every variable of the installation, by group, each with its
 * friendly name, the variable, what it is for, what it does to the system, where its value comes
 * from and when a change takes effect — changed here by an operator, read by everybody else —, and
 * the `.env` the configuration makes.
 */
export function InstallationSettingsSection({
  group,
}: {
  readonly group?: string | undefined;
}): React.JSX.Element {
  const { t } = useTranslation();
  const query = useInstallationSettings();
  const texts = useSettingTexts();
  const textsOf = useCallback((setting: Setting) => texts.setting(setting), [texts]);
  const groupTitle = useCallback(
    (group: { readonly id: string; readonly engine: string | null }) => texts.group(group).name,
    [texts],
  );
  useLinkedGroup(group, query.data !== undefined);
  const state = useSettingsView(query.data, textsOf, group);
  const file = useEnvFile(query.data, textsOf, groupTitle);
  const [helpOpen, setHelpOpen] = useState(false);
  const shown = state.groups.reduce((sum, entry) => sum + entry.settings.length, 0);

  return (
    <div id="setting-variables" tabIndex={-1} className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <p className="max-w-prose text-ui-sm text-muted-foreground">
          {t('installationSettings.section.purpose')}
        </p>
        <div className="flex shrink-0 gap-2">
          <Button
            id="setting-envFile"
            size="sm"
            variant="outline"
            disabled={query.data === undefined}
            onClick={() => {
              file.setOpen(true);
            }}
          >
            <FileDown className="size-4" aria-hidden />
            {t('installationSettings.envFile.open')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setHelpOpen(true);
            }}
          >
            <CircleHelp className="size-4" aria-hidden />
            {t('installationSettings.section.help')}
          </Button>
        </div>
      </header>

      <LoadStatus
        isLoading={query.isLoading}
        loadingLabel={t('installationSettings.section.loading')}
        error={query.error}
        onRetry={() => {
          void query.refetch();
        }}
        rows={6}
      />

      {query.data !== undefined && (
        <>
          <SettingsCallouts view={query.data} />
          <SettingsToolbar state={state} shown={shown} total={query.data.settings.length} />
          {state.groups.length === 0 ? (
            <EmptyState
              title={t('installationSettings.empty.title')}
              description={t('installationSettings.empty.description')}
              action={
                <Button size="sm" variant="outline" className="mt-2" onClick={state.clear}>
                  {t('installationSettings.empty.clear')}
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-2">
              {state.groups.map((entry) => (
                <div key={entry.group.id} id={groupElementId(entry.group.id)}>
                  <SettingGroupPanel
                    entry={entry}
                    texts={texts.group(entry.group)}
                    textsOf={textsOf}
                    canEdit={query.data.canEdit}
                    onToggle={() => {
                      state.toggle(entry.group.id);
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <EnvFileDialog file={file} />
      <InstallationSettingsHelp open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}
