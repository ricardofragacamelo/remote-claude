import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import type { StepExit } from '../lib/step-reading';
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
      <h3 className="font-ui-strong">{t('workflowEditor.exits.title', { step: props.step })}</h3>
      {props.exits.length === 0 && (
        <p className="text-muted-foreground">{t('workflowEditor.exits.following')}</p>
      )}
      <ul className="flex flex-col gap-1">
        {props.exits.map((exit) => (
          <li key={`${exit.to}:${String(exit.branch)}`} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span>
                {t(exit.when === null ? 'workflowEditor.exits.to' : 'workflowEditor.exits.when', {
                  to: exit.to,
                })}
              </span>
              <Button
                variant="outline"
                onClick={() => {
                  props.onUnlink(exit.to);
                }}
              >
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
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-to`}>{t('workflowEditor.exits.linkTo')}</label>
        <select
          id={`${id}-to`}
          value={target}
          onChange={(event) => {
            setTarget(event.target.value);
          }}
          className="rounded border bg-background px-2 py-1"
        >
          {props.targets.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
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
            className="w-20 rounded border bg-background px-2 py-1"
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
