import { useTranslation } from 'react-i18next';

import type { AuditEventFact } from '@remote-claude/contracts';

/**
 * A fact of the account in the list. This phase names it by its kind and its subject; the sentence of
 * each kind is the registry of plan 14, B-26 (F3). A kind this build does not know still shows, raw.
 */
export function EventLine({ event }: { readonly event: AuditEventFact }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-ui text-ui-xs text-muted-foreground">
        {t('audit.event.fact', { kind: event.kind })}
      </span>
      <span className="truncate text-ui-sm" title={event.subjectLabel}>
        {event.subjectLabel}
      </span>
    </span>
  );
}
