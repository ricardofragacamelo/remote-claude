import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadStatus } from '@/shared/components/LoadStatus';
import { cn } from '@/shared/lib/utils';
import { useTemplates } from '../hooks/useWorkflowTemplates';
import { TemplateForm } from './TemplateForm';

export interface TemplatesScreenProps {
  /** A run that started — its panel opens. */
  onStarted(runId: string): void;
  /** The workflow "Customize" created. */
  onCustomized(workflowId: string): void;
}

/**
 * "Run a model" (plan 34, B-30, S-177): the models of the product, each with what it does — one the
 * engine cannot run is shown, and says why —, and, once chosen, the form drawn from its inputs.
 */
export function TemplatesScreen({
  onStarted,
  onCustomized,
}: TemplatesScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const templates = useTemplates();
  const [chosen, setChosen] = useState<string | null>(null);

  if (templates.data === undefined) {
    return (
      <LoadStatus
        isLoading={templates.isLoading}
        error={templates.error}
        loadingLabel={t('workflow.templates.loading')}
        onRetry={() => {
          void templates.refetch();
        }}
      />
    );
  }
  const template = templates.data.templates.find((each) => each.id === chosen) ?? null;

  return (
    <div className="flex flex-col gap-4 md:flex-row">
      <ul className="flex flex-col gap-2 md:w-72" aria-label={t('workflow.templates.label')}>
        {templates.data.templates.map((each) => (
          <li key={each.id}>
            <button
              type="button"
              aria-pressed={each.id === chosen}
              className={cn(
                'flex w-full flex-col gap-1 rounded-lg border border-border p-3 text-left',
                each.id === chosen && 'border-primary',
              )}
              onClick={() => setChosen(each.id)}
            >
              <span className="text-ui-base font-semibold">{t(each.titleKey)}</span>
              <span className="text-ui-sm text-muted-foreground">{t(each.descriptionKey)}</span>
              {!each.available && (
                <span className="text-ui-xs text-destructive">
                  {t('workflow.templates.unavailable')}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className="min-w-0 flex-1">
        {template === null ? (
          <p className="text-ui-sm">{t('workflow.templates.choose')}</p>
        ) : (
          <TemplateForm
            key={template.id}
            template={template}
            onStarted={onStarted}
            onCustomized={onCustomized}
          />
        )}
      </div>
    </div>
  );
}
