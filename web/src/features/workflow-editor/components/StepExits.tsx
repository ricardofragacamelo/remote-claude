import { ArrowRight, Unlink } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type { StepExit } from '../lib/step-reading';
import { CONTROL, controlBorder } from './fields/controls';
import { EdgeConditionEditor } from './EdgeConditionEditor';

export interface StepExitsProps {
  readonly step: string;
  readonly exits: readonly StepExit[];
  /** The steps it may go to. */
  readonly targets: readonly string[];
  /** Why the last link was refused — translated; `null` when it was not. */
  readonly refusal: string | null;
  /** Whether linking the step to itself waits for its visits (S-79). */
  readonly askVisits: boolean;
  onLink(to: string): void;
  onUnlink(to: string): void;
  onCondition(branch: number, when: Readonly<Record<string, unknown>>): void;
  onVisits(visits: number): void;
}

/**
 * Where a step goes, edited without the mouse (plan 36, B-16): each way out with its condition, the
 * branch editor of each condition (S-78), "unlink" (S-80) and "link to" another step — before the
 * otherwise (S-50); a link to itself asks for the visits first (S-79).
 */
export function StepExits(props: StepExitsProps): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const [target, setTarget] = useState(props.targets[0] ?? '');
  const [visits, setVisits] = useState('3');
  return (
    <section
      aria-label={t('workflowEditor.exits.title', { step: props.step })}
      className="flex flex-col gap-2"
    >
      {props.exits.length === 0 && (
        <p className="text-ui-sm text-muted-foreground">{t('workflowEditor.exits.following')}</p>
      )}
      <ul className="flex flex-col gap-2">
        {props.exits.map((exit) => (
          <li key={`${exit.to}:${String(exit.branch)}`} className="flex flex-col gap-1">
            <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-ui-sm">
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                {t(exit.when === null ? 'workflowEditor.exits.to' : 'workflowEditor.exits.when', {
                  to: exit.to,
                })}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  props.onUnlink(exit.to);
                }}
              >
                <Unlink className="size-4" aria-hidden />
                {t('workflowEditor.exits.unlink', { to: exit.to })}
              </Button>
            </div>
            {exit.when !== null && exit.branch !== null && (
              <EdgeConditionEditor
                to={exit.to}
                when={exit.when}
                onSave={(when) => {
                  props.onCondition(exit.branch as number, when);
                }}
              />
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2 text-ui-sm">
        <label htmlFor={`${id}-to`} className="font-ui-strong">
          {t('workflowEditor.exits.linkTo')}
        </label>
        <select
          id={`${id}-to`}
          value={target}
          onChange={(event) => {
            setTarget(event.target.value);
          }}
          className={cn(CONTROL, controlBorder(false), 'w-auto min-w-40 flex-1')}
        >
          {props.targets.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          size="sm"
          disabled={target === ''}
          onClick={() => {
            props.onLink(target);
          }}
        >
          {t('workflowEditor.exits.link')}
        </Button>
      </div>
      {props.askVisits && (
        <div
          className="flex items-center gap-2"
          role="group"
          aria-label={t('workflowEditor.exits.visits')}
        >
          <label htmlFor={`${id}-visits`}>{t('workflowEditor.exits.visits')}</label>
          <input
            id={`${id}-visits`}
            type="number"
            min={2}
            value={visits}
            onChange={(event) => {
              setVisits(event.target.value);
            }}
            className={cn(CONTROL, controlBorder(false), 'w-24')}
          />
          <Button
            onClick={() => {
              props.onVisits(Number(visits));
            }}
          >
            {t('workflowEditor.exits.loop')}
          </Button>
        </div>
      )}
      {props.refusal !== null && (
        <p role="alert" className="text-destructive">
          {props.refusal}
        </p>
      )}
    </section>
  );
}
