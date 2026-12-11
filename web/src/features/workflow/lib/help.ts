import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';

/**
 * The parts of the help of the chained work (plan 34, B-33, S-196) — the autonomy profiles, the
 * verification and its rules, the remediations, the preflight and the parked batches —, each opened
 * from where the term appears by a "Learn more" at its id.
 */
export function workflowHelpExtras(t: TFunction): readonly HelpExtra[] {
  return [
    {
      id: 'autonomy',
      heading: t('workflow.topic.autonomyHeading'),
      body: t('workflow.topic.autonomyBody'),
    },
    {
      id: 'verification',
      heading: t('workflow.topic.verificationHeading'),
      body: t('workflow.topic.verificationBody'),
    },
    {
      id: 'remediations',
      heading: t('workflow.topic.remediationsHeading'),
      body: t('workflow.topic.remediationsBody'),
    },
    {
      id: 'preflight',
      heading: t('workflow.topic.preflightHeading'),
      body: t('workflow.topic.preflightBody'),
    },
    {
      id: 'parking',
      heading: t('workflow.topic.parkingHeading'),
      body: t('workflow.topic.parkingBody'),
    },
  ];
}
