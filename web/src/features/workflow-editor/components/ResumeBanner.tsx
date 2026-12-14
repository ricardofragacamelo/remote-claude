import { useTranslation } from 'react-i18next';
import type { WorkflowDetailPayload } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';

/** The run the editing is for: the version it ran, and the step it stopped at. */
export interface ResumeEditing {
  readonly runId: string;
  readonly version: number;
  readonly step: string;
}

export interface ResumeBannerProps {
  readonly resuming: ResumeEditing;
  readonly workflow: WorkflowDetailPayload;
  /** The text has changes not saved — the version to resume in is the saved one. */
  readonly dirty: boolean;
  onResume(version: number): void;
  onGiveUp(): void;
}

/** What the person may do now: save first, the version saved is not valid, or go back and resume. */
type ResumeState = 'save' | 'invalid' | 'ready';

function stateOf(props: ResumeBannerProps): ResumeState {
  const latest = props.workflow.latest;
  if (props.dirty || latest.head.number <= props.resuming.version) {
    return 'save';
  }
  return latest.check.valid ? 'ready' : 'invalid';
}

/** The words of each state — named in full for the check of the catalogues. */
const WORDS: Readonly<Record<ResumeState, string>> = {
  save: 'workflowEditor.resume.save',
  invalid: 'workflowEditor.resume.invalid',
  ready: 'workflowEditor.resume.ready',
};

/**
 * "Edit and resume" from a run (plan 36, B-25): which run the editing is for; once a newer version is
 * saved and valid, the way back to the run to resume in it (S-127) — a version with errors says why it
 * cannot (S-129) —; giving up goes back with the error as it was (S-128).
 */
export function ResumeBanner(props: ResumeBannerProps): React.JSX.Element {
  const { t } = useTranslation();
  const state = stateOf(props);
  const version = props.workflow.latest.head.number;
  return (
    <div
      role="region"
      aria-label={t('workflowEditor.resume.title')}
      className="flex flex-wrap items-center gap-2 border-b bg-primary/5 px-3 py-1 text-ui-sm"
    >
      <span>
        {t('workflowEditor.resume.banner', {
          step: props.resuming.step,
          version: props.resuming.version,
        })}
      </span>
      <span role={state === 'invalid' ? 'alert' : 'status'}>{t(WORDS[state], { version })}</span>
      {state === 'ready' && (
        <Button
          onClick={() => {
            props.onResume(version);
          }}
        >
          {t('workflowEditor.resume.back')}
        </Button>
      )}
      <Button variant="outline" onClick={props.onGiveUp}>
        {t('workflowEditor.resume.giveUp')}
      </Button>
    </div>
  );
}
