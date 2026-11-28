import { useTranslation } from 'react-i18next';

import type { LogTail } from '../hooks/useLogTail';
import { clockTime } from '../lib/log-format';
import type { LogCapabilities } from '../types/logs';

/** What the bar of the list says while following — named in full so the i18n check sees each one. */
const TAIL_KEYS: Readonly<Record<Exclude<LogTail['status'], 'off' | 'refused'>, string>> = {
  starting: 'diagnostics.logs.tailStarting',
  live: 'diagnostics.logs.tailLive',
  interrupted: 'diagnostics.logs.tailInterrupted',
  ended: 'diagnostics.logs.tailEnded',
};

export interface LogListBarProps {
  readonly buffer: LogCapabilities['buffer'];
  readonly locale: string;

  /** Lines that left the view for its ceiling. */
  readonly trimmed: number;
  readonly tail: LogTail;
}

/**
 * The bar over the list (plan 18, B-17, B-19): what the buffer keeps — since the backend started,
 * and how many lines left it for lack of room —, how many old lines left this view for its ceiling
 * (S-68), and where following stands — live, the socket down and coming back by itself, a ceiling
 * that refused it and waits for "try again" (S-70).
 */
export function LogListBar({ buffer, locale, trimmed, tail }: LogListBarProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ui-sm text-muted-foreground">
      {buffer !== undefined && (
        <span>{t('diagnostics.logs.since', { time: clockTime(buffer.startedAt, locale) })}</span>
      )}
      {buffer !== undefined && buffer.evicted > 0 && (
        <span>{t('diagnostics.logs.evicted', { count: buffer.evicted })}</span>
      )}
      {trimmed > 0 && (
        <span role="status">{t('diagnostics.logs.trimmed', { count: trimmed })}</span>
      )}
      <TailState tail={tail} />
    </div>
  );
}

function TailState({ tail }: Pick<LogListBarProps, 'tail'>): React.JSX.Element | null {
  const { t } = useTranslation();

  if (tail.status === 'off') {
    return null;
  }

  if (tail.status === 'refused') {
    return (
      <span role="alert" className="flex flex-wrap items-center gap-2 text-destructive">
        {tail.error === null ? null : t(tail.error.messageKey, tail.error.params)}
        <button
          type="button"
          className="inline-flex min-h-touch items-center rounded-md px-2 text-foreground underline underline-offset-4 md:min-h-7"
          onClick={tail.retry}
        >
          {t('common.action.retry')}
        </button>
      </span>
    );
  }

  return <span role="status">{t(TAIL_KEYS[tail.status])}</span>;
}
