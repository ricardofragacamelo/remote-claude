import { useState } from 'react';
import { Braces, Copy, CornerDownLeft, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/shared/components/Badge';
import { InfoTip } from '@/shared/components/InfoTip';
import { cn } from '@/shared/lib/utils';
import { logger } from '@/shared/logging/logger';
import { groupedOptions } from '../lib/scope-options';
import type { ScopeOption } from '../lib/scope-options';
import type { DataScope } from '../hooks/useDataScope';
import { useInsertion } from './fields/value-insertion';

export interface DataPanelProps {
  /** What the step may read, as the backend said. */
  readonly scope: DataScope;
  /** The same, as the options of the fields — what a click inserts. */
  readonly options: readonly ScopeOption[];
}

/**
 * What the last click did: inserted into the field with the focus, copied, or the copy the browser
 * refused — said beside the list, never only in the log.
 */
type Done = { readonly kind: 'inserted' | 'copied' | 'refused'; readonly value: string } | null;

/** The icon of each outcome of a click. */
const DONE_ICONS = { inserted: CornerDownLeft, copied: Copy, refused: TriangleAlert } as const;

/** One value: its expression, its type, what it is and an example — a click inserts it. */
function Item({
  option,
  onUse,
}: {
  readonly option: ScopeOption;
  onUse(option: ScopeOption): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <li>
      <button
        type="button"
        className="flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        // The field keeps the focus: the click inserts where its cursor is (D-10).
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          onUse(option);
        }}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-code text-ui-xs">{option.expression}</span>
          <Badge label={t(`workflowEditor.dataType.${option.type}`, option.type)} />
        </span>
        {option.description !== null && (
          <span className="text-ui-xs text-muted-foreground">{option.description}</span>
        )}
        {option.example !== null && (
          <span className="font-code text-ui-xs text-muted-foreground">
            {t('workflowEditor.data.example', { example: option.example })}
          </span>
        )}
      </button>
    </li>
  );
}

/** What the last click did, or how to use the list before any. */
function DoneLine({ done }: { readonly done: Done }): React.JSX.Element {
  const { t } = useTranslation();
  if (done === null) {
    return (
      <p role="status" className="text-ui-xs text-muted-foreground">
        {t('workflowEditor.data.how')}
      </p>
    );
  }
  const Icon = DONE_ICONS[done.kind];
  return (
    <p
      role="status"
      className={cn(
        'flex items-center gap-1 text-ui-xs',
        done.kind === 'refused' ? 'text-warning' : 'text-muted-foreground',
      )}
    >
      <Icon aria-hidden className="size-3 shrink-0" />
      <span className="select-text">
        {t(`workflowEditor.data.${done.kind}`, { value: done.value })}
      </span>
    </p>
  );
}

/**
 * "Available data" (plan 42, B-09, D-03, D-10): what the chosen step may read, by group — the inputs,
 * the steps before, those that only maybe ran, the batch, the run and the trigger —, each with its
 * type, what it is and an example. A click inserts the expression into the field with the focus, or
 * copies it when no field has it, and says which (S-62, S-63). An error of the scope stays here, the
 * inspector goes on (S-64).
 */
export function DataPanel({ scope, options }: DataPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const insertion = useInsertion();
  const [done, setDone] = useState<Done>(null);
  const use = (option: ScopeOption): void => {
    const target = insertion?.target() ?? null;
    if (target !== null) {
      target.insert(option.value);
      setDone({ kind: 'inserted', value: option.value });
      return;
    }
    void navigator.clipboard.writeText(option.value).then(
      () => {
        setDone({ kind: 'copied', value: option.value });
      },
      (error: unknown) => {
        logger.debug({ op: 'workflowEditor.data.copy', err: String(error) }, 'copy refused');
        setDone({ kind: 'refused', value: option.value });
      },
    );
  };
  return (
    <section aria-labelledby="data-panel-title" className="flex flex-col gap-2 border-t p-3">
      <div className="flex items-center gap-2">
        <Braces aria-hidden className="size-4 text-muted-foreground" />
        <h3 id="data-panel-title" className="font-ui-strong">
          {t('workflowEditor.data.title')}
        </h3>
        <InfoTip
          label={t('workflowEditor.data.about')}
          sections={[
            { heading: t('workflowEditor.data.whatHeading'), body: t('workflowEditor.data.help') },
            { heading: t('workflowEditor.data.howHeading'), body: t('workflowEditor.data.how') },
          ]}
        />
      </div>
      {scope.error !== null && (
        // Quiet: the fields go on with the steps before and the inputs (S-64).
        <p className="text-ui-xs text-muted-foreground">
          {t('workflowEditor.data.unavailable', {
            reason: t(scope.error.messageKey, scope.error.params),
          })}
        </p>
      )}
      {scope.items === null && scope.error === null && (
        <p role="status" className="text-ui-xs text-muted-foreground">
          {t('workflowEditor.data.loading')}
        </p>
      )}
      {groupedOptions(options).map(({ group, options: listed }) => (
        <div key={group} className="flex flex-col gap-1">
          <h4 className="text-ui-xs font-ui-strong uppercase text-muted-foreground">
            {t(`workflowEditor.dataGroup.${group}`)}
          </h4>
          {group === 'maybe' && (
            <p className="text-ui-xs text-warning">{t('workflowEditor.data.maybe')}</p>
          )}
          <ul className="flex flex-col">
            {listed.map((option) => (
              <Item key={option.expression} option={option} onUse={use} />
            ))}
          </ul>
        </div>
      ))}
      <DoneLine done={done} />
    </section>
  );
}
