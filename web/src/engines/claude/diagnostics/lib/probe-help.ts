import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';

/** The anchor of the probe's part of the health screen's help. */
export const PROBE_HELP_ID = 'health-claude-probe';

/**
 * The probe's part of the health screen's help (plan 18, B-31): what it does, that it spends the
 * quota of the account of the machine, and why only an operator, one at a time.
 */
export function probeHelp(t: TFunction): HelpExtra {
  return {
    id: PROBE_HELP_ID,
    heading: t('engines.claude.diagnostics.probeTitle'),
    body: t('engines.claude.diagnostics.probeHelp'),
  };
}
