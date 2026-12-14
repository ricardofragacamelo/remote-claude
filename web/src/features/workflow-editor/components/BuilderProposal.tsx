import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderProposal } from '@remote-claude/contracts';

import { TextDiff } from '@/features/editor';
import { Button } from '@/shared/components/ui/button';
import type { WorkflowDocument } from '../hooks/useWorkflowDocument';

/**
 * The workflow the assistant proposes (plan 38, B-14; D-02): the diff against the text of the editor
 * now, whether it passed — or its errors —, "Aplicar no editor" (one edit, undoable, never saved) and
 * "Descartar". Warns when the text changed since the request, and when the proposal has errors.
 */
export function BuilderProposal({
  proposal,
  sentText,
  document,
}: {
  readonly proposal: WorkflowBuilderProposal;
  /** The text the request carried; `null` when unknown. */
  readonly sentText: string | null;
  readonly document: WorkflowDocument;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const [discarded, setDiscarded] = useState(false);
  if (discarded) {
    return null;
  }
  const changed = sentText !== null && sentText !== document.text;
  const applied = document.text === proposal.yaml;
  return (
    <article
      aria-label={t('workflowEditor.builder.proposal')}
      className="flex flex-col gap-2 rounded-lg border border-border p-2"
    >
      <p role="status" className="text-ui-sm font-medium">
        {proposal.valid
          ? t('workflowEditor.builder.valid')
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
      <div className="h-64">
        <TextDiff
          original={document.text}
          modified={proposal.yaml}
          language="yaml"
          originalLabel={t('workflowEditor.builder.current')}
          modifiedLabel={t('workflowEditor.builder.proposed')}
        />
      </div>
      {changed && !applied && (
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
        <Button
          disabled={applied}
          onClick={() => {
            document.replace(proposal.yaml);
          }}
        >
          {applied ? t('workflowEditor.builder.applied') : t('workflowEditor.builder.apply')}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setDiscarded(true);
          }}
        >
          {t('workflowEditor.builder.discard')}
        </Button>
      </div>
    </article>
  );
}
