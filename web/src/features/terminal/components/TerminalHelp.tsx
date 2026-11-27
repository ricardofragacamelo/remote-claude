import { useTranslation } from 'react-i18next';

import { useScreenHelpBasics } from '@/features/commands';
import { HelpSheet } from '@/shared/components/HelpSheet';
import { RESERVED_CHORDS, TERMINAL_KEYS } from '../lib/terminal-keys';

/** The shortcuts the help lists — read from the registry, never written twice (web/03). */
const HELP_SHORTCUTS = [
  'terminal.togglePanel',
  'terminal.new',
  'terminal.split',
  'terminal.find',
  'terminal.accessibleView',
] as const;

export interface TerminalHelpProps {
  readonly open: boolean;
  onOpenChange(open: boolean): void;
}

/**
 * The help of the terminal (plan 12, B-22, S-159), written for somebody who has never seen the
 * product: what the terminal is, what it does **not** protect — it runs outside the permission and
 * the allowlist, as the account that runs the backend —, what is recorded (opening, reattaching,
 * closing) and what never is (the keys, the output), each state, and the keys: the terminal's own,
 * and the few the workbench keeps even with the focus in the shell.
 */
export function TerminalHelp({ open, onOpenChange }: TerminalHelpProps): React.JSX.Element {
  const { t } = useTranslation();
  const { title, purpose, shortcuts } = useScreenHelpBasics(
    'terminal.screen.title',
    'terminal.screen.purpose',
    HELP_SHORTCUTS,
  );

  return (
    <HelpSheet
      title={title}
      purpose={purpose}
      help="terminal.help"
      shortcuts={shortcuts}
      own={{ open, onOpenChange }}
      extra={[
        {
          id: 'protects',
          heading: t('terminal.help.protectsHeading'),
          body: t('terminal.help.protects'),
        },
        {
          id: 'keys',
          heading: t('terminal.help.keysHeading'),
          body: (
            <div className="flex flex-col gap-2">
              <ul className="flex flex-col gap-1">
                {TERMINAL_KEYS.map(({ chord, action }) => (
                  <li key={chord}>
                    <kbd className="font-code">{chord}</kbd> {t(`terminal.helpKey.${action}`)}
                  </li>
                ))}
              </ul>
              <p>{t('terminal.help.reserved', { keys: RESERVED_CHORDS.join(', ') })}</p>
            </div>
          ),
        },
        {
          id: 'marks',
          heading: t('terminal.help.marksHeading'),
          body: t('terminal.help.marks'),
        },
        {
          id: 'links',
          heading: t('terminal.help.linksHeading'),
          body: t('terminal.help.links'),
        },
      ]}
    />
  );
}
