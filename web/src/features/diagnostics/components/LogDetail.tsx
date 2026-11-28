import { Copy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { lineJson, lineObject } from '../lib/log-format';
import type { LogEntry } from '../types/logs';
import { JsonTree } from './JsonTree';
import { LevelChip } from './LevelChip';
import { LogMark } from './LogMark';

export interface LogDetailProps {
  readonly entry: LogEntry;
  readonly headingId: string;
  onCopy(text: string): void;
  onClose(): void;
}

/**
 * One line, opened (plan 18, B-17, S-58): its message in full, its marks — how many values the
 * redaction removed, whether it was cut or was not JSON — and the whole structured line as a tree,
 * with "copy line" for all of it.
 */
export function LogDetail({
  entry,
  headingId,
  onCopy,
  onClose,
}: LogDetailProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id={headingId}
            tabIndex={-1}
            className="flex items-center gap-2 text-ui font-ui-strong focus-visible:outline-2 focus-visible:outline-ring"
          >
            <LevelChip level={entry.level} />
            <span className="font-code">{entry.op ?? entry.module ?? entry.service}</span>
          </h2>
          <p className="text-ui break-words whitespace-pre-wrap">{entry.msg}</p>
          <div className="flex flex-wrap items-center gap-1">
            {entry.redacted > 0 && (
              <span className="text-ui-xs text-muted-foreground">
                {t('diagnostics.logs.redactedCount', { count: entry.redacted })}
              </span>
            )}
            {entry.redacted > 0 && <LogMark kind="redacted" />}
            {entry.truncated && <LogMark kind="truncated" />}
            {entry.unparsed && <LogMark kind="unparsed" />}
          </div>
        </div>
        <div className="flex shrink-0">
          <IconButton
            icon={Copy}
            label={t('diagnostics.logs.copyLine')}
            onClick={() => {
              onCopy(lineJson(entry));
            }}
          />
          <IconButton icon={X} label={t('diagnostics.logs.closeLine')} onClick={onClose} />
        </div>
      </div>
      <JsonTree value={lineObject(entry)} onCopy={onCopy} />
    </div>
  );
}
