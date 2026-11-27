import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { ReadOnlyTextDialog } from './ReadOnlyTextDialog';

export interface PasteDialogProps {
  readonly request: { readonly key: string; readonly text: string } | null;
  onConfirm(): void;
  onCancel(): void;
}

/** How many lines a text has, a trailing line break aside. */
function lineCount(text: string): number {
  return text.replace(/[\r\n]+$/, '').split(/\r\n|\r|\n/).length;
}

/**
 * "Paste these lines?" — the shell would run each line as it arrives (plan 12, S-131). The text is
 * shown as it would go, and the focus starts on it, never on "paste": an Enter pressed out of habit
 * pastes nothing.
 */
export function PasteDialog({ request, onConfirm, onCancel }: PasteDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const text = request?.text ?? '';
  const lines = lineCount(text);

  return (
    <ReadOnlyTextDialog
      open={request !== null}
      onClose={onCancel}
      title={t('terminal.paste.title', { count: lines })}
      description={t('terminal.paste.description')}
      fieldLabel={t('terminal.paste.preview')}
      text={text}
      rows={Math.min(12, Math.max(3, lines))}
      footer={
        <>
          <Button variant="outline" onClick={onCancel}>
            {t('terminal.paste.cancel')}
          </Button>
          <Button onClick={onConfirm}>{t('terminal.paste.confirm')}</Button>
        </>
      }
    />
  );
}
