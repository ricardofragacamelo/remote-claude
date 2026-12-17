import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { QUICK_ASKS } from '../lib/quick-asks';
import type { Ask } from '../lib/quick-asks';

/**
 * The requests made ready (plan 41, B-09; D-08): one click, and the request goes — its words in the
 * conversation as the person's. Shown while nothing is being answered.
 */
export function BuilderQuickAsks({
  disabled,
  onAsk,
}: {
  readonly disabled: boolean;
  onAsk(ask: Ask): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('workflowEditor.ask.title')} className="flex flex-wrap gap-1.5">
      {QUICK_ASKS.map(({ id, icon: Icon, intent, labelKey, promptKey }) => (
        <Button
          key={id}
          variant="outline"
          size="sm"
          className="h-auto gap-1.5 py-1 text-ui-xs whitespace-normal"
          disabled={disabled}
          onClick={() => {
            onAsk({ prompt: t(promptKey), intent });
          }}
        >
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {t(labelKey)}
        </Button>
      ))}
    </div>
  );
}
