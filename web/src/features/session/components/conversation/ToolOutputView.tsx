import { useTranslation } from 'react-i18next';

import { formatBytes } from '@/features/editor';
import { Button } from '@/shared/components/ui/button';
import type { ToolOutput, ToolResult } from '../../hooks/useToolResult';
import type { ToolExecution } from '../../types/live-session';
import { AnsiText } from './AnsiText';

/**
 * Whether the whole output of a tool can be asked for: it finished — a tool still running has no
 * result yet (S-116), and a refused one has only the refusal — and it is of the main conversation,
 * the only chain the route reads (plan 22, S-28).
 */
export function hasToolResult(tool: ToolExecution): boolean {
  return (tool.status === 'succeeded' || tool.status === 'failed') && tool.parentToolUseId === null;
}

/**
 * What a tool said, as text: the whole output once it arrived, with the place of the cut marked when
 * the route sent only the start and the end — the end `tool.completed` carried (`summary`) until then.
 */
export function toolOutputText(
  summary: string | null,
  output: ToolOutput | null,
  marker: string,
): string | null {
  if (output === null) {
    return summary;
  }

  return output.cutAt === null
    ? output.text
    : `${output.text.slice(0, output.cutAt)}\n${marker}\n${output.text.slice(output.cutAt)}`;
}

export interface ToolOutputViewProps {
  /** The end `tool.completed` carried — what is shown until the whole output arrives. */
  readonly summary: string | null;
  readonly result: ToolResult;
}

/**
 * What a tool said: the end the timeline keeps (`summary`) until the whole output arrives — asked
 * for once (plan 22, B-29) —, then the whole of it. Cut by the server, it says how large it was and
 * marks where it was cut (S-114); not arrived, it keeps the end and says so, with "try again"
 * (S-115). The conversation and the Output tab of the panel draw it alike (plan 12, B-18).
 */
export function ToolOutputView({ summary, result }: ToolOutputViewProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { output } = result;
  const text = toolOutputText(summary, output, t('sessions.toolRow.outputCut'));

  return (
    <>
      {text !== null && text !== '' && <AnsiText output={text} />}
      {result.isLoading && (
        <p role="status" className="text-ui-xs text-muted-foreground">
          {t('sessions.toolRow.outputLoading')}
        </p>
      )}
      {output?.truncated === true && (
        <p className="text-ui-xs text-muted-foreground">
          {t('sessions.toolRow.outputTruncated', {
            size: formatBytes(output.bytes, i18n.language),
          })}
        </p>
      )}
      {result.error !== null && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-ui-xs text-warning">
          <span>{t('sessions.toolRow.outputFailed')}</span>
          <Button variant="outline" onClick={result.retry}>
            {t('common.action.retry')}
          </Button>
        </div>
      )}
    </>
  );
}
