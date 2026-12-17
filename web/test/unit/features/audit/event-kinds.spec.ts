import { describe, expect, it } from 'vitest';
import { BadgeCheck, CircleHelp, Settings2 } from 'lucide-react';

import { engineOf, eventKindOf, filesOf, FILES_SHOWN } from '@/features/audit/lib/event-kinds';

const fact = (details: Record<string, unknown> | null) => ({
  id: 'E1',
  kind: 'session.filesRewound',
  subjectId: 'p-1',
  subjectLabel: '/srv/app',
  details,
  at: '2026-12-05T10:00:00.000Z',
});

/** The registry of the facts of the account — plan 14, B-26. */
describe('the kinds of fact', () => {
  it('explains a known kind by its icon, its sentence and its link; an unknown one generically — S-116', () => {
    expect(eventKindOf('device.approved')).toEqual({
      icon: BadgeCheck,
      sentence: 'audit.eventKind.deviceApproved',
      link: 'device',
    });
    expect(eventKindOf('teleport.done')).toEqual({
      icon: CircleHelp,
      sentence: 'audit.eventKind.unknown',
      link: 'none',
    });
  });

  it('reads the files of an undo with what happened to each, the first few and how many more — S-117', () => {
    const files = [
      { path: '/a', outcome: 'revert', action: 'restore' },
      { path: '/b', outcome: 'revert', action: 'delete' },
      { path: '/c', outcome: 'preserve', reason: 'changed' },
      { path: '/d', outcome: 'unchanged' },
      { nope: true },
      ...Array.from({ length: 4 }, (_, index) => ({
        path: `/e${String(index)}`,
        outcome: 'unchanged',
      })),
    ];

    const read = filesOf(fact({ files }));

    expect(read.shown).toHaveLength(FILES_SHOWN);
    expect(read.shown.slice(0, 4).map((file) => file.fate)).toEqual([
      'restore',
      'delete',
      'preserve',
      'unchanged',
    ]);
    expect(read.more).toBe(3);
    expect(filesOf(fact(null))).toEqual({ shown: [], more: 0 });
    expect(filesOf(fact({ files: 'nope' }))).toEqual({ shown: [], more: 0 });
  });

  it('names the engine of a fact of an extension, when the fact says it', () => {
    expect(engineOf(fact({ engine: 'claude' }))).toBe('claude');
    expect(engineOf(fact({ engine: 7 }))).toBeUndefined();
    expect(engineOf(fact(null))).toBeUndefined();
  });

  it('explains a change and a restore of an environment variable on the settings screen — ADR-033', () => {
    expect(eventKindOf('installationSetting.changed')).toMatchObject({
      icon: Settings2,
      sentence: 'audit.eventKind.installationSettingChanged',
    });
    expect(eventKindOf('installationSetting.reset')).toMatchObject({
      icon: Settings2,
      sentence: 'audit.eventKind.installationSettingReset',
    });
  });
});
