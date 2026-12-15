import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';

export interface SelectionPanelProps {
  /** The steps chosen together, in the order of the text. */
  readonly steps: readonly string[];
  /** They are a run of one list — what a group can wrap (plan 40, D-08). */
  readonly run: boolean;
  /** The text is ready to take the edit (plan 39). */
  readonly ready: boolean;
  onRemove(): void;
  onWrap(action: 'foreach' | 'repeat'): void;
}

/**
 * The inspector with several steps chosen (plan 40, B-09; D-08): how many, and what is done to all of
 * them at once — taken out, or wrapped in a group; a group asks for a run, and says so when they are not.
 */
export function SelectionPanel(props: SelectionPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const why = props.run ? undefined : t('workflowEditor.selection.notRun');
  return (
    <section aria-label={t('workflowEditor.selection.title')} className="flex flex-col gap-3 p-3">
      <h3 className="text-ui font-ui-strong">
        {t('workflowEditor.selection.count', { count: props.steps.length })}
      </h3>
      <p className="text-ui-sm text-muted-foreground">{props.steps.join(', ')}</p>
      <div className="flex flex-col gap-2">
        {(['foreach', 'repeat'] as const).map((action) => (
          <Button
            key={action}
            variant="outline"
            size="sm"
            disabled={!props.run || !props.ready}
            title={why}
            onClick={() => {
              props.onWrap(action);
            }}
          >
            {t(
              action === 'foreach'
                ? 'workflowEditor.selection.wrapEach'
                : 'workflowEditor.selection.wrapRepeat',
            )}
          </Button>
        ))}
        {!props.run && <p className="text-ui-xs text-muted-foreground">{why}</p>}
        <Button variant="destructive" size="sm" disabled={!props.ready} onClick={props.onRemove}>
          {t('workflowEditor.selection.remove', { count: props.steps.length })}
        </Button>
      </div>
    </section>
  );
}
