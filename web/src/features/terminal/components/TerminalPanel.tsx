import { useRef } from 'react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderViewProps } from '@/features/workbench';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { ErrorState } from '@/shared/components/ErrorState';
import { EmptyState } from '@/shared/components/EmptyState';
import { useTerminals } from '../hooks/useTerminals';
import type { TerminalsPanel } from '../hooks/useTerminals';
import { AccessibleBufferDialog } from './AccessibleBufferDialog';
import { CloseTerminalDialog } from './CloseTerminalDialog';
import { PasteDialog } from './PasteDialog';
import { StepUpDialog } from './StepUpDialog';
import { TerminalHelp } from './TerminalHelp';
import { TerminalPane } from './TerminalPane';
import { TerminalTabs } from './TerminalTabs';
import { TerminalToolbar } from './TerminalToolbar';

interface NoticeProps {
  readonly text: string;
  onDismiss(): void;
}

/** A line said above the terminals, with the way to put it away. */
function Notice({ text, onDismiss }: NoticeProps): React.JSX.Element {
  const dismiss = useTranslation().t('terminal.action.dismiss');

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2 text-ui"
    >
      <p>{text}</p>
      <Button variant="outline" onClick={onDismiss}>
        {dismiss}
      </Button>
    </div>
  );
}

/** What the panel says above the terminals: the ceiling, a failure, the clipboard refused. */
function PanelNotices({ panel }: { readonly panel: TerminalsPanel }): React.JSX.Element {
  const { t } = useTranslation();
  const { refusal } = panel;

  return (
    <>
      {refusal?.kind === 'limit' && (
        <Notice
          text={t('terminal.error.limitReached', { limit: refusal.limit })}
          onDismiss={panel.dismissRefusal}
        />
      )}
      {refusal?.kind === 'failed' && (
        <div className="p-3">
          <ErrorState error={refusal.error} onRetry={panel.dismissRefusal} />
        </div>
      )}
      {panel.clipboardRefused && (
        <Notice text={t('terminal.clipboard.refused')} onDismiss={panel.dismissClipboard} />
      )}
    </>
  );
}

interface PanelBodyProps {
  readonly folder: string;
  readonly panel: TerminalsPanel;
  readonly disabled: boolean;
  readonly tabsRef: RefObject<HTMLDivElement | null>;
}

/** Off, empty — both teaching what to do — or the terminals of the active group, side by side. */
function PanelBody({ folder, panel, disabled, tabsRef }: PanelBodyProps): React.JSX.Element {
  const { t } = useTranslation();
  const leave = (): void => {
    tabsRef.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  };

  if (disabled) {
    return (
      <div className="p-3">
        <EmptyState
          title={t('terminal.disabled.title')}
          description={t('terminal.disabled.description')}
        />
      </div>
    );
  }

  if (panel.terminals.length === 0) {
    return (
      <div className="p-3">
        <EmptyState
          title={t('terminal.empty.title')}
          description={t('terminal.empty.description')}
          action={
            <Button
              className="mt-2"
              onClick={() => {
                panel.open();
              }}
            >
              {t('terminal.empty.action')}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col-reverse md:flex-row">
      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-1 flex-col md:flex-row',
          panel.shown.length > 1 && 'divide-y divide-border md:divide-x md:divide-y-0',
        )}
      >
        {panel.shown.map((terminal) => (
          <TerminalPane
            key={terminal.key}
            folder={folder}
            terminal={terminal}
            active={terminal.key === panel.active?.key}
            onActivate={() => {
              panel.activate(terminal.key);
            }}
            onReattach={() => {
              panel.reattach(terminal.key);
            }}
            onNew={() => {
              panel.open();
            }}
            onClose={() => {
              panel.close(terminal.key);
            }}
            onLeave={leave}
          />
        ))}
      </div>
      <TerminalTabs ref={tabsRef} panel={panel} />
    </div>
  );
}

/**
 * The terminal tab of the bottom panel (plan 12, B-18): the terminals of this folder tab — several,
 * split side by side, renamed, coloured —, every refusal said with what to do about it, and its
 * help. The four states of a screen: loading, error, empty (that teaches) and the terminals.
 */
export function TerminalPanel({ folder }: FolderViewProps): React.JSX.Element {
  const { t } = useTranslation();
  const panel = useTerminals(folder);
  const tabsRef = useRef<HTMLDivElement>(null);
  const disabled = panel.facts?.enabled === false || panel.refusal?.kind === 'disabled';

  if (panel.facts === null && panel.loading) {
    return (
      <div
        role="status"
        aria-label={t('terminal.state.loading')}
        className="flex flex-col gap-2 p-3"
      >
        <Skeleton className="h-row w-1/3" />
        <Skeleton className="h-row w-2/3" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <TerminalToolbar folder={folder} panel={panel} disabled={disabled} />
      <PanelNotices panel={panel} />
      <PanelBody folder={folder} panel={panel} disabled={disabled} tabsRef={tabsRef} />

      {panel.refusal?.kind === 'stepUp' && (
        <StepUpDialog
          maxAgeSeconds={panel.refusal.maxAgeSeconds}
          terminalsOpen={panel.terminals.length}
          onCancel={panel.dismissRefusal}
        />
      )}
      <PasteDialog
        request={panel.pasteRequest}
        onConfirm={panel.confirmPaste}
        onCancel={panel.cancelPaste}
      />
      <CloseTerminalDialog
        request={panel.closeRequest}
        terminals={panel.terminals}
        onConfirm={panel.confirmClose}
        onCancel={panel.cancelClose}
      />
      <AccessibleBufferDialog
        folder={folder}
        open={panel.bufferOpen}
        onClose={() => {
          panel.setBufferOpen(false);
        }}
      />
      <TerminalHelp open={panel.helpOpen} onOpenChange={panel.setHelpOpen} />
    </div>
  );
}
