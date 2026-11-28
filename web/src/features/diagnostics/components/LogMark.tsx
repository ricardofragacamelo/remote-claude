import { CircleSlash, FileWarning, Scissors } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { useHelpPanel } from '@/shared/hooks/useHelpPanel';
import { LOGS_HELP } from '../lib/logs-help';

/** What a mark says: the redaction removed something, the line was cut, or it was not JSON. */
export type MarkKind = 'redacted' | 'truncated' | 'unparsed';

const MARKS = {
  redacted: {
    icon: CircleSlash,
    text: 'diagnostics.logs.markRedacted',
    tip: 'diagnostics.logs.markRedactedTip',
    help: LOGS_HELP.redaction,
  },
  truncated: {
    icon: Scissors,
    text: 'diagnostics.logs.markTruncated',
    tip: 'diagnostics.logs.markTruncatedTip',
    help: LOGS_HELP.buffer,
  },
  unparsed: {
    icon: FileWarning,
    text: 'diagnostics.logs.markUnparsed',
    tip: 'diagnostics.logs.markUnparsedTip',
    help: LOGS_HELP.buffer,
  },
} as const;

/**
 * A mark on a line or a value — `[REDACTED]`, cut, not JSON (plan 18, B-17, S-60) — with what it
 * means a press away: the explanation is the tooltip, and pressing it opens the part of the help
 * that says more. What the redaction removed is **not** here, and there is no way to reveal it: it
 * never left the backend.
 */
export function LogMark({ kind }: { readonly kind: MarkKind }): React.JSX.Element {
  const { t } = useTranslation();
  const show = useHelpPanel((state) => state.show);
  const mark = MARKS[kind];

  return (
    <span className="inline-flex items-center gap-0.5 rounded-sm border border-border px-1 font-code text-ui-xs text-muted-foreground">
      {t(mark.text)}
      <IconButton
        icon={mark.icon}
        label={t(mark.tip)}
        className="md:size-5"
        onClick={() => {
          show(mark.help);
        }}
      />
    </span>
  );
}
