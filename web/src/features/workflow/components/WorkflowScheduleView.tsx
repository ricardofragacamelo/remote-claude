import { AlarmClockOff, CalendarClock, History, PauseCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowSchedule } from '@remote-claude/contracts';

import { Badge } from '@/shared/components/Badge';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useClock } from '@/shared/hooks/useClock';
import { formatMoment, otherZoneTime } from '@/shared/lib/moment';
import { untilFrom } from '@/shared/lib/relative-time';
import { missReasonKey, missedTimes } from '../lib/schedule-view';

/**
 * When the active version runs next (plan 37, B-16, S-96): in the zone of whoever looks, with the
 * workflow's own beside it when it reads the time differently; while every workflow of the owner
 * is paused, that nothing is scheduled.
 */
export function ScheduleNext({
  schedule,
  label = 'workflow.schedule.next',
}: {
  readonly schedule: WorkflowSchedule;
  /** The sentence the time goes in — `Next: {{time}}`, or the editor's longer one. */
  readonly label?: string;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const now = useClock(false);
  const next = schedule.nextFireAt;
  if (next === null) {
    return (
      <span className="flex items-center gap-1 text-muted-foreground">
        <PauseCircle className="size-3.5 shrink-0" aria-hidden />
        {t('workflow.schedule.paused')}
      </span>
    );
  }
  const theirs = otherZoneTime(next, schedule.timezone, i18n.language);
  return (
    <span className="flex flex-col items-start" data-testid="schedule-next">
      <span className="flex flex-wrap items-center gap-1">
        <CalendarClock className="size-3.5 shrink-0" aria-hidden />
        <time dateTime={next}>{t(label, { time: formatMoment(next, i18n.language) })}</time>
        <span className="text-muted-foreground">
          {untilFrom(next, new Date(now), i18n.language)}
        </span>
      </span>
      {theirs !== null && (
        <span
          className="text-ui-xs text-muted-foreground"
          title={t('workflow.schedule.zoneTip', { zone: schedule.timezone })}
        >
          {t('workflow.schedule.inZone', { time: theirs, zone: schedule.timezone })}
        </span>
      )}
    </span>
  );
}

/**
 * The schedule of a workflow in its row of the list (S-96, S-97): the next time, the last one, and
 * the times that did not run — how many, and a way to read each with its reason.
 */
export function WorkflowScheduleCell({
  schedule,
}: {
  readonly schedule: WorkflowSchedule | null | undefined;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  if (schedule === null || schedule === undefined) {
    return <span className="text-muted-foreground">{t('workflow.schedule.none')}</span>;
  }
  return (
    <span className="flex flex-col items-start gap-0.5">
      <ScheduleNext schedule={schedule} />
      <span className="flex items-center gap-1 text-ui-xs text-muted-foreground">
        <History className="size-3 shrink-0" aria-hidden />
        {schedule.lastFiredAt === null
          ? t('workflow.schedule.neverFired')
          : t('workflow.schedule.last', {
              time: formatMoment(schedule.lastFiredAt, i18n.language),
            })}
      </span>
      {schedule.missed.length > 0 && <MissedTimes schedule={schedule} />}
    </span>
  );
}

/** "Missed: N" — a button that opens the list of the times, newest first, each with its reason. */
function MissedTimes({ schedule }: { readonly schedule: WorkflowSchedule }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const count = missedTimes(schedule.missed);
  return (
    <>
      <button
        type="button"
        className="rounded-full focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Badge
          tone="warning"
          icon={AlarmClockOff}
          label={t('workflow.schedule.missed', { count })}
        />
      </button>
      <DialogFrame
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={t('workflow.schedule.missedTitle')}
        description={t('workflow.schedule.missedHelp')}
        footer={
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
            }}
          >
            {t('workflow.schedule.close')}
          </Button>
        }
      >
        <ul
          aria-label={t('workflow.schedule.missedTitle')}
          className="flex flex-col gap-1 text-ui-sm"
        >
          {schedule.missed.map((miss) => (
            <li
              key={`${miss.at}-${miss.reason}`}
              className="flex flex-wrap items-center gap-2 rounded border border-border p-2"
            >
              <time dateTime={miss.at} className="font-ui-strong">
                {formatMoment(miss.at, i18n.language)}
              </time>
              <span>{t(missReasonKey(miss.reason))}</span>
              {miss.skipped > 0 && (
                <Badge label={t('workflow.schedule.andMore', { count: miss.skipped })} />
              )}
            </li>
          ))}
        </ul>
      </DialogFrame>
    </>
  );
}
