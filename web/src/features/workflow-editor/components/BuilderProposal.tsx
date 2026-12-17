import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderProposal } from '@remote-claude/contracts';

import { TextDiff } from '@/features/editor';
import { Button } from '@/shared/components/ui/button';
import type { ProposalControl } from '../hooks/useProposal';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';
import { descriptionOf } from '../lib/step-reading';

/** The description now and the one proposed — the one line a `describe` changes (plan 41, B-15). */
function DescriptionChange({
  before,
  after,
}: {
  readonly before: string | null;
  readonly after: string | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-ui-sm">
      <dt className="text-muted-foreground">{t('workflowEditor.describe.before')}</dt>
      <dd>{before ?? t('workflowEditor.describe.empty')}</dd>
      <dt className="text-muted-foreground">{t('workflowEditor.describe.after')}</dt>
      <dd>{after}</dd>
    </dl>
  );
}

/** "See on the drawing", or that the drawing has nothing to show (plan 41, S-47, S-51). */
function PreviewAction({
  control,
}: {
  readonly control: ProposalControl;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const { diff } = control;
  if (diff === null || control.applied) {
    return null;
  }
  if (diff.same) {
    return (
      <p role="note" className="text-ui-sm text-muted-foreground">
        {t('workflowEditor.preview.none')}
      </p>
    );
  }
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        aria-pressed={control.previewing}
        disabled={control.changed}
        onClick={() => {
          control.preview(!control.previewing);
        }}
      >
        {t('workflowEditor.preview.see')}
      </Button>
    </>
  );
}

/**
 * The workflow the assistant proposes (plan 38, B-14; D-02): the diff against the text of the editor
 * now, whether it passed — or its errors —, "See on the drawing" (plan 41, B-08), "Aplicar no editor"
 * (one edit, undoable, never saved) and "Descartar". Warns when the text changed since the request,
 * and when the proposal has errors. One that only describes shows the two descriptions instead.
 */
export function BuilderProposal({
  proposal,
  control,
  document,
}: {
  readonly proposal: WorkflowBuilderProposal;
  readonly control: ProposalControl;
  readonly document: WorkflowDocument;
}): React.JSX.Element {
  const { t } = useTranslation();
  const describes = control.turn?.intent === 'describe' && proposal.valid;
  return (
    <article
      aria-label={t('workflowEditor.builder.proposal')}
      className="flex flex-col gap-2 rounded-lg border border-border p-2"
    >
      <p role="status" className="text-ui-sm font-medium">
        {proposal.valid
          ? t(describes ? 'workflowEditor.describe.title' : 'workflowEditor.builder.valid')
          : t('workflowEditor.builder.invalid', { count: proposal.errors.length })}
      </p>
      {!proposal.valid && (
        <ul className="list-disc pl-5 text-ui-sm">
          {proposal.errors.map((issue) => (
            <li key={`${issue.path}:${issue.messageKey}:${String(issue.line)}`}>
              {t(issue.messageKey, issue.params)}
            </li>
          ))}
        </ul>
      )}
      {describes ? (
        <DescriptionChange
          before={descriptionOf(document.text)}
          after={descriptionOf(proposal.yaml)}
        />
      ) : (
        <>
          <div className="h-64">
            <TextDiff
              original={document.text}
              modified={proposal.yaml}
              language="yaml"
              originalLabel={t('workflowEditor.builder.current')}
              modifiedLabel={t('workflowEditor.builder.proposed')}
            />
          </div>
          <PreviewAction control={control} />
        </>
      )}
      {control.changed && (
        <p role="note" className="text-ui-sm text-warning">
          {t('workflowEditor.builder.changed')}
        </p>
      )}
      {!proposal.valid && (
        <p role="note" className="text-ui-sm text-muted-foreground">
          {t('workflowEditor.builder.invalidNote')}
        </p>
      )}
      <div className="flex gap-2">
        <Button disabled={control.applied} onClick={control.apply}>
          {control.applied
            ? t('workflowEditor.builder.applied')
            : t('workflowEditor.builder.apply')}
        </Button>
        <Button variant="outline" onClick={control.discard}>
          {t('workflowEditor.builder.discard')}
        </Button>
      </div>
    </article>
  );
}
