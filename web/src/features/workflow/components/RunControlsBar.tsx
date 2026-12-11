import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunItem } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { currentBatch, stepsOf } from '../lib/batches';
import { CONTROL_KEYS, keyOf } from '../lib/labels';
import { controlsOf } from '../lib/run-state';
import type { GuidanceTarget, RunControl } from '../types/workflow';

/** A session of the run, with its folder — what "Watch" opens. */
type WatchedSession = { readonly id: string; readonly folder: string };

function sessionOf(step: WorkflowRun['steps'][number] | undefined): WatchedSession | null {
  const session = step?.session ?? null;
  const folder = session?.workspace ?? null;
  return session === null || folder === null ? null : { id: session.id, folder };
}

/**
 * The session "Watch" opens: the one of the batch at work, when the run has batches (S-186) —
 * otherwise the session of the step in course, or of the last step.
 */
export function watchedSession(
  run: WorkflowRun,
  batches: readonly WorkflowRunItem[],
): WatchedSession | null {
  const batch = currentBatch(batches);
  if (batch !== null) {
    const steps = stepsOf(run, batch).filter((step) => step.session !== null);
    return sessionOf(steps.at(-1));
  }
  const seq = run.position?.seq ?? null;
  return sessionOf(run.steps.find((entry) => entry.seq === seq) ?? run.steps.at(-1));
}

interface RunControlsBarProps {
  readonly run: WorkflowRun;
  readonly batches: readonly WorkflowRunItem[];
  readonly controls: RunControls;
  onWatchSession(session: WatchedSession): void;
}

/**
 * The controls of the state of the run, abort asked first (S-203); "Watch" while a session works;
 * and guidance — for the session in course, or, on a run with batches, kept for the next one (B-17).
 */
export function RunControlsBar({
  run,
  batches,
  controls,
  onWatchSession,
}: RunControlsBarProps): React.JSX.Element {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const session = watchedSession(run, batches);
  const apply = (control: RunControl): void => {
    if (control === 'abort') {
      setConfirming(true);
    } else {
      controls.control.mutate(control);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {controlsOf(run).map((control) => (
        <Button
          key={control}
          variant={control === 'abort' ? 'destructive' : 'outline'}
          disabled={controls.control.isPending}
          onClick={() => apply(control)}
        >
          {t(keyOf(CONTROL_KEYS, control, 'workflow.control.unknown'))}
        </Button>
      ))}
      {session !== null && (
        <Button variant="outline" onClick={() => onWatchSession(session)}>
          {t('workflow.panel.watch')}
        </Button>
      )}
      {(run.status === 'running' || run.status === 'waiting') &&
        (session !== null || batches.length > 0) && (
          <GuidanceForm controls={controls} chained={batches.length > 0} live={session !== null} />
        )}
      {confirming && (
        <DialogFrame
          open
          onClose={() => setConfirming(false)}
          title={t('workflow.abort.title')}
          description={t('workflow.abort.description')}
          footer={
            <>
              <Button variant="outline" onClick={() => setConfirming(false)}>
                {t('workflow.abort.cancel')}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  controls.control.mutate('abort', { onSettled: () => setConfirming(false) });
                }}
              >
                {t('workflow.abort.confirm')}
              </Button>
            </>
          }
        />
      )}
    </div>
  );
}

/** Guidance, and where it goes: the session in course, or the next batch (B-17). */
function GuidanceForm({
  controls,
  chained,
  live,
}: {
  readonly controls: RunControls;
  readonly chained: boolean;
  readonly live: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [target, setTarget] = useState<GuidanceTarget>(live ? 'current' : 'nextItem');
  return (
    <form
      className="flex flex-wrap gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        controls.guide.mutate({ text, target }, { onSuccess: () => setText('') });
      }}
    >
      <label className="sr-only" htmlFor="workflow-guidance">
        {t('workflow.panel.guidance')}
      </label>
      <input
        id="workflow-guidance"
        className="rounded border border-border p-1 text-ui-sm"
        placeholder={t('workflow.panel.guidance')}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {chained && (
        <select
          aria-label={t('workflow.guidance.target')}
          className="text-ui-sm"
          value={target}
          onChange={(event) => setTarget(event.target.value as GuidanceTarget)}
        >
          <option value="current" disabled={!live}>
            {t('workflow.guidance.current')}
          </option>
          <option value="nextItem">{t('workflow.guidance.nextItem')}</option>
        </select>
      )}
      <Button variant="outline" type="submit" disabled={text.trim() === ''}>
        {t('workflow.panel.guide')}
      </Button>
    </form>
  );
}
