import { AlertCircle, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/shared/components/Badge';
import { IconButton } from '@/shared/components/IconButton';
import { InfoTip } from '@/shared/components/InfoTip';
import { cn } from '@/shared/lib/utils';

export interface FieldFrameProps {
  /** The id of the control, for the label. `null` when the control labels itself (a group). */
  readonly controlId: string | null;
  readonly label: string;
  readonly help: string;
  readonly required: boolean;
  /** What is wrong with the value — the field's own check, then the validator's, translated. */
  readonly problems: readonly string[];
  /** Ask the assistant about this field; absent where there is no assistant. */
  onAsk?(): void;
  /** More actions beside the label: "edit as text". */
  readonly actions?: ReactNode;
  /** A note under the control — a capability the engine lacks. */
  readonly note?: string | null;
  readonly children: ReactNode;
  /** A field inside a group is framed lighter. */
  readonly nested?: boolean;
}

/**
 * One field of the editor's forms (web/03 · Formulários do editor de workflow): its label with a tip
 * saying what it is for, a badge when it is required, the actions — ask the assistant, edit as text —,
 * the control, and what is wrong with the value, said under it.
 */
export function FieldFrame({
  controlId,
  label,
  help,
  required,
  problems,
  onAsk,
  actions,
  note = null,
  children,
  nested = false,
}: FieldFrameProps): React.JSX.Element {
  const { t } = useTranslation();
  const LabelTag = controlId === null ? 'span' : 'label';
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', nested ? '' : 'py-1')}>
      <div className="flex min-w-0 items-center gap-1">
        <LabelTag
          {...(controlId === null ? {} : { htmlFor: controlId })}
          className="min-w-0 truncate text-ui-sm font-ui-strong"
        >
          {label}
        </LabelTag>
        <InfoTip
          label={t('workflowEditor.field.about', { field: label })}
          sections={[{ heading: t('workflowEditor.field.what'), body: help }]}
        />
        {required && <Badge tone="primary" label={t('workflowEditor.field.required')} />}
        <span className="ml-auto flex items-center gap-0.5">
          {actions}
          {onAsk !== undefined && (
            <IconButton
              label={t('workflowEditor.field.ask', { field: label })}
              icon={Sparkles}
              className="size-touch md:size-6"
              onClick={onAsk}
            />
          )}
        </span>
      </div>
      {children}
      {problems.map((problem) => (
        <p
          key={problem}
          role="alert"
          className="flex items-start gap-1 text-ui-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {problem}
        </p>
      ))}
      {note !== null && (
        <p role="note" className="text-ui-xs text-warning">
          {note}
        </p>
      )}
    </div>
  );
}
