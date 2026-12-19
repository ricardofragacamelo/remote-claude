import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowSchedule } from '@remote-claude/contracts';

import { ScheduleNext } from '@/features/workflow';

import { cn } from '@/shared/lib/utils';
import {
  DEFAULT_SCHEDULE,
  SCHEDULE_MODES,
  clockOf,
  cronOf,
  scheduleOf,
  weekdayNames,
} from '../../lib/cron';
import type { Schedule, ScheduleMode } from '../../lib/cron';
import { CONTROL, DraftInput, controlBorder, trimmedOrNone } from './controls';
import type { ControlProps } from './controls';

/** The name of each way to repeat — named in full for the check of the catalogues. */
const MODE_KEYS: Readonly<Record<ScheduleMode, string>> = {
  everyMinutes: 'workflowEditor.cron.everyMinutes',
  hourly: 'workflowEditor.cron.hourly',
  daily: 'workflowEditor.cron.daily',
  weekdays: 'workflowEditor.cron.weekdays',
  weekly: 'workflowEditor.cron.weekly',
  monthly: 'workflowEditor.cron.monthly',
  custom: 'workflowEditor.cron.custom',
};

/** The sentence that reads each schedule back. */
const READS_KEYS: Readonly<Record<ScheduleMode, string>> = {
  everyMinutes: 'workflowEditor.cron.readsEveryMinutes',
  hourly: 'workflowEditor.cron.readsHourly',
  daily: 'workflowEditor.cron.readsDaily',
  weekdays: 'workflowEditor.cron.readsWeekdays',
  weekly: 'workflowEditor.cron.readsWeekly',
  monthly: 'workflowEditor.cron.readsMonthly',
  custom: 'workflowEditor.cron.readsCustom',
};

const HINT = 'text-ui-xs text-muted-foreground';
const LABEL = 'flex min-w-0 flex-col gap-1 text-ui-xs font-ui-strong';

/** A whole number between [min] and [max] from what a box holds — [fallback] when it holds none. */
function bounded(text: string, min: number, max: number, fallback: number): number {
  const number = Math.floor(Number(text));
  return Number.isFinite(number) && text !== '' ? Math.min(max, Math.max(min, number)) : fallback;
}

interface DetailProps {
  readonly schedule: Schedule;
  put(next: Schedule): void;
}

/** "At" a time of the day, as the time control of the browser takes it. */
function TimeOfDay({ schedule, put }: DetailProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <label className={LABEL}>
      {t('workflowEditor.cron.time')}
      <input
        type="time"
        value={clockOf(schedule)}
        className={cn(CONTROL, controlBorder(false), 'font-normal')}
        onChange={(event) => {
          const [hour = '0', minute = '0'] = event.target.value.split(':');
          put({ ...schedule, hour: bounded(hour, 0, 23, 0), minute: bounded(minute, 0, 59, 0) });
        }}
      />
    </label>
  );
}

/** A number of a schedule — every how many minutes, at which minute, on which day. */
function NumberOf({
  label,
  value,
  min,
  max,
  onValue,
}: {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  onValue(value: number): void;
}): React.JSX.Element {
  return (
    <label className={LABEL}>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        inputMode="numeric"
        className={cn(CONTROL, controlBorder(false), 'font-normal tabular-nums')}
        onChange={(event) => {
          onValue(bounded(event.target.value, min, max, value));
        }}
      />
    </label>
  );
}

/** The weekdays of a weekly schedule, one toggle each, Sunday first. */
function Weekdays({ schedule, put }: DetailProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const names = weekdayNames(i18n.language, 'short');
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="text-ui-xs font-ui-strong">{t('workflowEditor.cron.days')}</legend>
      <div className="flex flex-wrap gap-1">
        {names.map((name, day) => {
          const on = schedule.days.includes(day);
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              className={cn(
                'min-w-10 rounded-md border px-2 py-1 text-ui-xs capitalize transition-colors',
                'hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring',
                on ? 'border-primary bg-primary/10 text-primary' : 'border-border',
              )}
              onClick={() => {
                const days = on
                  ? schedule.days.filter((each) => each !== day)
                  : [...schedule.days, day].sort();
                if (days.length > 0) put({ ...schedule, days });
              }}
            >
              {name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** What each way to repeat asks for. */
function Details(props: DetailProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const { schedule, put } = props;
  switch (schedule.mode) {
    case 'everyMinutes':
      return (
        <NumberOf
          label={t('workflowEditor.cron.interval')}
          value={schedule.interval}
          min={1}
          max={59}
          onValue={(interval) => {
            put({ ...schedule, interval });
          }}
        />
      );
    case 'hourly':
      return (
        <NumberOf
          label={t('workflowEditor.cron.minute')}
          value={schedule.minute}
          min={0}
          max={59}
          onValue={(minute) => {
            put({ ...schedule, minute });
          }}
        />
      );
    case 'weekly':
      return (
        <div className="flex flex-col gap-2">
          <Weekdays {...props} />
          <TimeOfDay {...props} />
        </div>
      );
    case 'monthly':
      return (
        <div className="grid grid-cols-2 gap-2">
          <NumberOf
            label={t('workflowEditor.cron.dayOfMonth')}
            value={schedule.dayOfMonth}
            min={1}
            max={31}
            onValue={(dayOfMonth) => {
              put({ ...schedule, dayOfMonth });
            }}
          />
          <TimeOfDay {...props} />
        </div>
      );
    case 'custom':
      return null;
    default:
      return <TimeOfDay {...props} />;
  }
}

/** The expression written by hand, committed on leaving it — with what each of its parts is. */
function CustomExpression({ id, value, invalid, commit }: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <DraftInput
        id={`${id}-text`}
        aria-label={t('workflowEditor.cron.expression')}
        value={value}
        invalid={invalid}
        className="font-mono"
        read={trimmedOrNone}
        commit={commit}
      />
      <p className={cn(HINT, 'font-mono')}>{t('workflowEditor.cron.parts')}</p>
      <p className={HINT}>{t('workflowEditor.cron.customHelp')}</p>
    </div>
  );
}

/** The schedule read back in words, and its expression as the text of the workflow keeps it. */
function Reading({ schedule }: { readonly schedule: Schedule }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const names = weekdayNames(i18n.language, 'long');
  const days = new Intl.ListFormat(i18n.language, { style: 'long', type: 'conjunction' }).format(
    schedule.days.map((day) => names[day] ?? ''),
  );
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-muted/50 px-2 py-1.5">
      <span className="text-ui-xs" aria-live="polite">
        {t(READS_KEYS[schedule.mode], {
          count: schedule.interval,
          minute: schedule.minute,
          time: clockOf(schedule),
          days,
          day: schedule.dayOfMonth,
        })}
      </span>
      <code className="ml-auto rounded bg-background px-1.5 py-0.5 font-mono text-ui-xs">
        {cronOf(schedule)}
      </code>
    </div>
  );
}

/**
 * When a scheduled run starts: how it repeats — every few minutes, hourly, daily, on weekdays, on the
 * days chosen, monthly — and what that asks for, read back in words beside the cron expression it
 * writes; or the expression by hand, for a schedule none of these says.
 */
export function ScheduleControl({
  active,
  ...props
}: ControlProps & {
  /** The schedule of the active version, as the backend computed it (plan 37, B-16). */
  readonly active?: WorkflowSchedule | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  const text = typeof props.value === 'string' ? props.value : '';
  const read = scheduleOf(text);
  const [handWritten, setHandWritten] = useState(false);
  const schedule: Schedule = handWritten ? { ...read, mode: 'custom' } : read;
  const chosen = text === '' && !handWritten ? '' : schedule.mode;
  const put = (next: Schedule): void => {
    props.commit(cronOf(next));
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className={LABEL}>
        <span aria-hidden>{t('workflowEditor.cron.repeats')}</span>
        <select
          id={props.id}
          value={chosen}
          aria-invalid={props.invalid}
          className={cn(CONTROL, controlBorder(props.invalid), 'font-normal')}
          onChange={(event) => {
            const mode = event.target.value as ScheduleMode;
            setHandWritten(mode === 'custom');
            if (mode !== 'custom') put({ ...DEFAULT_SCHEDULE, ...read, mode });
          }}
        >
          {chosen === '' && <option value="">{t('workflowEditor.field.notChosen')}</option>}
          {SCHEDULE_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t(MODE_KEYS[mode])}
            </option>
          ))}
        </select>
      </div>
      {chosen !== '' && <Details schedule={schedule} put={put} />}
      {chosen === 'custom' && <CustomExpression {...props} />}
      {chosen !== '' && chosen !== 'custom' && <Reading schedule={schedule} />}
      <ActiveNext active={active} written={text} />
    </div>
  );
}

/**
 * What only the backend knows (plan 37, B-16, D-22): when the active version runs next, beside the
 * reading — or, when the text now says another schedule, that this one counts once activated.
 */
function ActiveNext({
  active,
  written,
}: {
  readonly active: WorkflowSchedule | null | undefined;
  readonly written: string;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (active === null || active === undefined) {
    return null;
  }
  if (active.cron !== written.trim()) {
    return <p className={HINT}>{t('workflowEditor.cron.otherActive')}</p>;
  }
  return (
    <div className="text-ui-sm" role="status">
      <ScheduleNext schedule={active} label="workflowEditor.cron.next" />
    </div>
  );
}
