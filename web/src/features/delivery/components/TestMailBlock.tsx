import { Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import type { TestMail } from '../hooks/useTestMail';
import type { TestMailOutcome } from '../lib/test-mail-outcome';

export interface TestMailBlockProps {
  readonly test: TestMail;
  /** The address the mail goes to — said when the server took it. */
  readonly address: string | null;
}

/**
 * "Send a test email" (S-94): the button — off while one flies and, after an answer, until the
 * server takes the next one, saying how long —, what it does, and what came of the last one.
 */
export function TestMailBlock({ test, address }: TestMailBlockProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div id="setting-mailTest" tabIndex={-1} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={test.sending || test.wait > 0} onClick={test.send}>
          <Send className="size-4" aria-hidden />
          {test.label}
        </Button>
        <p className="text-ui-sm text-muted-foreground">{t('mail.settings.testTip')}</p>
      </div>
      {test.outcome !== null && (
        <Outcome outcome={test.outcome} address={address} seconds={test.wait} />
      )}
    </div>
  );
}

/** How the last test ended: taken is a status; a refusal an alert, in the backend's words. */
function Outcome({
  outcome,
  address,
  seconds,
}: {
  readonly outcome: TestMailOutcome;
  readonly address: string | null;
  readonly seconds: number;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  switch (outcome.kind) {
    case 'sent':
      return (
        <p role="status" className="text-ui-sm text-success">
          {t('mail.settings.testSent', { address: address ?? '' })}
        </p>
      );
    case 'rateLimited':
      // Said while the wait lasts: at zero the button says it is ready again.
      return seconds === 0 ? null : (
        <p role="alert" className="text-ui-sm text-destructive">
          {t('mail.settings.testRateLimited', { seconds })}
        </p>
      );
    case 'refused':
      return (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(outcome.error.messageKey, outcome.error.params)}
        </p>
      );
  }
}
