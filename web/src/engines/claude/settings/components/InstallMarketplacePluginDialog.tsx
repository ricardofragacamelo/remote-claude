import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import type { ConfirmFooterKeys } from '@/shared/components/ConfirmFooterButtons';
import { ConfirmFooterButtons } from '@/shared/components/ConfirmFooterButtons';
import { DialogFrame } from '@/shared/components/DialogFrame';
import type {
  InstallMarketplaceFlow,
  InstallMarketplaceState,
} from '../hooks/useInstallMarketplaceFlow';
import { pinLabel } from '../lib/marketplace-origin';
import type { MarketplaceCatalogEntry } from '../types/plugin';

/** The i18n keys of this dialog's own footer — declared once, outside any JSX. */
const FOOTER_KEYS: ConfirmFooterKeys = {
  cancel: 'engines.claude.marketplace.installCancel',
  confirm: 'engines.claude.marketplace.install',
  busy: 'engines.claude.marketplace.installing',
};

export interface InstallMarketplacePluginDialogProps {
  readonly flow: InstallMarketplaceFlow;
}

/**
 * The confirm of installing a plugin from a declared marketplace (plan 13, B-47, B-29, S-212):
 * chosen already, from the catalogue on screen — this dialog only confirms. There is no network
 * preview to show first the way the local-add wizard has (`services/plugin.service.ts`'s own doc on
 * `installMarketplacePlugin` explains why: a catalogue entry carries only a name, a description and
 * whether it is supported — nothing to preview beyond what the catalogue already showed). Nothing is
 * downloaded until "Install" is pressed.
 */
export function InstallMarketplacePluginDialog({
  flow,
}: InstallMarketplacePluginDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const state = flow.state;

  return (
    <DialogFrame
      open={state !== null}
      onClose={flow.cancel}
      title={t('engines.claude.marketplace.installTitle', { name: state?.entry.name ?? '' })}
      description={t('engines.claude.marketplace.installHint', {
        marketplace: state?.marketplace ?? '',
      })}
      footer={
        <ConfirmFooterButtons
          keys={FOOTER_KEYS}
          busy={state?.installing ?? false}
          onCancel={flow.cancel}
          onConfirm={() => {
            void flow.confirm();
          }}
        />
      }
    >
      {state !== null && <DialogBody state={state} />}
    </DialogFrame>
  );
}

/** What the entry is, where it comes from when that is another repository, and what went wrong. */
function DialogBody({ state }: { readonly state: InstallMarketplaceState }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      {state.entry.description !== null && <p className="text-ui">{state.entry.description}</p>}
      {state.entry.sourceType === 'git' && <ExternalOrigin entry={state.entry} />}
      {state.error !== null && <ErrorState error={state.error} />}
    </div>
  );
}

/**
 * Where the code of an entry from another repository comes from — the repository in full, the
 * folder, and the version the catalogue fixes it at — said before the click, so trusting it is a
 * decision taken seeing where from (plan 29, B-09; D-05).
 */
function ExternalOrigin({ entry }: { readonly entry: MarketplaceCatalogEntry }): React.JSX.Element {
  const { t } = useTranslation();
  const pin = pinLabel(entry.pin);

  return (
    <div className="flex flex-col gap-1">
      <p className="text-ui-sm text-warning">
        {t('engines.claude.marketplace.installExternalWarning')}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-ui-sm">
        <dt className="text-muted-foreground">
          {t('engines.claude.marketplace.installRepository')}
        </dt>
        <dd className="break-all font-mono">{entry.repository}</dd>
        <dt className="text-muted-foreground">{t('engines.claude.marketplace.installPath')}</dt>
        <dd className="break-all font-mono">
          {entry.path ?? t('engines.claude.marketplace.installPathRoot')}
        </dd>
        <dt className="text-muted-foreground">{t('engines.claude.marketplace.installPin')}</dt>
        <dd className="font-mono">{pin ?? t('engines.claude.marketplace.installPinLatest')}</dd>
      </dl>
    </div>
  );
}
