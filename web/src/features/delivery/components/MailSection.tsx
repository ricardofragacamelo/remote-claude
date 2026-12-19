import { Link } from '@tanstack/react-router';
import { CircleCheck, CircleOff, MailQuestion } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/shared/components/Badge';
import { formatMoment } from '@/shared/lib/moment';
import { useMailStatus } from '../hooks/useMailStatus';
import { useTestMail } from '../hooks/useTestMail';
import type { MailStatus } from '../types/delivery';
import { FactRow } from './FactRow';
import { SectionFrame } from './SectionFrame';
import { TestMailBlock } from './TestMailBlock';

/** The group of "Environment variables" where the mail server is set (ADR-033, D-22). */
export const MAIL_VARIABLES_GROUP = 'emailAndWebhooks';

/** The written parts of the help the drawer reads from its prefix — named here, as every screen does. */
export const MAIL_HELP_PARTS = [
  'mail.help.what',
  'mail.help.states',
  'mail.help.notRecorded',
] as const;

/** The section's texts. */
const KEYS = {
  title: 'mail.settings.title',
  purpose: 'mail.settings.purpose',
  loading: 'mail.settings.loading',
  help: 'mail.help',
};

/**
 * Settings › Email (plan 37, B-15, S-93, S-94): whether this server sends mail and, when it does not,
 * what is missing and where it is set — the group "Email and webhooks" of "Environment variables",
 * never a second form of the mail server —; the address in use, the one the identity provider
 * verified and the only possible destination; and the test mail, with its answer.
 */
export function MailSection(): React.JSX.Element {
  const query = useMailStatus();
  return (
    <SectionFrame keys={KEYS} query={query}>
      {query.data !== undefined && <MailFacts status={query.data} />}
    </SectionFrame>
  );
}

/** The three facts of the mail, and the test. */
function MailFacts({ status }: { readonly status: MailStatus }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const test = useTestMail();
  return (
    <>
      <ul className="divide-y divide-border rounded-lg border border-border">
        <FactRow
          id="mailState"
          label={t('mail.settings.stateLabel')}
          tip={t('mail.settings.stateTip')}
          note={<ServerNote configured={status.configured} />}
        >
          {status.configured ? (
            <Badge tone="success" icon={CircleCheck} label={t('mail.settings.on')} />
          ) : (
            <Badge tone="warning" icon={CircleOff} label={t('mail.settings.off')} />
          )}
        </FactRow>
        <FactRow
          id="mailAddress"
          label={t('mail.settings.addressLabel')}
          tip={t('mail.settings.addressTip')}
          note={
            status.address === null
              ? t('mail.settings.missingAddress')
              : t('mail.settings.onlyDestination')
          }
        >
          {status.address === null ? (
            <Badge tone="warning" icon={MailQuestion} label={t('mail.settings.noAddress')} />
          ) : (
            <span className="break-all font-mono text-ui-sm">{status.address}</span>
          )}
        </FactRow>
        <FactRow
          id="mailLastTest"
          label={t('mail.settings.lastTestLabel')}
          tip={t('mail.settings.lastTestTip')}
        >
          {status.lastTestAt === null ? (
            <span className="text-muted-foreground">{t('mail.settings.neverTested')}</span>
          ) : (
            <time dateTime={status.lastTestAt}>
              {formatMoment(status.lastTestAt, i18n.language)}
            </time>
          )}
        </FactRow>
      </ul>
      <TestMailBlock test={test} address={status.address} />
    </>
  );
}

/** What the state means: mail leaves — or what is missing, and the way to where it is set. */
function ServerNote({ configured }: { readonly configured: boolean }): React.JSX.Element {
  const { t } = useTranslation();
  if (configured) {
    return <>{t('mail.settings.onHelp')}</>;
  }
  return (
    <span className="flex flex-col items-start gap-1">
      <span>{t('mail.settings.missingServer')}</span>
      <Link
        to="/settings/$section"
        params={{ section: 'environment' }}
        search={{ group: MAIL_VARIABLES_GROUP }}
        className="text-foreground underline underline-offset-4"
      >
        {t('mail.settings.openVariables')}
      </Link>
    </span>
  );
}
