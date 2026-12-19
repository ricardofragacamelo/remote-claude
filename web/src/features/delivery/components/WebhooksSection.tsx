import { FileLock2, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/shared/components/Badge';
import { Callout } from '@/shared/components/Callout';
import { EmptyState } from '@/shared/components/EmptyState';
import { InfoTip } from '@/shared/components/InfoTip';
import { useWebhookAllowlist } from '../hooks/useWebhookAllowlist';
import type { WebhookEntry } from '../types/delivery';
import { SectionFrame } from './SectionFrame';

/** The written parts of the help the drawer reads from its prefix — named here, as every screen does. */
export const WEBHOOK_HELP_PARTS = [
  'webhook.help.what',
  'webhook.help.states',
  'webhook.help.notRecorded',
] as const;

/** The section's texts. */
const KEYS = {
  title: 'webhook.settings.title',
  purpose: 'webhook.settings.purpose',
  loading: 'webhook.settings.loading',
  help: 'webhook.help',
};

/**
 * Settings › Webhooks (plan 37, B-15, S-95): the entries of the allowlist the person may call —
 * name, origin, path prefix and the names of the fixed headers, never a value, which the backend
 * does not send —, read-only, with where the list comes from (D-09).
 */
export function WebhooksSection(): React.JSX.Element {
  const { t } = useTranslation();
  const query = useWebhookAllowlist();
  return (
    <SectionFrame
      keys={KEYS}
      query={query}
      notice={
        <Callout
          icon={FileLock2}
          title={t('webhook.settings.source')}
          action={
            <span className="flex shrink-0 items-center gap-1">
              <Badge icon={Lock} label={t('webhook.settings.readOnly')} />
              <InfoTip
                label={t('webhook.settings.about', { item: t('webhook.settings.readOnly') })}
                sections={[
                  { heading: t('webhook.settings.what'), body: t('webhook.settings.readOnlyTip') },
                ]}
              />
            </span>
          }
        />
      }
    >
      {query.data !== undefined && <WebhookList entries={query.data} />}
    </SectionFrame>
  );
}

/** The entries — or, with none, who adds one and where. */
function WebhookList({
  entries,
}: {
  readonly entries: readonly WebhookEntry[];
}): React.JSX.Element {
  const { t } = useTranslation();
  if (entries.length === 0) {
    return (
      <EmptyState
        title={t('webhook.settings.empty')}
        description={t('webhook.settings.emptyHelp')}
      />
    );
  }
  return (
    <section id="setting-webhookList" tabIndex={-1} className="flex flex-col gap-2">
      <p className="text-ui-sm text-muted-foreground">
        {t('webhook.settings.count', { count: entries.length })}
      </p>
      <ul aria-label={t('webhook.settings.caption')} className="flex flex-col gap-2">
        {entries.map((entry) => (
          <li
            key={`${entry.origin}${entry.pathPrefix}`}
            data-testid="webhook-entry"
            className="flex flex-col gap-2 rounded-lg border border-border p-3"
          >
            <dl className="grid gap-x-4 gap-y-1 text-ui-sm sm:grid-cols-[max-content_1fr]">
              <Term label={t('webhook.settings.label')} tip={t('webhook.settings.labelTip')} />
              <dd className="text-ui font-ui-strong break-words">{entry.label}</dd>
              <Term label={t('webhook.settings.origin')} tip={t('webhook.settings.originTip')} />
              <dd className="break-all font-mono">{entry.origin}</dd>
              <Term
                label={t('webhook.settings.pathPrefix')}
                tip={t('webhook.settings.pathPrefixTip')}
              />
              <dd className="break-all font-mono">{entry.pathPrefix}</dd>
              <Term label={t('webhook.settings.headers')} tip={t('webhook.settings.headersTip')} />
              <dd className="flex flex-wrap gap-1">
                {entry.headers.length === 0 ? (
                  <span className="text-muted-foreground">{t('webhook.settings.noHeaders')}</span>
                ) : (
                  entry.headers.map((name) => (
                    <code key={name} className="rounded bg-muted px-1.5 text-ui-xs">
                      {name}
                    </code>
                  ))
                )}
              </dd>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The name of a fact of an entry, with what it means. */
function Term({ label, tip }: { readonly label: string; readonly tip: string }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <dt className="flex items-center gap-1 text-muted-foreground">
      {label}
      <InfoTip
        label={t('webhook.settings.about', { item: label })}
        sections={[{ heading: t('webhook.settings.what'), body: tip }]}
      />
    </dt>
  );
}
