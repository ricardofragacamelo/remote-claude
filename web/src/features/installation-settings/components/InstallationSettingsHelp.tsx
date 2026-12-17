import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { HelpDrawer } from '@/shared/components/HelpDrawer';
import { useIsDesktop } from '@/shared/hooks/useMediaQuery';

/** The written parts of the help the drawer reads from its prefix — named here, as every screen does. */
export const INSTALLATION_SETTINGS_HELP_PARTS = [
  'installationSettings.help.what',
  'installationSettings.help.states',
  'installationSettings.help.notRecorded',
] as const;

/** The prefix of the help keys — what the parts above start with. */
const HELP = 'installationSettings.help';

export interface InstallationSettingsHelpProps {
  readonly open: boolean;
  onOpenChange(open: boolean): void;
}

/**
 * The help of the section (S-99): what it is, the three classes, the precedence of the sources, the
 * file it generates and how to recover from a value that locked everybody out.
 */
export function InstallationSettingsHelp({
  open,
  onOpenChange,
}: InstallationSettingsHelpProps): React.JSX.Element {
  const { t } = useTranslation();
  const desktop = useIsDesktop();
  const headingId = useId();

  return (
    <HelpDrawer
      open={open}
      onOpenChange={onOpenChange}
      side={desktop ? 'right' : 'bottom'}
      title={t('installationSettings.section.title')}
      purpose={t('installationSettings.section.purpose')}
      help={HELP}
      shortcuts={[]}
      headingId={headingId}
      extra={[
        {
          id: 'classes',
          heading: t('installationSettings.help.classesHeading'),
          body: <p>{t('installationSettings.help.classes')}</p>,
        },
        {
          id: 'precedence',
          heading: t('installationSettings.help.precedenceHeading'),
          body: <p>{t('installationSettings.help.precedence')}</p>,
        },
        {
          id: 'file',
          heading: t('installationSettings.help.fileHeading'),
          body: <p>{t('installationSettings.help.file')}</p>,
        },
        {
          id: 'recovery',
          heading: t('installationSettings.help.recoveryHeading'),
          body: <p>{t('installationSettings.help.recovery')}</p>,
        },
      ]}
    />
  );
}
