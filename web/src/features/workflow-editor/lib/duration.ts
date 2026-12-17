/** The parts of a readable duration of the format (`#/$defs/duration`), in the order it writes them. */
export const DURATION_UNITS = ['d', 'h', 'm', 's'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];
export type DurationParts = Readonly<Record<DurationUnit, number>>;

/** The quick choices offered beside the controls — the lengths a step most often takes. */
export const DURATION_PRESETS: readonly string[] = ['30s', '5m', '15m', '1h', '1d'];

const PATTERN = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/;

/** What `Intl` names each part, for the sentence that reads the duration back. */
const INTL_UNIT: Readonly<Record<DurationUnit, string>> = {
  d: 'day',
  h: 'hour',
  m: 'minute',
  s: 'second',
};

export const NO_DURATION: DurationParts = { d: 0, h: 0, m: 0, s: 0 };

/** The parts of [text] — `null` when it is not a duration the controls can draw (`10x`, a template). */
export function durationParts(text: string): DurationParts | null {
  const found = PATTERN.exec(text.trim());
  if (found === null) return null;
  const part = (group: number): number => Number(found[group] ?? 0);
  return { d: part(1), h: part(2), m: part(3), s: part(4) };
}

/** The text of [parts] as the format writes it — `''` when every part is zero. */
export function durationText(parts: DurationParts): string {
  return DURATION_UNITS.filter((unit) => parts[unit] > 0)
    .map((unit) => `${String(parts[unit])}${unit}`)
    .join('');
}

/** [parts] in words of [locale] — `1 hour and 30 minutes`; `''` when every part is zero. */
export function durationWords(parts: DurationParts, locale: string): string {
  const words = DURATION_UNITS.filter((unit) => parts[unit] > 0).map((unit) =>
    new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: INTL_UNIT[unit],
      unitDisplay: 'long',
    }).format(parts[unit]),
  );
  return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(words);
}
