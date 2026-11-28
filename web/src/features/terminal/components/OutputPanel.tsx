import { ArrowDownToLine, CircleHelp, Copy, Eraser } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ToolOutputView, toolOutputText } from '@/features/session';
import type { FolderViewProps } from '@/features/workbench';
import { EmptyState } from '@/shared/components/EmptyState';
import { IconButton } from '@/shared/components/IconButton';
import { useCopy } from '@/shared/hooks/useCopy';
import { toolLine } from '@/shared/lib/tool-label';
import { useShellOutput } from '../hooks/useShellOutput';
import { OutputHelp } from './OutputHelp';

/**
 * The Output tab of the bottom panel (plan 12, B-18, S-140): what the agent's shell commands said,
 * in the sessions this folder tab observes — the whole of it once a command finished, as the
 * conversation shows it unfolded — coloured as the terminal coloured it, followed live, copied,
 * cleared. Chosen by the canonical kind, never by an engine's own tool name. Without a
 * session, it says where the output will come from.
 */
export function OutputPanel({ folder }: FolderViewProps): React.JSX.Element {
  const { t } = useTranslation();
  const output = useShellOutput(folder);
  const [helpOpen, setHelpOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const marker = t('sessions.toolRow.outputCut');
  // What is copied is what is shown: the whole output where it arrived, the end where not yet.
  const text = output.runs
    .map((run) =>
      [
        toolLine(run.tool, t).text,
        toolOutputText(run.tool.summary, run.result.output, marker) ?? '',
      ].join('\n'),
    )
    .join('\n\n');
  const { state: copied, copy } = useCopy(text);

  useEffect(() => {
    const element = list.current;
    if (output.follow && element !== null) element.scrollTop = element.scrollHeight;
  }, [output.follow, output.runs]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div
        role="toolbar"
        aria-label={t('terminal.output.toolbar')}
        className="flex shrink-0 items-center gap-0.5 border-b border-border px-1"
      >
        <IconButton
          label={t('terminal.output.follow')}
          icon={ArrowDownToLine}
          aria-pressed={output.follow}
          onClick={() => {
            output.setFollow(!output.follow);
          }}
        />
        <IconButton
          label={t('terminal.output.copy')}
          icon={Copy}
          disabled={output.runs.length === 0}
          onClick={() => {
            copy();
          }}
        />
        <IconButton
          label={t('terminal.output.clear')}
          icon={Eraser}
          disabled={output.runs.length === 0}
          onClick={output.clear}
        />
        {copied === 'failed' && (
          <p role="alert" className="px-2 text-ui-sm">
            {t('terminal.clipboard.refused')}
          </p>
        )}
        <span className="flex-1" />
        <IconButton
          label={t('terminal.output.helpButton')}
          icon={CircleHelp}
          onClick={() => {
            setHelpOpen(true);
          }}
        />
      </div>

      <div ref={list} className="min-h-0 flex-1 overflow-y-auto p-2">
        {!output.observing ? (
          <EmptyState
            title={t('terminal.output.noSessionsTitle')}
            description={t('terminal.output.noSessionsDescription')}
          />
        ) : output.runs.length === 0 ? (
          <EmptyState
            title={t('terminal.output.emptyTitle')}
            description={t('terminal.output.emptyDescription')}
          />
        ) : (
          <ol aria-label={t('terminal.output.list')} className="flex flex-col gap-3">
            {output.runs.map(({ tool, result }) => (
              <li key={tool.toolUseId} className="flex flex-col gap-1">
                <p className="text-ui font-ui-strong">
                  {toolLine(tool, t).text}
                  <span className="ml-2 font-normal text-muted-foreground">
                    {tool.status === 'running'
                      ? t('terminal.output.running', { elapsed: tool.elapsed ?? '' })
                      : t(`terminal.outputStatus.${tool.status}`)}
                  </span>
                </p>
                <ToolOutputView summary={tool.summary} result={result} />
              </li>
            ))}
          </ol>
        )}
      </div>
      <OutputHelp open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}
