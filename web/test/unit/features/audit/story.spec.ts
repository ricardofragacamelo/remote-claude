import { describe, expect, it } from 'vitest';

import { decisionVariant, durationText, meaningOf, storyOf } from '@/features/audit/lib/story';
import { anInvocation, aStep } from './fixtures';

const allowed = (overrides: Parameters<typeof aStep>[0] = {}) =>
  aStep({
    step: 'allowed',
    auto: false,
    scope: 'once',
    resolvedFrom: 'web',
    answeredByYou: true,
    ...overrides,
  });

/** The story in sentences — plan 14, B-21, S-91, S-92, S-98. */
describe('storyOf', () => {
  it('recorded → approved by you on the phone «Pixel 8» → ran and exited with code 1 — S-91', () => {
    const story = storyOf(
      anInvocation({
        outcome: { state: 'failed', durationMs: 1200, exitCode: 1, at: '2026-12-05T10:00:05.000Z' },
      }),
      [aStep(), allowed({ resolvedFrom: 'mobile', deviceName: 'Pixel 8' })],
    );

    expect(story.map((beat) => beat.key)).toEqual([
      'audit.story.recorded',
      'audit.storyDecision.byYouPhoneAllowed',
      'audit.storyOutcome.failedTimed',
      'audit.storyOutcome.exitCode',
    ]);
    expect(story[1]?.params).toMatchObject({ device: 'Pixel 8' });
    expect(story[2]?.params).toEqual({ durationMs: 1200 });
    expect(story[3]?.params).toEqual({ code: 1 });
  });

  it.each([
    [{ auto: true, ruleId: 'r1' }, 'byRule'],
    [{ auto: true, scope: 'session' as const }, 'bySessionRule'],
    [{ auto: true }, 'byMode'],
    [{ auto: false, resolvedFrom: 'web' }, 'byYouWeb'],
    [{ auto: false, resolvedFrom: 'mobile' }, 'byYouPhone'],
    [{ auto: null }, 'unknown'],
  ])('a decision %j reads as %s — S-91, S-92', (verdict, variant) => {
    expect(decisionVariant(anInvocation(), allowed(verdict))).toBe(variant);
  });

  it('a denial nobody answered in time is said so — S-91', () => {
    expect(decisionVariant(anInvocation(), aStep({ step: 'denied', auto: true }))).toBe(
      'nobodyInTime',
    );
  });

  it('without a decision: nobody asked, or waiting for you', () => {
    expect(decisionVariant(anInvocation(), undefined)).toBe('notAsked');
    expect(
      decisionVariant(
        anInvocation({ decision: { ...anInvocation().decision, state: 'awaiting' } }),
        undefined,
      ),
    ).toBe('awaiting');
  });

  it('a phone with no name still says the phone', () => {
    const story = storyOf(anInvocation(), [aStep(), allowed({ resolvedFrom: 'mobile' })]);

    expect(story[1]?.key).toBe('audit.storyDecision.byYouPhoneUnnamedAllowed');
  });

  it('what the retention took is said instead of the record — S-30', () => {
    const story = storyOf(anInvocation({ partial: true }), [allowed()]);

    expect(story[0]?.key).toBe('audit.story.partial');
    expect(meaningOf(anInvocation({ partial: true }), [allowed()]).map((m) => m.section)).toContain(
      'retention',
    );
  });

  it.each([
    'succeeded',
    'interrupted',
    'refused',
    'notRun',
    'pending',
    'running',
    'notConcluded',
    'notRecorded',
  ] as const)('every outcome %s has its sentence and its meaning — S-91, S-98', (state) => {
    const invocation = anInvocation({
      outcome: { state, durationMs: null, exitCode: null, at: null },
    });

    expect(storyOf(invocation, [aStep()]).at(-1)?.key).toMatch(/^audit\.storyOutcome\./);
    expect(meaningOf(invocation, [aStep()]).map((m) => m.key)).toEqual([
      'audit.meaningDecision.notAsked',
      `audit.meaningOutcome.${state}`,
    ]);
  });
});

describe('durationText', () => {
  it('writes milliseconds, seconds and minutes as a person reads them', () => {
    expect(durationText(65, 'en')).toMatch(/65/);
    expect(durationText(1_234, 'en')).toMatch(/1\.2/);
    expect(durationText(90_000, 'en')).toMatch(/1\.5/);
  });
});
