import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import type { UsageSettingsState } from '../hooks/useUsageSettings';
import { isDay, todayIn } from '../lib/usage-period';
import type { UsageRate } from '../types/usage';

const CURRENCY = /^[A-Z]{3}$/;
const RATE_VALUE = /^\d{1,13}(\.\d{1,6})?$/;

/** The zones this browser knows, with the user's own first when the list lacks it. */
function zonesWith(current: string): readonly string[] {
  const known = Intl.supportedValuesOf('timeZone');
  return known.includes(current) ? known : [current, ...known];
}

/** The rate as typed: three fields, any of them still wrong. */
interface RateDraft {
  readonly enabled: boolean;
  readonly currency: string;
  readonly value: string;
  readonly informedOn: string;
}

/** The rate a draft stands for, or `null` while a field is wrong — and `undefined` with none wanted. */
function rateOf(draft: RateDraft): UsageRate | null | undefined {
  if (!draft.enabled) {
    return undefined;
  }

  const valid =
    CURRENCY.test(draft.currency) &&
    RATE_VALUE.test(draft.value) &&
    Number(draft.value) > 0 &&
    isDay(draft.informedOn);

  return valid
    ? { currency: draft.currency, value: draft.value, informedOn: draft.informedOn }
    : null;
}

export interface UsageSettingsDialogProps {
  readonly open: boolean;
  onClose(): void;
  readonly settings: UsageSettingsState;

  /** The zone in effect — the dialog opens on it. */
  readonly zone: string;
}

/**
 * The settings of the usage screen (plan 16, B-13, D-04, D-05): the zone a turn's day is cut in, and
 * an optional manual rate to another currency — shown beside every cost as an approximation, with
 * the day it was informed. Dollars stay the number of record.
 */
export function UsageSettingsDialog({
  open,
  onClose,
  settings,
  zone,
}: UsageSettingsDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const title = t('usage.settings.title');

  return (
    <DialogFrame
      title={title}
      description={t('usage.settings.description')}
      open={open}
      onClose={onClose}
      footer={null}
    >
      {open && <SettingsForm key={zone} zone={zone} settings={settings} onClose={onClose} />}
    </DialogFrame>
  );
}

function SettingsForm({
  zone,
  settings,
  onClose,
}: {
  readonly zone: string;
  readonly settings: UsageSettingsState;
  onClose(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [timeZone, setTimeZone] = useState(zone);
  const [draft, setDraft] = useState<RateDraft>({
    enabled: settings.rate !== null,
    currency: settings.rate?.currency ?? '',
    value: settings.rate?.value ?? '',
    informedOn: settings.rate?.informedOn ?? todayIn(zone),
  });
  const rate = rateOf(draft);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (rate !== null) settings.save({ timeZone, rate: rate ?? null }, onClose);
      }}
    >
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('usage.settings.timeZone')}
        <select
          className="h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8"
          value={timeZone}
          onChange={(event) => {
            setTimeZone(event.target.value);
          }}
        >
          {zonesWith(zone).map((each) => (
            <option key={each} value={each}>
              {each}
            </option>
          ))}
        </select>
      </label>
      <p className="text-ui-xs text-muted-foreground">{t('usage.settings.timeZoneHint')}</p>
      <label className="flex items-center gap-2 text-ui-sm">
        <input
          type="checkbox"
          checked={draft.enabled}
          onChange={(event) => {
            setDraft({ ...draft, enabled: event.target.checked });
          }}
        />
        {t('usage.settings.rateEnabled')}
      </label>
      {draft.enabled && <RateFields draft={draft} onDraft={setDraft} />}
      <FormProblems rateInvalid={rate === null} settings={settings} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          {t('usage.settings.cancel')}
        </Button>
        <Button type="submit" disabled={rate === null || settings.isSaving}>
          {t('usage.settings.save')}
        </Button>
      </div>
    </form>
  );
}

/** What stops the form: a rate typed wrong, or a save the server refused. */
function FormProblems({
  rateInvalid,
  settings,
}: {
  readonly rateInvalid: boolean;
  readonly settings: UsageSettingsState;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <>
      {rateInvalid && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t('usage.settings.rateInvalid')}
        </p>
      )}
      {settings.saveError !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(settings.saveError.messageKey, settings.saveError.params)}
        </p>
      )}
    </>
  );
}

/** The three fields of the manual rate. */
function RateFields({
  draft,
  onDraft,
}: {
  readonly draft: RateDraft;
  onDraft(draft: RateDraft): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const field = 'h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8';

  return (
    <div className="flex flex-wrap gap-3">
      <label className="flex w-24 flex-col gap-1 text-ui-sm">
        {t('usage.settings.currency')}
        <input
          className={field}
          maxLength={3}
          value={draft.currency}
          onChange={(event) => {
            onDraft({ ...draft, currency: event.target.value.toUpperCase() });
          }}
        />
      </label>
      <label className="flex w-36 flex-col gap-1 text-ui-sm">
        {t('usage.settings.value')}
        <input
          className={field}
          inputMode="decimal"
          value={draft.value}
          onChange={(event) => {
            onDraft({ ...draft, value: event.target.value.replace(',', '.') });
          }}
        />
      </label>
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('usage.settings.informedOn')}
        <input
          type="date"
          className={field}
          value={draft.informedOn}
          onChange={(event) => {
            onDraft({ ...draft, informedOn: event.target.value });
          }}
        />
      </label>
    </div>
  );
}
