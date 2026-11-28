import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { Panel } from '@/shared/components/Panel';
import { useBrowserFacts } from '../hooks/useBrowserFacts';
import type { BrowserFacts } from '../hooks/useBrowserFacts';

/** An instant of this browser's clock, in the person's language — or "never". */
function instant(t: TFunction, at: number | null, language: string): string {
  return at === null ? t('diagnostics.browser.never') : new Date(at).toLocaleString(language);
}

/** The announced limits, `name: value` — or "not announced yet". */
function limitsText(t: TFunction, limits: BrowserFacts['limits']): string {
  return limits === null
    ? t('diagnostics.browser.notAnnounced')
    : Object.entries(limits)
        .map(([name, value]) => `${name}: ${String(value)}`)
        .join(' · ');
}

/** Each fact of the panel: its label and its value, already said. */
function factsOf(t: TFunction, facts: BrowserFacts) {
  const offset = facts.clockOffsetMs;

  return [
    [t('diagnostics.browser.webVersion'), facts.webVersion],
    [
      t('diagnostics.browser.backendVersion'),
      facts.serverVersion ?? t('diagnostics.browser.unknown'),
    ],
    [t('diagnostics.browser.protocol'), String(facts.protocol)],
    [t('diagnostics.browser.status'), t(`connection.status.${facts.status}`)],
    [t('diagnostics.browser.connectedSince'), instant(t, facts.connectedSince, facts.language)],
    [t('diagnostics.browser.reconnections'), String(facts.reconnections)],
    [t('diagnostics.browser.lastGap'), instant(t, facts.lastGapAt, facts.language)],
    [t('diagnostics.browser.limits'), limitsText(t, facts.limits)],
    [
      t('diagnostics.browser.clock'),
      offset === null
        ? t('diagnostics.browser.unknown')
        : t('diagnostics.browser.clockOffset', { ms: offset }),
    ],
    [t('diagnostics.browser.language'), facts.language],
  ] as const;
}

/**
 * "This browser" (plan 18, B-29, S-113): what this side knows of itself and of its connection — the
 * versions of the web and of the backend, the protocol, since when the socket is up and how many
 * times it came back, the last replay with a hole, the limits the server announced, how far its clock
 * is from this one, and the language. What a person reads to a helper over the phone.
 */
export function BrowserPanel(): React.JSX.Element {
  const { t } = useTranslation();
  const facts = useBrowserFacts();

  return (
    <Panel title={t('diagnostics.browser.title')} description={t('diagnostics.browser.purpose')}>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-ui-sm sm:grid-cols-[max-content_1fr]">
        {factsOf(t, facts).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words font-code">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
