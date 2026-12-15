import { Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { WorkflowPattern } from '@remote-claude/contracts';

import { CATEGORY_LOOKS } from '@/features/workflow-flow';
import type { StepCategory } from '@/features/workflow-flow';
import { cn } from '@/shared/lib/utils';

const PATTERN_PREFIX = 'workflowPattern.';

/**
 * The text of a key of a pattern (plan 40, B-13): the backend names it, and this prefix is the only
 * place those keys live — what tells the check of the catalogues that each of them is used.
 */
export function patternText(t: TFunction, key: string): string {
  return t(`workflowPattern.${key.slice(PATTERN_PREFIX.length)}`);
}

/** The look of a pattern's category — a category this client does not know is the control's. */
function lookOf(category: string): (typeof CATEGORY_LOOKS)[StepCategory] {
  return CATEGORY_LOOKS[category as StepCategory] ?? CATEGORY_LOOKS.control;
}

export interface PatternListProps {
  /** `undefined` while the catalogue loads. */
  readonly patterns: readonly WorkflowPattern[] | undefined;
  readonly failed: boolean;
  /** The text is ready to take steps (plan 39). */
  readonly ready: boolean;
  onInsert(pattern: WorkflowPattern): void;
}

/**
 * The tab of ready-made patterns of the palette (plan 40, B-13; D-02): several steps that already work
 * together, each inserted whole — renamed where it collides, linked to the chosen step — in one undo.
 */
export function PatternList(props: PatternListProps): React.JSX.Element {
  const { t } = useTranslation();
  if (props.failed) {
    return (
      <p role="alert" className="p-2 text-ui-sm text-destructive">
        {t('workflowEditor.palette.patternsFailed')}
      </p>
    );
  }
  if (props.patterns === undefined) {
    return (
      <p className="p-2 text-ui-sm text-muted-foreground">{t('workflowEditor.palette.loading')}</p>
    );
  }
  return (
    <ul className="flex flex-col">
      {props.patterns.map((pattern) => {
        const title = patternText(t, pattern.titleKey);
        const description = patternText(t, pattern.descriptionKey);
        return (
          <li key={pattern.id}>
            <button
              type="button"
              disabled={!props.ready}
              title={description}
              onClick={() => {
                props.onInsert(pattern);
              }}
              className={cn(
                'flex w-full items-start gap-2 rounded-md p-1.5 text-left',
                'hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
              )}
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded',
                  lookOf(pattern.category).tile,
                )}
              >
                <Layers aria-hidden className="size-4" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-ui font-ui-strong">{title}</span>
                <span className="text-ui-xs text-muted-foreground">{description}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
