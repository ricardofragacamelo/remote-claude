import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { useTerminalFacts } from '../hooks/useTerminalFacts';

/** Formats an instant as the time of day, in the language on screen. */
function timeOf(iso: string, locale: string): string {
  return new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

/**
 * What the server decides about the terminal, read only and with why (plan 12, S-156): whether it
 * is on for you — the machine's allowlist file decides, nobody from the browser —, how recent your
 * sign-in still counts for opening one, and the ceilings of terminals.
 */
export function ServerFacts(): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const facts = useTerminalFacts();
  const listing = facts.listing;

  return (
    <section
      id="setting-terminalServer"
      tabIndex={-1}
      aria-labelledby="terminal-server-title"
      className="flex flex-col gap-2 rounded-lg border border-border p-4"
    >
      <h3 id="terminal-server-title" className="text-ui font-ui-strong">
        {t('terminal.settingsServer.title')}
      </h3>
      <p className="text-ui text-muted-foreground">{t('terminal.settingsServer.why')}</p>

      {facts.folder === null && <p className="text-ui">{t('terminal.settingsServer.noFolder')}</p>}
      {facts.loading && (
        <div role="status" aria-label={t('terminal.state.loading')} className="flex flex-col gap-1">
          <Skeleton className="h-row w-1/2" />
          <Skeleton className="h-row w-1/3" />
        </div>
      )}
      {facts.error !== null && <ErrorState error={facts.error} onRetry={facts.reload} />}
      {listing !== undefined && (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-ui md:grid-cols-[auto_1fr]">
          <dt className="font-ui-strong">{t('terminal.settingsServer.enabled')}</dt>
          <dd>
            {listing.enabled
              ? t('terminal.settingsServer.enabledYes')
              : t('terminal.settingsServer.enabledNo')}
          </dd>
          <dt className="font-ui-strong">{t('terminal.settingsServer.stepUp')}</dt>
          <dd>
            {listing.stepUpUntil === null
              ? t('terminal.settingsServer.stepUpNeeded')
              : t('terminal.settingsServer.stepUpUntil', {
                  time: timeOf(listing.stepUpUntil, i18n.language),
                })}
          </dd>
          <dt className="font-ui-strong">{t('terminal.settingsServer.limits')}</dt>
          <dd>
            {t('terminal.settingsServer.limitsValue', {
              perUser: listing.maxPerUser,
              total: listing.maxConcurrent,
            })}
          </dd>
        </dl>
      )}
    </section>
  );
}
