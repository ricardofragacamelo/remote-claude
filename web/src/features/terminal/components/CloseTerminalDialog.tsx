import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { DestructiveConfirmFooter } from '@/shared/components/DestructiveConfirmFooter';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { terminalName } from '../lib/terminal-names';
import type { PanelTerminal } from '../types/terminal';

export interface CloseTerminalDialogProps {
  readonly request: { readonly key: string; readonly process: string } | null;
  readonly terminals: readonly PanelTerminal[];
  onConfirm(): void;
  onCancel(): void;
}

/**
 * "Close this terminal?" — asked only when a program still runs in it, and naming that program
 * (plan 12, S-139): an idle shell closes without a question. The way out has the focus.
 */
export function CloseTerminalDialog({
  request,
  terminals,
  onConfirm,
  onCancel,
}: CloseTerminalDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const keep = useRef<HTMLButtonElement>(null);
  const terminal = terminals.find((each) => each.key === request?.key);
  const name =
    (terminal === undefined ? null : terminalName(terminal)) ?? t('terminal.tab.untitled');

  return (
    <DialogFrame
      open={request !== null}
      onClose={onCancel}
      title={t('terminal.close.title', { name })}
      description={t('terminal.close.description', { process: request?.process ?? '' })}
      footer={
        <DestructiveConfirmFooter
          keepRef={keep}
          pending={false}
          keepLabel={t('terminal.close.keep')}
          confirmLabel={t('terminal.close.confirm')}
          pendingLabel={t('terminal.close.confirm')}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      }
    />
  );
}
