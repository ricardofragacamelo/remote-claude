import { Activity } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ChoiceSelect } from '@/shared/components/ChoiceSelect';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type { FailureLayer, LayerVersion } from '../hooks/useFailureLayer';

/** The triggers a run may have been fired by — the filter of the layer (D-17). */
const TRIGGERS = ['all', 'manual', 'schedule', 'session.closed', 'session.turnCompleted'] as const;

/** The bands, each with its colour and its words — never the colour alone (S-99). */
const BANDS = [
  ['low', 'bg-success'],
  ['medium', 'bg-warning'],
  ['high', 'bg-destructive'],
  ['none', 'bg-muted-foreground/40'],
] as const;

/** The selects of a bar: their width, and the height of the buttons beside them. */
const COMPACT = 'w-auto md:h-8 text-ui-xs';

/**
 * The control of "where it fails most" in the bar of the drawing (plan 42, B-16): the switch and,
 * once on, the filters of version and trigger, how many runs it counts, and the legend of the bands.
 */
export function FailureLayerControls({
  layer,
}: {
  readonly layer: FailureLayer;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <legend className="sr-only">{t('workflowEditor.failures.toggle')}</legend>
      <Button
        variant={layer.on ? 'primary' : 'outline'}
        size="sm"
        className="gap-1.5"
        aria-pressed={layer.on}
        onClick={layer.toggle}
      >
        <Activity aria-hidden className="size-4" />
        {t('workflowEditor.failures.toggle')}
      </Button>
      {layer.on && (
        <>
          <ChoiceSelect
            aria-label={t('workflowEditor.failures.version')}
            value={layer.version}
            className={COMPACT}
            onPick={(value) => {
              layer.setVersion(value as LayerVersion);
            }}
          >
            <option value="all">{t('workflowEditor.failures.allVersions')}</option>
            <option value="active">{t('workflowEditor.failures.activeVersion')}</option>
          </ChoiceSelect>
          <ChoiceSelect
            aria-label={t('workflowEditor.failures.trigger')}
            value={layer.trigger}
            className={COMPACT}
            onPick={(value) => {
              layer.setTrigger(value as string);
            }}
          >
            {TRIGGERS.map((trigger) => (
              <option key={trigger} value={trigger}>
                {t(`workflowEditor.failuresTrigger.${trigger.replace('.', '_')}`)}
              </option>
            ))}
          </ChoiceSelect>
          {layer.runs !== null && (
            <span className="text-ui-xs text-muted-foreground">
              {t('workflowEditor.failures.runs', { count: layer.runs })}
            </span>
          )}
          <ul aria-label={t('workflowEditor.failures.legend')} className="flex flex-wrap gap-2">
            {BANDS.map(([band, tone]) => (
              <li key={band} className="flex items-center gap-1 text-ui-xs">
                <span aria-hidden className={cn('size-2.5 rounded-full', tone)} />
                {t(`workflowEditor.failuresBand.${band}`)}
              </li>
            ))}
          </ul>
        </>
      )}
    </fieldset>
  );
}
