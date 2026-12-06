import { useTranslation } from 'react-i18next';

import { agoFrom } from '@/shared/lib/relative-time';
import type { AnswerEnd } from '../lib/decision-outcome';

export interface DecisionOutcomeProps {
  readonly end: AnswerEnd;
  readonly now: Date;
}

/**
 * How a decision ended, said on its card (B-14, S-76, S-77): answered — by the person, from here or
 * from the phone, or by the deadline —, withdrawn, cancelled or expired, or an answer that did not go.
 */
export function DecisionOutcome({ end, now }: DecisionOutcomeProps): React.JSX.Element {
  const { t, i18n } = useTranslation();

  if (end.kind === 'answered') {
    const when = end.at === null ? '' : agoFrom(end.at, now, i18n.language);
    const key = end.byDeadline
      ? 'decisions.outcome.byDeadline'
      : end.from === 'mobile'
        ? 'decisions.outcome.byYouOnPhone'
        : 'decisions.outcome.byYou';

    return (
      <p role="status" className="text-ui-sm text-muted-foreground">
        {t(key, { when })}
      </p>
    );
  }

  if (end.kind === 'gone') {
    return (
      <p role="status" className="text-ui-sm text-muted-foreground">
        {t(
          `decisions.outcome.${end.reason === 'cancelled' || end.reason === 'expired' ? end.reason : 'superseded'}`,
        )}
      </p>
    );
  }

  return (
    <p role="alert" className="text-ui-sm text-destructive">
      {end.kind === 'invalid'
        ? t('decision.error.answerInvalid')
        : t(end.error.messageKey, end.error.params)}
    </p>
  );
}
