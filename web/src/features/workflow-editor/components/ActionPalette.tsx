import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowAction } from '@remote-claude/contracts';

import { ACTION_DRAG, KIND_LOOKS } from '@/features/workflow-flow';
import { Button } from '@/shared/components/ui/button';
import { catalogText } from '../lib/catalog-text';

export interface ActionPaletteProps {
  readonly actions: readonly WorkflowAction[];
  /** The steps a new one may go after, in the order of the text. */
  readonly steps: readonly string[];
  /** Adds a step of [action] after [after] — `null` puts it first. */
  onAdd(action: string, after: string | null): void;
}

/**
 * The palette of actions (plan 36, B-16): each action of the catalogue, its kind and what it does;
 * dragged onto the canvas, or — by keyboard — chosen, then the step it goes after chosen (S-77). An
 * action this installation does not run is shown off, with the plan that brings it.
 */
export function ActionPalette({ actions, steps, onAdd }: ActionPaletteProps): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  const [after, setAfter] = useState(steps.at(-1) ?? '');
  return (
    <section
      aria-label={t('workflowEditor.palette.title')}
      className="flex flex-col gap-2 p-2 text-ui-sm"
    >
      <h2 className="font-ui-strong">{t('workflowEditor.palette.title')}</h2>
      <ul className="flex flex-wrap gap-1">
        {actions.map((action) => {
          const Icon =
            KIND_LOOKS[action.node as keyof typeof KIND_LOOKS]?.icon ?? KIND_LOOKS.step.icon;
          return (
            <li key={action.action}>
              <Button
                variant={chosen === action.action ? 'primary' : 'outline'}
                draggable={action.available}
                disabled={!action.available}
                aria-pressed={chosen === action.action}
                title={
                  action.available
                    ? catalogText(t, action.helpKey)
                    : t('workflowEditor.palette.unavailable', { plan: action.plan ?? 0 })
                }
                onDragStart={(event) => {
                  event.dataTransfer.setData(ACTION_DRAG, action.action);
                }}
                onClick={() => {
                  setChosen(action.action);
                }}
              >
                <Icon aria-hidden className="size-3.5" />
                {catalogText(t, action.labelKey)}
              </Button>
            </li>
          );
        })}
      </ul>
      {chosen !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id}>{t('workflowEditor.palette.after')}</label>
          <select
            id={id}
            value={after}
            onChange={(event) => {
              setAfter(event.target.value);
            }}
            className="rounded border bg-background px-2 py-1"
          >
            <option value="">{t('workflowEditor.palette.first')}</option>
            {steps.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <Button
            onClick={() => {
              onAdd(chosen, after === '' ? null : after);
              setChosen(null);
            }}
          >
            {t('workflowEditor.palette.add')}
          </Button>
        </div>
      )}
    </section>
  );
}
