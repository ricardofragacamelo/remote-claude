import {
  AlertTriangle,
  Clock,
  Code2,
  Database,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  RotateCw,
  SquareTerminal,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/shared/components/Badge';
import type { BadgeTone } from '@/shared/components/Badge';
import type { Setting, SettingApply, SettingSource } from '../types/installation-settings';

const SOURCE: Readonly<Record<SettingSource, { icon: LucideIcon; tone: BadgeTone }>> = {
  commandLine: { icon: SquareTerminal, tone: 'primary' },
  database: { icon: Database, tone: 'success' },
  environment: { icon: FileText, tone: 'neutral' },
  default: { icon: Code2, tone: 'neutral' },
};

const APPLY: Readonly<Record<SettingApply, LucideIcon>> = {
  runtime: Zap,
  restart: RotateCw,
  file: Lock,
};

/** Where the value in force comes from — always on the row (S-135). */
export function SourceBadge({ source }: { readonly source: SettingSource }): React.JSX.Element {
  const { t } = useTranslation();
  const { icon, tone } = SOURCE[source];
  return <Badge label={t(`installationSettings.source.${source}`)} icon={icon} tone={tone} />;
}

/** When a change made here takes effect. */
export function ApplyBadge({ apply }: { readonly apply: SettingApply }): React.JSX.Element {
  const { t } = useTranslation();
  return <Badge label={t(`installationSettings.apply.${apply}`)} icon={APPLY[apply]} />;
}

/**
 * The badges of one variable: where its value comes from and when a change takes effect, always;
 * and, when they hold, a secret, a stored value waiting for the next boot, one the command line or
 * `--env-only` keeps out of force, one the boot refused.
 */
export function SettingBadges({ setting }: { readonly setting: Setting }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <SourceBadge source={setting.source} />
      <ApplyBadge apply={setting.apply} />
      {setting.secret && (
        <Badge label={t('installationSettings.badge.secret')} icon={KeyRound} tone="warning" />
      )}
      {setting.pending && (
        <Badge label={t('installationSettings.badge.pending')} icon={Clock} tone="warning" />
      )}
      {setting.shadowedBy !== null && (
        <Badge
          label={t(`installationSettings.shadow.${setting.shadowedBy}`)}
          icon={EyeOff}
          tone="warning"
        />
      )}
      {setting.rejectedAtBoot !== null && (
        <Badge
          label={t('installationSettings.badge.rejected')}
          icon={AlertTriangle}
          tone="destructive"
        />
      )}
    </div>
  );
}
