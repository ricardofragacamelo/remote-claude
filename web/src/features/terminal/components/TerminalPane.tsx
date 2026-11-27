import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { ContextMenuActionItems } from '@/shared/components/ContextMenuActionItems';
import { Button } from '@/shared/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from '@/shared/components/ui/context-menu';
import { cn } from '@/shared/lib/utils';
import { useTerminalMenu } from '../hooks/useTerminalMenu';
import { useTerminalView } from '../hooks/useTerminalView';
import { terminalName } from '../lib/terminal-names';
import type { PanelTerminal, TerminalExit } from '../types/terminal';
import { TerminalFindBar } from './TerminalFindBar';

export interface TerminalPaneProps {
  readonly folder: string;
  readonly terminal: PanelTerminal;
  readonly active: boolean;
  onActivate(): void;
  onReattach(): void;
  onNew(): void;
  onClose(): void;

  /** Where the focus goes when the person leaves the terminal by its key (S-135). */
  onLeave(): void;
}

/** Its code or its signal — or that the server no longer has it; nothing when neither is known. */
function howItEnded(exit: TerminalExit | null, t: TFunction): string | null {
  if (exit === null) return t('terminal.exited.unknown');
  if (exit.signal !== null) return t('terminal.exited.signal', { signal: exit.signal });
  return exit.code === null ? null : t('terminal.exited.code', { code: exit.code });
}

/** How a terminal ended, said with its code or signal and its reason, translated (S-154). */
function ExitBar({
  terminal,
  onNew,
  onClose,
}: Pick<TerminalPaneProps, 'terminal' | 'onNew' | 'onClose'>): React.JSX.Element {
  const { t } = useTranslation();
  const exit = terminal.exit;
  const how = howItEnded(exit, t);

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2 text-ui"
    >
      <p className="font-ui-strong">{t('terminal.exited.title')}</p>
      {how !== null && <p>{how}</p>}
      {exit !== null && (
        <p className="text-muted-foreground">{t(`terminal.exitReason.${exit.reason}`)}</p>
      )}
      <span className="flex-1" />
      <Button variant="outline" onClick={onNew}>
        {t('terminal.exited.newTerminal')}
      </Button>
      <Button variant="outline" onClick={onClose}>
        {t('terminal.exited.close')}
      </Button>
    </div>
  );
}

/**
 * One terminal on screen: its view — xterm.js, put here and taken out again without losing anything
 * — its find bar, and what is said about it: connecting, reconnected (discreetly, S-153), open in
 * another window with "bring it here" (S-155), or ended (S-154).
 */
export function TerminalPane({
  folder,
  terminal,
  active,
  onActivate,
  onReattach,
  onNew,
  onClose,
  onLeave,
}: TerminalPaneProps): React.JSX.Element {
  const { t } = useTranslation();
  const ref = useTerminalView(folder, terminal.key, onLeave);
  const menu = useTerminalMenu(folder, terminal.key);
  const name = terminalName(terminal) ?? t('terminal.tab.untitled');

  return (
    <section
      aria-label={t('terminal.pane.label', { name })}
      className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col', active && 'bg-background')}
      onFocusCapture={onActivate}
    >
      <TerminalFindBar folder={folder} terminalKey={terminal.key} />

      {terminal.status === 'connecting' && (
        <p role="status" className="px-3 py-1 text-ui-sm text-muted-foreground">
          {t('terminal.state.connecting')}
        </p>
      )}
      {terminal.reconnected && terminal.status === 'live' && (
        <p role="status" className="absolute top-1 right-3 z-10 text-ui-xs text-muted-foreground">
          {t('terminal.state.reconnected')}
        </p>
      )}

      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div ref={ref} className="min-h-0 min-w-0 flex-1 overflow-hidden px-1" />
        </ContextMenuTrigger>
        <ContextMenuContent aria-label={t('terminal.menu.label')}>
          <ContextMenuActionItems actions={menu} />
        </ContextMenuContent>
      </ContextMenu>

      {terminal.status === 'detached' && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2 text-ui"
        >
          <p className="font-ui-strong">{t('terminal.detached.title')}</p>
          <p>{t('terminal.detached.description')}</p>
          <span className="flex-1" />
          <Button variant="outline" onClick={onReattach}>
            {t('terminal.detached.bringBack')}
          </Button>
        </div>
      )}
      {terminal.status === 'exited' && (
        <ExitBar terminal={terminal} onNew={onNew} onClose={onClose} />
      )}
    </section>
  );
}
