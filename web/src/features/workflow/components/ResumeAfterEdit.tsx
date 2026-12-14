import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun } from '@remote-claude/contracts';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { ErrorLine } from './ErrorLine';
import { ResumePlaceFields, useResumePlace } from './ResumePlace';

export interface ResumeAfterEditProps {
  readonly run: WorkflowRun;
  readonly controls: RunControls;
  /** The error the editing answers, and the version saved for it. */
  readonly resume: { readonly error: number; readonly version: number };
  onDone(): void;
}

/** Where the choice begins: the step that failed and its batch — the first step when it is not found. */
function initialOf(run: WorkflowRun, error: number): { step: string; item: string } {
  const failed = run.steps.find((step) => step.seq === error);
  if (failed === undefined) {
    return { step: run.steps[0]?.step ?? '', item: '' };
  }
  return { step: failed.step, item: failed.item === null ? '' : String(failed.item.index) };
}

/**
 * Back from the editor with a newer version (plan 36, B-25; S-127): the step to resume from — the one
 * that failed to begin with — and its batch, then `editAndResume` with the version saved. A version
 * the server refuses (invalid, not newer) says so here, and the error stays as it was.
 */
export function ResumeAfterEdit({
  run,
  controls,
  resume,
  onDone,
}: ResumeAfterEditProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const initial = initialOf(run, resume.error);
  const [open, setOpen] = useState(true);
  const place = useResumePlace(initial.step, initial.item);
  if (!open) {
    return null;
  }
  const close = (): void => {
    setOpen(false);
    onDone();
  };
  const apply = (): void => {
    controls.remedy.mutate(
      { error: resume.error, action: 'editAndResume', version: resume.version, ...place.request },
      { onSuccess: close },
    );
  };
  return (
    <DialogFrame
      open
      onClose={close}
      title={t('workflow.resumeEdit.title', { version: resume.version })}
      description={t('workflow.resumeEdit.description')}
      footer={
        <>
          <Button variant="outline" onClick={close}>
            {t('workflow.resumeEdit.cancel')}
          </Button>
          <Button disabled={place.step === '' || controls.remedy.isPending} onClick={apply}>
            {t('workflow.resumeEdit.apply')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2 text-ui-sm">
        <ResumePlaceFields run={run} place={place} />
        <ErrorLine error={controls.remedy.error} />
      </div>
    </DialogFrame>
  );
}
