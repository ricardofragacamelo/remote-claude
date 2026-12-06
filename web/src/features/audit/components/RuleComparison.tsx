import { useTranslation } from 'react-i18next';

import type { AuditInvocation, AuditInvocationStep } from '@remote-claude/contracts';

import { actionText, useRule } from '@/features/permission';
import { ErrorState } from '@/shared/components/ErrorState';
import { decisionVariant } from '../lib/story';

export interface RuleComparisonProps {
  readonly invocation: AuditInvocation;
  readonly decided: AuditInvocationStep | undefined;
}

/**
 * The rule that answered, beside the call it answered (plan 14, B-29): its pattern in the canonical
 * grammar, as written, and why it answered — the part it matched, in the words the domain's own reach
 * gives (S-124). The client never compares the pattern with the call. A rule of the session was never
 * written, and says so (S-125).
 */
export function RuleComparison({
  invocation,
  decided,
}: RuleComparisonProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const ruleId = invocation.decision.ruleId;

  if (decisionVariant(invocation, decided) === 'bySessionRule') {
    return <p className="text-ui-xs text-muted-foreground">{t('audit.rule.sessionRule')}</p>;
  }
  return ruleId === null ? null : <SavedRule ruleId={ruleId} />;
}

function SavedRule({ ruleId }: { readonly ruleId: string }): React.JSX.Element {
  const { t } = useTranslation();
  const { load, reload } = useRule(ruleId);

  if (load.status === 'loading') {
    return <p className="text-ui-xs text-muted-foreground">{t('audit.rule.loading')}</p>;
  }
  if (load.status === 'failed') {
    return <ErrorState error={load.error} onRetry={reload} />;
  }

  const rule = load.value;
  return (
    <div className="flex flex-col gap-1 text-ui-sm">
      <code className="self-start rounded bg-muted px-1 font-code">
        {rule.legacyPattern ?? rule.pattern}
      </code>
      {rule.reach == null ? (
        <p className="text-ui-xs text-muted-foreground">
          {rule.disabledReason == null
            ? t('audit.rule.noReach')
            : t(rule.disabledReason.messageKey, rule.disabledReason.params)}
        </p>
      ) : (
        <p>{t('audit.rule.matched', { action: actionText(rule.reach, rule.kind, t) })}</p>
      )}
    </div>
  );
}
