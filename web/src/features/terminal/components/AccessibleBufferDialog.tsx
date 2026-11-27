import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { useTerminalText } from '../hooks/useTerminalText';
import { ReadOnlyTextDialog } from './ReadOnlyTextDialog';

export interface AccessibleBufferDialogProps {
  readonly folder: string;
  readonly open: boolean;
  onClose(): void;
}

/**
 * The accessible view (plan 12, B-17, S-135): the scrollback of the active terminal as plain text,
 * read line by line with a screen reader — as the editor people know shows it. Closing gives the
 * focus back to the terminal.
 */
export function AccessibleBufferDialog({
  folder,
  open,
  onClose,
}: AccessibleBufferDialogProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <ReadOnlyTextDialog
      open={open}
      onClose={onClose}
      title={t('terminal.accessible.title')}
      description={t('terminal.accessible.description')}
      fieldLabel={t('terminal.accessible.field')}
      text={useTerminalText(folder, open)}
      rows={16}
      footer={<Button onClick={onClose}>{t('terminal.accessible.close')}</Button>}
    />
  );
}
