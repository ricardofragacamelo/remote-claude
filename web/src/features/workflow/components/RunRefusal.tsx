import { useTranslation } from 'react-i18next';

import { keyOf, REMEDIATION_KEYS } from '../lib/labels';
import { durationText } from '../lib/run-state';
import { ErrorLine } from './ErrorLine';

/** Where a remediation was applied from, in words — named in full for the i18n check. */
const FROM_KEYS: Readonly<Record<string, string>> = {
  web: 'workflow.stale.fromWeb',
  mobile: 'workflow.stale.fromMobile',
  profile: 'workflow.stale.fromProfile',
};

/**
 * The refusal of the last control or remediation — and, when another screen got there first, who
 * applied what, from where and how long ago (S-191): "applied by you, on the phone, 10 s ago". The
 * run is read again by the hook that was refused.
 */
export function RunRefusal({
  error,
  now,
}: {
  readonly error: {
    readonly code: string;
    readonly messageKey: string;
    readonly params: Readonly<Record<string, unknown>>;
  } | null;
  readonly now: number;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const at = error?.code === 'WORKFLOW_REMEDIATION_STALE' ? error.params['at'] : undefined;
  if (error === null || typeof at !== 'string') {
    return <ErrorLine error={error} />;
  }
  const from = String(error.params['from'] ?? '');
  const action = String(error.params['action'] ?? '');
  return (
    <p role="alert" className="text-ui-sm">
      {t('workflow.stale.applied', {
        action: t(keyOf(REMEDIATION_KEYS, action, 'workflow.remediation.unknown')),
        from: t(keyOf(FROM_KEYS, from, 'workflow.stale.fromElsewhere')),
        ago: durationText(Math.max(0, now - Date.parse(at))),
      })}
    </p>
  );
}
