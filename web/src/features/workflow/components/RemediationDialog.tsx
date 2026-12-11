import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunError, WorkflowRunStep } from '@remote-claude/contracts';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { keyOf, REMEDIATION_KEYS } from '../lib/labels';
import type { RemedyRequest } from '../types/workflow';
import { ErrorLine } from './ErrorLine';

/** A remediation that asks for something first: the error it answers, and which. */
export interface AskedRemediation {
  readonly seq: number;
  readonly step: WorkflowRunStep;
  readonly error: WorkflowRunError;
  readonly action: string;
}

export interface RemediationDialogProps {
  readonly run: WorkflowRun;
  readonly asked: AskedRemediation;
  readonly controls: RunControls;
  onClose(): void;
}

/** The pattern of the rule a refusal of a command asks for, drafted from the refusal (S-188). */
function draftPattern(error: WorkflowRunError): string {
  const command = error.params['command'];
  return typeof command === 'string' ? `shell(${command})` : '';
}

/** The guidance a remediation starts with: the diagnosis's, editable (S-188). */
function draftGuidance(error: WorkflowRunError): string {
  const guidance = error.diagnosis?.['guidance'];
  return typeof guidance === 'string' ? guidance : '';
}

/** The fields a dialog has filled so far. */
interface Draft {
  readonly text: string;
  readonly pattern: string;
  readonly scope: 'project' | 'always';
  readonly version: string;
}

/** The request the dialog sends, or `null` while it is not complete. */
function requestOf(asked: AskedRemediation, draft: Draft): RemedyRequest | null {
  const base = { error: asked.seq, action: asked.action };
  switch (asked.action) {
    case 'retryWithGuidance':
      return draft.text.trim() === '' ? null : { ...base, text: draft.text.trim() };
    case 'grantRuleAndRetry':
      return draft.pattern.trim() === ''
        ? null
        : { ...base, rule: { pattern: draft.pattern.trim(), scope: draft.scope } };
    default: {
      const version = Number(draft.version);
      return Number.isInteger(version) && version > 0
        ? {
            ...base,
            version,
            step: asked.step.step,
            ...(asked.step.item === null ? {} : { item: asked.step.item.index }),
          }
        : null;
    }
  }
}

/**
 * The remediations that ask for something before they apply (plan 34, B-32): `retryWithGuidance`
 * opens with the diagnosis's guidance, editable (S-188); `grantRuleAndRetry` with the rule drafted
 * from the refusal; `editAndResume` guides through exporting, editing and importing the workflow, and
 * resumes in the version imported, from the step that failed (D-16).
 */
export function RemediationDialog({
  run,
  asked,
  controls,
  onClose,
}: RemediationDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Draft>({
    text: draftGuidance(asked.error),
    pattern: draftPattern(asked.error),
    scope: 'project',
    version: String(run.workflow.version + 1),
  });
  const request = requestOf(asked, draft);
  const name = t(keyOf(REMEDIATION_KEYS, asked.action, 'workflow.remediation.unknown'));

  return (
    <DialogFrame
      open
      onClose={onClose}
      title={name}
      description={t('workflow.remedy.description', { step: asked.step.step })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('workflow.remedy.cancel')}
          </Button>
          <Button
            disabled={request === null || controls.remedy.isPending}
            onClick={() => {
              if (request !== null) {
                controls.remedy.mutate(request, { onSuccess: onClose });
              }
            }}
          >
            {t('workflow.remedy.apply')}
          </Button>
        </>
      }
    >
      <RemedyFields action={asked.action} draft={draft} onDraft={setDraft} />
      <ErrorLine error={controls.remedy.error} />
    </DialogFrame>
  );
}

/** The fields of each remediation that asks. */
function RemedyFields({
  action,
  draft,
  onDraft,
}: {
  readonly action: string;
  readonly draft: Draft;
  onDraft(draft: Draft): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (action === 'retryWithGuidance') {
    return (
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('workflow.remedy.guidance')}
        <textarea
          className="min-h-24 rounded border border-border p-2"
          value={draft.text}
          maxLength={4_000}
          onChange={(event) => onDraft({ ...draft, text: event.target.value })}
        />
      </label>
    );
  }
  if (action === 'grantRuleAndRetry') {
    return (
      <div className="flex flex-col gap-2 text-ui-sm">
        <label className="flex flex-col gap-1">
          {t('workflow.remedy.pattern')}
          <input
            className="rounded border border-border p-1 font-mono"
            value={draft.pattern}
            maxLength={4_096}
            onChange={(event) => onDraft({ ...draft, pattern: event.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          {t('workflow.remedy.scope')}
          <select
            value={draft.scope}
            onChange={(event) => onDraft({ ...draft, scope: event.target.value as Draft['scope'] })}
          >
            <option value="project">{t('workflow.remedy.scopeProject')}</option>
            <option value="always">{t('workflow.remedy.scopeAlways')}</option>
          </select>
        </label>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 text-ui-sm">
      <ol className="list-inside list-decimal">
        <li>{t('workflow.remedy.editExport')}</li>
        <li>{t('workflow.remedy.editChange')}</li>
        <li>{t('workflow.remedy.editImport')}</li>
        <li>{t('workflow.remedy.editResume')}</li>
      </ol>
      <label className="flex flex-col gap-1">
        {t('workflow.remedy.version')}
        <input
          type="number"
          min={1}
          className="rounded border border-border p-1"
          value={draft.version}
          onChange={(event) => onDraft({ ...draft, version: event.target.value })}
        />
      </label>
    </div>
  );
}
