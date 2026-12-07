import { describe, expect, it } from 'vitest';

import { sensitiveLines } from '@/features/workflow/lib/sensitive';

describe('the lines a reviewer should see before turning a workflow on — S-189', () => {
  it('marks the autonomy, each allow item, the session, the notify, the folders and the engine', () => {
    const text = [
      'name: Review',
      'steps:',
      '  - id: open',
      '    action: session.start',
      '    permissions: auto',
      '    allow:',
      '      - kind: write',
      '      - { kind: shell }',
      '    workspace: /srv/app',
      '    folder: /srv/other',
      '    engine: claude',
      '  - id: tell',
      '    action: notify',
    ].join('\n');

    expect(sensitiveLines(text)).toEqual([
      { line: 4, kind: 'session', text: 'action: session.start' },
      { line: 5, kind: 'autonomy', text: 'permissions: auto' },
      { line: 6, kind: 'allow', text: 'allow:' },
      { line: 7, kind: 'allow', text: '- kind: write' },
      { line: 8, kind: 'allow', text: '- { kind: shell }' },
      { line: 9, kind: 'folder', text: 'workspace: /srv/app' },
      { line: 10, kind: 'folder', text: 'folder: /srv/other' },
      { line: 11, kind: 'engine', text: 'engine: claude' },
      { line: 13, kind: 'notify', text: 'action: notify' },
    ]);
  });

  it.each(['auto', 'rules-only', 'ask-human', 'rules-then-human', 'read-only'])(
    'marks permissions: %s as autonomy',
    (mode) => {
      expect(sensitiveLines(`permissions: ${mode}`)).toEqual([
        { line: 1, kind: 'autonomy', text: `permissions: ${mode}` },
      ]);
    },
  );

  it('leaves alone what hands nothing out, an empty value and an empty text', () => {
    expect(
      sensitiveLines(
        [
          'permissions: unknown',
          'workspace:',
          'engine:   ',
          'action: session.close',
          'description: kind words',
        ].join('\n'),
      ),
    ).toEqual([]);
    expect(sensitiveLines('')).toEqual([]);
  });

  it('gives a line one kind only — the first rule that matches', () => {
    expect(sensitiveLines('- { kind: x, workspace: /srv }')).toEqual([
      { line: 1, kind: 'allow', text: '- { kind: x, workspace: /srv }' },
    ]);
  });
});
