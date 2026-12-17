import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TFunction } from 'i18next';
import type { WorkflowActionField, WorkflowIssue } from '@remote-claude/contracts';

import {
  DURATION_PRESETS,
  NO_DURATION,
  durationParts,
  durationText,
  durationWords,
} from '@/features/workflow-editor/lib/duration';
import {
  DEFAULT_SCHEDULE,
  SCHEDULE_MODES,
  clockOf,
  cronOf,
  scheduleOf,
  weekdayNames,
} from '@/features/workflow-editor/lib/cron';
import type { Schedule } from '@/features/workflow-editor/lib/cron';
import {
  fieldTexts,
  optionHelp,
  optionId,
  optionLabel,
} from '@/features/workflow-editor/lib/field-texts';
import { readYaml, valueAsYaml } from '@/features/workflow-editor/lib/field-yaml';
import { fieldIssues } from '@/features/workflow-editor/lib/field-issues';
import { createI18n } from '@/shared/i18n';

const t = createI18n('en').t as TFunction;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a duration of the format — plan 42, field controls', () => {
  it('reads each part, in the order the format writes them', () => {
    expect(durationParts('1h30m')).toEqual({ d: 0, h: 1, m: 30, s: 0 });
    expect(durationParts('2d4h5m6s')).toEqual({ d: 2, h: 4, m: 5, s: 6 });
    expect(durationParts(' 90s ')).toEqual({ d: 0, h: 0, m: 0, s: 90 });
  });

  it('reads nothing written as no time at all — the boundary', () => {
    expect(durationParts('')).toEqual(NO_DURATION);
    expect(durationParts('0s')).toEqual(NO_DURATION);
  });

  it('refuses what the controls cannot draw: a unit unknown, out of order, a template', () => {
    expect(durationParts('10x')).toBeNull();
    expect(durationParts('5m1h')).toBeNull();
    expect(durationParts('{{ inputs.wait }}')).toBeNull();
    expect(durationParts('-1m')).toBeNull();
  });

  it('writes the parts back, leaving out the zeros, and nothing when every part is zero', () => {
    expect(durationText({ d: 1, h: 0, m: 5, s: 0 })).toBe('1d5m');
    expect(durationText(NO_DURATION)).toBe('');
    for (const preset of DURATION_PRESETS) {
      const parts = durationParts(preset);
      expect(parts).not.toBeNull();
      expect(durationText(parts ?? NO_DURATION)).toBe(preset);
    }
  });

  it('reads the parts in words of the language, and nothing for zero', () => {
    expect(durationWords({ d: 0, h: 1, m: 30, s: 0 }, 'en')).toBe('1 hour and 30 minutes');
    expect(durationWords({ d: 2, h: 0, m: 0, s: 1 }, 'en')).toBe('2 days and 1 second');
    expect(durationWords({ d: 0, h: 1, m: 30, s: 0 }, 'pt-BR')).toBe('1 hora e 30 minutos');
    expect(durationWords(NO_DURATION, 'en')).toBe('');
  });
});

describe('a schedule of the format — plan 42, field controls', () => {
  it('reads every few minutes and every hour', () => {
    expect(scheduleOf('*/15 * * * *')).toMatchObject({ mode: 'everyMinutes', interval: 15 });
    expect(scheduleOf('5 * * * *')).toMatchObject({ mode: 'hourly', minute: 5 });
  });

  it('reads a time of the day: daily, on weekdays, on chosen days, monthly', () => {
    expect(scheduleOf('0 9 * * *')).toMatchObject({ mode: 'daily', minute: 0, hour: 9 });
    expect(scheduleOf('30 8 * * 1-5')).toMatchObject({ mode: 'weekdays', minute: 30, hour: 8 });
    expect(scheduleOf('0 9 * * 5,1,1')).toMatchObject({ mode: 'weekly', days: [1, 5] });
    expect(scheduleOf(' 15  18 15 * * ')).toMatchObject({
      mode: 'monthly',
      minute: 15,
      hour: 18,
      dayOfMonth: 15,
    });
  });

  it('keeps the expression as written beside what it reads', () => {
    expect(scheduleOf('0 9 * * *').text).toBe('0 9 * * *');
  });

  it('takes the edges of each number and refuses one past them', () => {
    expect(scheduleOf('59 23 * * *')).toMatchObject({ mode: 'daily', minute: 59, hour: 23 });
    expect(scheduleOf('0 9 31 * *')).toMatchObject({ mode: 'monthly', dayOfMonth: 31 });
    expect(scheduleOf('0 9 * * 0,6')).toMatchObject({ mode: 'weekly', days: [0, 6] });
    for (const text of [
      '60 9 * * *',
      '0 24 * * *',
      '0 9 32 * *',
      '0 9 0 * *',
      '0 9 * * 7',
      '60 * * * *',
      '*/100 * * * *',
    ]) {
      expect(scheduleOf(text).mode, text).toBe('custom');
    }
  });

  it('leaves to the hand what none of the modes says: ranges, names, six parts, a month', () => {
    for (const text of [
      '0 9 * * 1-3',
      '0 9 * * mon',
      '0 0 9 * * *',
      '0 9 * 1 *',
      '0 9 1 * 1',
      '*/5 9 * * *',
      '* * * * *',
      'every day',
      '',
    ]) {
      const read = scheduleOf(text);
      expect(read.mode, text).toBe('custom');
      expect(read.text).toBe(text);
    }
  });

  it('writes every mode back as the same expression — the round trip', () => {
    for (const text of [
      '*/15 * * * *',
      '5 * * * *',
      '0 9 * * *',
      '30 8 * * 1-5',
      '0 9 * * 1,3,5',
      '15 18 15 * *',
      '0 9 * * 1-3',
    ]) {
      expect(cronOf(scheduleOf(text))).toBe(text);
    }
    const covered = SCHEDULE_MODES.map((mode) => cronOf({ ...DEFAULT_SCHEDULE, mode }));
    expect(covered).toEqual([
      '*/15 * * * *',
      '0 * * * *',
      '0 9 * * *',
      '0 9 * * 1-5',
      '0 9 * * 1',
      '0 9 1 * *',
      '',
    ]);
  });

  it('writes the clock as a time control takes it', () => {
    const at: Pick<Schedule, 'hour' | 'minute'> = { hour: 9, minute: 5 };
    expect(clockOf(at)).toBe('09:05');
    expect(clockOf({ hour: 23, minute: 59 })).toBe('23:59');
  });

  it('names the weekdays in the language, Sunday first', () => {
    const short = weekdayNames('en', 'short');
    expect(short).toHaveLength(7);
    expect(short[0]).toBe('Sun');
    expect(weekdayNames('en', 'long')[1]).toBe('Monday');
    expect(weekdayNames('pt-BR', 'long')[0]).toBe('domingo');
  });
});

describe('the texts of a field and of its options', () => {
  it('names an option by the field and the value, together, in camelCase', () => {
    expect(optionId('notifyOn', 'budget80')).toBe('notifyOnBudget80');
    expect(optionId('permissions', 'ask-human')).toBe('permissionsAskHuman');
    expect(optionId('on', 'session.start')).toBe('onSessionStart');
    expect(optionId('on-error', 'x')).toBe('onErrorX');
  });

  it('reads the label and the help of an option from the catalogue', () => {
    expect(optionLabel(t, 'notifyOn', 'budget80')).toBe('80% of the budget spent');
    expect(optionHelp(t, 'permissions', 'ask-human')).toBe(
      'Every request goes to you on the screens and by push, like a normal session.',
    );
  });

  it('reads the label and the help of a field from the keys the backend names', () => {
    const field = {
      labelKey: 'workflowField.prompt.label',
      helpKey: 'workflowField.prompt.help',
    } as WorkflowActionField;
    expect(fieldTexts(t, field)).toEqual({
      label: t('workflowField.prompt.label'),
      help: t('workflowField.prompt.help'),
    });
  });
});

describe('a field as its YAML', () => {
  it('writes a value as the text writes it — nothing for no value', () => {
    expect(valueAsYaml(undefined)).toBe('');
    expect(valueAsYaml(null)).toBe('');
    expect(valueAsYaml({ maxDepth: 2 })).toBe('maxDepth: 2');
    expect(valueAsYaml(['a', 'b'])).toBe('- a\n- b');
    expect(valueAsYaml('plain')).toBe('plain');
  });

  it('reads a text back; blank is no value', () => {
    expect(readYaml('maxDepth: 3')).toEqual({ ok: true, value: { maxDepth: 3 } });
    expect(readYaml('  \n ')).toEqual({ ok: true, value: undefined });
  });

  it('says the line of a text that does not read, and none when the parser names none', () => {
    expect(readYaml('a: 1\na: 2')).toEqual({ ok: false, line: 2 });
    expect(readYaml('maxDepth: [')).toEqual({ ok: false, line: 1 });
    // An alias to no anchor fails after the parse, with no place.
    expect(readYaml('*nowhere')).toEqual({ ok: false, line: null });
  });
});

describe('the problems of the fields of a step or of the top', () => {
  const issue = (path: string, messageKey = 'workflow.error.invalidType'): WorkflowIssue => ({
    path,
    line: 1,
    column: 1,
    messageKey,
    params: {},
  });
  const words = (each: WorkflowIssue): string => `${each.messageKey}@${each.path}`;

  it('places a problem of the step at its field, and inside a structure at any depth', () => {
    const issues = fieldIssues(
      [
        issue('steps.a.prompt'),
        issue('steps.a.limits.timeout'),
        issue('steps.a.limits.max.cost'),
        issue('steps.b.prompt'),
      ],
      'a',
      words,
    );
    expect(issues.at('prompt')).toEqual(['workflow.error.invalidType@steps.a.prompt']);
    expect(issues.at('limits')).toEqual([]);
    expect(issues.under('limits').map((each) => each.path)).toEqual([
      'limits.timeout',
      'limits.max.cost',
    ]);
    expect(issues.under('limit')).toEqual([]);
  });

  it('reads the step of a step inside a group', () => {
    const issues = fieldIssues([issue('steps.group.steps.a.prompt')], 'a', words);
    expect(issues.at('prompt')).toHaveLength(1);
  });

  it('keeps for the top only what is not in a step, and never the step or the text as a whole', () => {
    const issues = fieldIssues(
      [
        issue('limits.timeout'),
        issue('steps.a.prompt'),
        issue(''),
        issue('steps.a'),
        issue('steps'),
      ],
      null,
      words,
    );
    expect(issues.at('limits.timeout')).toHaveLength(1);
    expect(issues.at('prompt')).toEqual([]);
    expect(issues.at('steps')).toHaveLength(1);
    const ofStep = fieldIssues([issue('steps.a')], 'a', words);
    expect(ofStep.at('')).toEqual([]);
  });
});
