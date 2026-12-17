import { useTranslation } from 'react-i18next';

import { AccordionSection } from '@/shared/components/AccordionSection';
import { Badge } from '@/shared/components/Badge';
import { InfoTip } from '@/shared/components/InfoTip';
import type { VisibleGroup } from '../hooks/useSettingsView';
import type { Setting, SettingTexts } from '../types/installation-settings';
import { SettingRow } from './SettingRow';

export interface SettingGroupPanelProps {
  readonly entry: VisibleGroup;
  readonly texts: SettingTexts;
  readonly textsOf: (setting: Setting) => SettingTexts;
  readonly canEdit: boolean;
  onToggle(): void;
}

/**
 * One group of `.env.example` as an accordion (S-84, S-139, S-140): its title and what it is for in
 * one line, the full explanation in the tip, how many variables it has and how many the screen
 * changed — and, open, one row per variable.
 */
export function SettingGroupPanel({
  entry,
  texts,
  textsOf,
  canEdit,
  onToggle,
}: SettingGroupPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <AccordionSection
      open={entry.open}
      onToggle={onToggle}
      title={texts.name}
      summary={texts.help}
      aside={
        <div className="flex shrink-0 items-center gap-1.5">
          <InfoTip
            label={t('installationSettings.group.about', { group: texts.name })}
            sections={[{ heading: t('installationSettings.group.what'), body: texts.help }]}
          />
          {entry.changed > 0 && (
            <Badge
              tone="success"
              label={t('installationSettings.group.changed', { count: entry.changed })}
            />
          )}
          <span className="hidden text-ui-xs text-muted-foreground sm:inline">
            {t('installationSettings.group.count', { count: entry.total })}
          </span>
        </div>
      }
    >
      <ul className="divide-y divide-border">
        {entry.settings.map((setting) => (
          <SettingRow
            key={setting.key}
            setting={setting}
            texts={textsOf(setting)}
            canEdit={canEdit}
          />
        ))}
      </ul>
    </AccordionSection>
  );
}
