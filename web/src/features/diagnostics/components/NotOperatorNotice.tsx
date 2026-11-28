import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { LearnMore } from '@/shared/components/LearnMore';
import { LOGS_HELP } from '../lib/logs-help';

/**
 * What somebody who does not operate this installation sees in place of the list (plan 18, B-17,
 * S-64): why the backend's log is the operator's — its lines carry what **every** user sent — and,
 * when nobody is declared at all, where an operator is declared. Known from the capabilities alone:
 * no line is ever asked for.
 */
export function NotOperatorNotice({
  configured,
}: {
  readonly configured: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-border p-6">
      <p className="flex items-center gap-2 text-sm font-medium">
        <ShieldAlert className="size-4" aria-hidden />
        {t('diagnostics.logs.notOperatorTitle')}
      </p>
      <p className="text-sm text-muted-foreground">{t('diagnostics.logs.notOperatorWhy')}</p>
      <p className="text-sm text-muted-foreground">
        {configured
          ? t('diagnostics.logs.notOperatorAsk')
          : t('diagnostics.logs.noOperatorDeclared')}
      </p>
      <LearnMore section={LOGS_HELP.operator} topic={t('diagnostics.logs.notOperatorTitle')} />
    </div>
  );
}
