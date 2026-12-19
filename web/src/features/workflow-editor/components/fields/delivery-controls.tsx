import { Link } from '@tanstack/react-router';
import { CircleCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useMailStatus, useWebhookAllowlist } from '@/features/delivery';
import { Button } from '@/shared/components/ui/button';
import { startOf, webhookOf } from '../../lib/webhook-match';
import { ChoiceSelect, DraftInput } from './controls';
import type { ControlProps } from './controls';

const HINT = 'text-ui-xs text-muted-foreground';
const LINK = 'text-ui-xs underline underline-offset-4';

/**
 * The address of a `webhook.call` (plan 37, B-16, D-26, S-116): a line of text, with the webhooks
 * the person may call as suggestions and a way to start from each, and which one the address is
 * inside. Without any, what to do — the validator's `webhookNotAllowed` comes under the field.
 */
export function WebhookControl({ id, value, invalid, commit }: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  const allowlist = useWebhookAllowlist();
  const entries = allowlist.data ?? [];
  const inside = typeof value === 'string' ? webhookOf(value, entries) : null;
  const list = `${id}-webhooks`;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <DraftInput
        id={id}
        value={value}
        list={list}
        type="url"
        inputMode="url"
        placeholder={t('workflowEditor.webhook.placeholder')}
        invalid={invalid}
        className="font-mono"
        read={(draft) => (draft.trim() === '' ? undefined : draft.trim())}
        commit={commit}
      />
      <datalist id={list}>
        {entries.map((entry) => (
          <option key={startOf(entry)} value={startOf(entry)} label={entry.label} />
        ))}
      </datalist>
      {inside !== null && (
        <p className="flex items-center gap-1 text-ui-xs text-success">
          <CircleCheck className="size-3.5" aria-hidden />
          {t('workflowEditor.webhook.inside', { label: inside.label })}
        </p>
      )}
      <WebhookChoices
        loading={allowlist.isLoading}
        failed={allowlist.error}
        entries={entries}
        onPick={(address) => {
          commit(address);
        }}
      />
    </div>
  );
}

/** The webhooks to start from — or that they are being read, could not be, or there are none. */
function WebhookChoices({
  loading,
  failed,
  entries,
  onPick,
}: {
  readonly loading: boolean;
  readonly failed: {
    readonly messageKey: string;
    readonly params: Readonly<Record<string, unknown>>;
  } | null;
  readonly entries: readonly {
    readonly label: string;
    readonly origin: string;
    readonly pathPrefix: string;
  }[];
  onPick(address: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (loading) {
    return <p className={HINT}>{t('workflowEditor.webhook.loading')}</p>;
  }
  if (failed !== null) {
    return (
      <p role="alert" className="text-ui-xs text-destructive">
        {t(failed.messageKey, failed.params)}
      </p>
    );
  }
  if (entries.length === 0) {
    return (
      <p className={HINT}>
        {t('workflowEditor.webhook.none')}{' '}
        <Link to="/settings/$section" params={{ section: 'webhooks' }} className={LINK}>
          {t('workflowEditor.webhook.see')}
        </Link>
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map((entry) => (
        <Button
          key={startOf(entry)}
          type="button"
          size="sm"
          variant="outline"
          title={t('workflowEditor.webhook.useTip', {
            origin: entry.origin,
            prefix: entry.pathPrefix,
          })}
          onClick={() => {
            onPick(startOf(entry));
          }}
        >
          {t('workflowEditor.webhook.use', { label: entry.label })}
        </Button>
      ))}
    </div>
  );
}

/**
 * The `to` of an `email.send` (plan 37, B-16, D-07, S-116): the owner and nobody else — "Me" with
 * the address the identity provider verified, the default —, or that address written out. Any other
 * value is kept, and said not to be theirs; the validator's `recipientNotVerified` comes under it.
 */
export function RecipientControl({ id, value, invalid, commit }: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  const address = useMailStatus().data?.address ?? null;
  const written = typeof value === 'string' && value !== 'me' ? value : '';
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <ChoiceSelect
        id={id}
        value={written}
        invalid={invalid}
        onPick={(next) => {
          commit(next ?? undefined);
        }}
      >
        <option value="">
          {address === null
            ? t('workflowEditor.recipient.meUnknown')
            : t('workflowEditor.recipient.me', { address })}
        </option>
        {address !== null && address !== written && (
          <option value={address}>{t('workflowEditor.recipient.written', { address })}</option>
        )}
        {written !== '' && (
          <option value={written}>
            {written === address
              ? t('workflowEditor.recipient.written', { address })
              : t('workflowEditor.recipient.other', { to: written })}
          </option>
        )}
      </ChoiceSelect>
      <p className={HINT}>
        {t('workflowEditor.recipient.only')}{' '}
        <Link to="/settings/$section" params={{ section: 'mail' }} className={LINK}>
          {t('workflowEditor.recipient.see')}
        </Link>
      </p>
    </div>
  );
}
