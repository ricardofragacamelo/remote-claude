import { Globe, Keyboard, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import {
  DURATION_PRESETS,
  DURATION_UNITS,
  NO_DURATION,
  durationParts,
  durationText,
  durationWords,
} from '../../lib/duration';
import type { DurationParts, DurationUnit } from '../../lib/duration';
import { CONTROL, DraftInput, TextControl, controlBorder, trimmedOrNone } from './controls';
import type { ControlProps } from './controls';

/** The name of each part of a duration under its box — named in full for the check of the catalogues. */
const UNIT_KEYS: Readonly<Record<DurationUnit, string>> = {
  d: 'workflowEditor.duration.days',
  h: 'workflowEditor.duration.hours',
  m: 'workflowEditor.duration.minutes',
  s: 'workflowEditor.duration.seconds',
};

const HINT = 'text-ui-xs text-muted-foreground';

/** A small switch between the controls and the text, beside a control that has both. */
export function ModeSwitch({
  typed,
  onSwitch,
  disabled = false,
}: {
  readonly typed: boolean;
  readonly disabled?: boolean;
  onSwitch(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const Icon = typed ? SlidersHorizontal : Keyboard;
  return (
    <Button
      size="sm"
      variant="ghost"
      className="h-7 self-start px-2 text-ui-xs"
      disabled={disabled}
      onClick={onSwitch}
    >
      <Icon className="size-3.5" aria-hidden />
      {typed ? t('workflowEditor.duration.controls') : t('workflowEditor.duration.typed')}
    </Button>
  );
}

/** The parts of the duration, one box each, kept while the person writes and committed on leaving. */
function DurationBoxes({
  id,
  value,
  invalid,
  commit,
}: Pick<ControlProps, 'id' | 'value' | 'invalid' | 'commit'>): React.JSX.Element {
  const { t } = useTranslation();
  const shown = durationParts(typeof value === 'string' ? value : '') ?? NO_DURATION;
  const [draft, setDraft] = useState<DurationParts>(shown);
  const [seen, setSeen] = useState(shown);
  if (durationText(shown) !== durationText(seen)) {
    setSeen(shown);
    setDraft(shown);
  }
  return (
    <div className="grid grid-cols-4 gap-2">
      {DURATION_UNITS.map((unit, index) => (
        <label key={unit} className="flex min-w-0 flex-col gap-0.5">
          <input
            id={index === 0 ? id : undefined}
            type="number"
            min={0}
            inputMode="numeric"
            aria-label={t(UNIT_KEYS[unit])}
            aria-invalid={invalid}
            value={draft[unit] === 0 ? '' : draft[unit]}
            placeholder={String(0)}
            className={cn(CONTROL, controlBorder(invalid), 'px-2 text-right tabular-nums')}
            onChange={(event) => {
              const number = Math.max(0, Math.floor(Number(event.target.value) || 0));
              setDraft({ ...draft, [unit]: number });
            }}
            onBlur={() => {
              const text = durationText(draft);
              commit(text === '' ? undefined : text);
            }}
          />
          <span className={cn(HINT, 'text-center')}>{t(UNIT_KEYS[unit])}</span>
        </label>
      ))}
    </div>
  );
}

/**
 * A duration of the format (`30s`, `1h30m`): a box for each part, the quick choices a step most often
 * takes, the duration read back in words — and the text, for whoever prefers to type it.
 */
export function DurationControl(props: ControlProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const text = typeof props.value === 'string' ? props.value : '';
  const parts = durationParts(text);
  const [typed, setTyped] = useState(false);
  const asText = typed || parts === null;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {asText ? (
        <>
          <TextControl {...props} />
          <p className={HINT}>{t('workflowEditor.duration.typedHelp')}</p>
        </>
      ) : (
        <DurationBoxes {...props} />
      )}
      <div className="flex flex-wrap items-center gap-1">
        <span className={cn(HINT, 'mr-1')}>{t('workflowEditor.duration.quick')}</span>
        {DURATION_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-pressed={text === preset}
            className={cn(
              'rounded-full border px-2 py-0.5 font-mono text-ui-xs transition-colors',
              'hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring',
              text === preset ? 'border-primary bg-primary/10 text-primary' : 'border-border',
            )}
            onClick={() => {
              props.commit(preset);
            }}
          >
            {preset}
          </button>
        ))}
        <span className="ml-auto">
          <ModeSwitch
            typed={asText}
            disabled={parts === null}
            onSwitch={() => {
              setTyped(!typed);
            }}
          />
        </span>
      </div>
      {parts !== null && (
        <p className={HINT} aria-live="polite">
          {durationText(parts) === ''
            ? t('workflowEditor.duration.empty')
            : t('workflowEditor.duration.reads', { text: durationWords(parts, i18n.language) })}
        </p>
      )}
    </div>
  );
}

/** Whether [zone] is a time zone this browser knows. */
function knownZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The time now in [zone], in [locale]. */
function timeIn(zone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

/**
 * A time zone: written with the zones this browser knows as suggestions, the person's own a click
 * away, and the time it is there now — so a wrong zone shows before the schedule runs at the wrong hour.
 */
export function TimezoneControl({ id, value, invalid, commit }: ControlProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = Intl.supportedValuesOf('timeZone');
  const shown = typeof value === 'string' ? value : '';
  const unknown = shown !== '' && !knownZone(shown);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex min-w-0 items-center gap-2">
        <DraftInput
          id={id}
          value={value}
          list={`${id}-zones`}
          placeholder={t('workflowEditor.zone.placeholder')}
          invalid={invalid || unknown}
          className="font-mono"
          read={trimmedOrNone}
          commit={commit}
        />
        <datalist id={`${id}-zones`}>
          {zones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        {shown !== mine && (
          <Button
            size="sm"
            variant="outline"
            className="shrink-0"
            onClick={() => {
              commit(mine);
            }}
          >
            <Globe className="size-4" aria-hidden />
            {t('workflowEditor.zone.useMine', { zone: mine })}
          </Button>
        )}
      </div>
      {unknown ? (
        <p role="alert" className="text-ui-xs text-destructive">
          {t('workflowEditor.zone.invalid')}
        </p>
      ) : (
        <p className={HINT}>
          {shown === ''
            ? t('workflowEditor.zone.server')
            : t('workflowEditor.zone.now', { time: timeIn(shown, i18n.language) })}
        </p>
      )}
    </div>
  );
}
