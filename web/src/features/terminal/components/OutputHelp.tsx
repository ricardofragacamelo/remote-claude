import { useScreenHelpBasics } from '@/features/commands';
import { HelpSheet } from '@/shared/components/HelpSheet';

export interface OutputHelpProps {
  readonly open: boolean;
  onOpenChange(open: boolean): void;
}

/**
 * The help of the Output tab, for somebody who has never seen the product: what it shows (the
 * agent's shell commands, never the terminal's), where it comes from, and what it does not keep.
 */
export function OutputHelp({ open, onOpenChange }: OutputHelpProps): React.JSX.Element {
  const { title, purpose, shortcuts } = useScreenHelpBasics(
    'terminal.output.screenTitle',
    'terminal.output.screenPurpose',
    [],
  );

  return (
    <HelpSheet
      title={title}
      purpose={purpose}
      help="terminalOutput.help"
      shortcuts={shortcuts}
      own={{ open, onOpenChange }}
    />
  );
}
