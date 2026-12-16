import { useState } from 'react';
import { ClipboardList, ListOrdered, Repeat, Workflow } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowTemplate } from '@remote-claude/contracts';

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

/** The face of each model, and when it is the one to use — a newer model has neither, and is listed. */
const FACES: Readonly<Record<string, { readonly icon: LucideIcon; readonly whenKey: string }>> = {
  batches: { icon: ListOrdered, whenKey: 'workflow.templates.whenBatches' },
  untilDone: { icon: Repeat, whenKey: 'workflow.templates.whenUntilDone' },
  workItem: { icon: ClipboardList, whenKey: 'workflow.templates.whenWorkItem' },
};

/**
 * "Start from a model" (plan 34, B-30, D-99, S-177): the models of the product side by side, each with
 * what it does and when to use it — one the engine cannot run is shown, and says why —, and, once
 * chosen, the form drawn from its inputs.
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
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-ui font-semibold">{t('workflow.templates.choose')}</h2>
        <ul className="grid gap-3 md:grid-cols-3" aria-label={t('workflow.templates.label')}>
          {templates.data.templates.map((each) => (
            <li key={each.id} className="flex">
              <TemplateCard
                template={each}
                chosen={each.id === chosen}
                onChoose={() => setChosen(each.id)}
              />
            </li>
          ))}
        </ul>
      </section>
      {template !== null && (
        <TemplateForm
          key={template.id}
          template={template}
          onStarted={onStarted}
          onCustomized={onCustomized}
        />
      )}
    </div>
  );
}

/** One model, as the button that opens its form. */
function TemplateCard({
  template,
  chosen,
  onChoose,
}: {
  readonly template: WorkflowTemplate;
  readonly chosen: boolean;
  onChoose(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const face = FACES[template.id];
  const Icon = face?.icon ?? Workflow;
  return (
    <button
      type="button"
      aria-pressed={chosen}
      className={cn(
        'flex w-full flex-col gap-2 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:bg-accent/50',
        chosen && 'border-primary bg-accent/50 ring-1 ring-primary',
      )}
      onClick={onChoose}
    >
      <span className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden />
        {t(template.titleKey)}
      </span>
      {face !== undefined && <span className="text-ui">{t(face.whenKey)}</span>}
      <span className="text-ui-sm text-muted-foreground">{t(template.descriptionKey)}</span>
      {!template.available && (
        <span className="text-ui-sm text-destructive">{t('workflow.templates.unavailable')}</span>
      )}
    </button>
  );
}
