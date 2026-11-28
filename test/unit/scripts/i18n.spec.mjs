import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

import {
  BRACE,
  MUSTACHE,
  asBraces,
  compareCatalogues,
  compareShared,
  emittedMessageKeys,
  findMissingHelp,
  findOrphans,
  findUndeclared,
  findUntranslated,
  flatten,
  fromArb,
  mergeUsage,
  paramsOf,
  screenHelpIn,
  usageInDart,
  usageInLiterals,
  usageInTypeScript,
} from '../../../scripts/lib/i18n.mjs';
import { repoRoot } from '../../../scripts/lib/paths.mjs';

/**
 * @param {string} locale
 * @param {Record<string, string>} entries
 */
function catalogue(locale, entries) {
  return { locale, entries: new Map(Object.entries(entries)) };
}

describe('flatten', () => {
  it('turns a nested catalogue into dotted keys', () => {
    expect([...flatten({ common: { action: { retry: 'Try again' } } })]).toEqual([
      ['common.action.retry', 'Try again'],
    ]);
  });

  it('ignores anything that is not a string leaf', () => {
    expect([...flatten({ a: 1, b: null, c: 'text' })]).toEqual([['c', 'text']]);
    expect([...flatten('not an object')]).toEqual([]);
  });
});

describe('fromArb', () => {
  it('reads the keys and drops the @ metadata the tool writes beside them', () => {
    const arb = { '@@locale': 'en', appTitle: 'remote-claude', '@appTitle': { description: 'x' } };

    expect([...fromArb(arb)]).toEqual([['appTitle', 'remote-claude']]);
  });
});

describe('paramsOf', () => {
  it('reads the mustache form the web uses', () => {
    expect([...paramsOf('Trace {{traceId}} at {{ at }}', MUSTACHE)]).toEqual(['traceId', 'at']);
  });

  it('reads the brace form ARB uses', () => {
    expect([...paramsOf('Pong {count} at {at}', BRACE)]).toEqual(['count', 'at']);
  });

  it('answers nothing for a sentence that interpolates nothing', () => {
    expect([...paramsOf('Sign in', MUSTACHE)]).toEqual([]);
  });
});

describe('compareCatalogues', () => {
  it('accepts two catalogues that agree', () => {
    expect(
      compareCatalogues(
        [
          catalogue('en', { greeting: 'Hi {{name}}' }),
          catalogue('pt-BR', { greeting: 'Oi {{name}}' }),
        ],
        MUSTACHE,
      ),
    ).toEqual([]);
  });

  // S-05 — a key present in `en` and absent from `pt-BR`.
  it('reports a key the other language never got', () => {
    const problems = compareCatalogues(
      [catalogue('en', { a: 'A', b: 'B' }), catalogue('pt-BR', { a: 'A' })],
      MUSTACHE,
    );

    expect(problems).toEqual([{ kind: 'missing', key: 'b', detail: 'absent from pt-BR' }]);
  });

  // S-08 — the placeholder exists in one language and not in the other.
  it('reports a placeholder that does not survive the translation', () => {
    const problems = compareCatalogues(
      [
        catalogue('en', { path: '{{path}} is not allowed' }),
        catalogue('pt-BR', { path: 'Não permitido' }),
      ],
      MUSTACHE,
    );

    expect(problems).toHaveLength(1);
    expect(problems[0]?.kind).toBe('params');
    expect(problems[0]?.detail).toContain('path');
  });

  it('does not mind the order the placeholders appear in — word order changes', () => {
    expect(
      compareCatalogues(
        [
          catalogue('en', { line: '{{a}} then {{b}}' }),
          catalogue('pt-BR', { line: '{{b}} depois {{a}}' }),
        ],
        MUSTACHE,
      ),
    ).toEqual([]);
  });

  it('reports a key that exists only in the translation', () => {
    expect(
      compareCatalogues([catalogue('en', {}), catalogue('pt-BR', { ghost: 'x' })], MUSTACHE),
    ).toEqual([{ kind: 'extra', key: 'ghost', detail: 'only in pt-BR' }]);
  });

  it('has nothing to say about an empty set', () => {
    expect(compareCatalogues([], MUSTACHE)).toEqual([]);
  });
});

describe('findOrphans', () => {
  // S-06 — a key declared and never used.
  it('reports a key nobody names', () => {
    expect(
      findOrphans(['used', 'forgotten'], { keys: new Set(['used']), prefixes: new Set() }),
    ).toEqual([{ kind: 'orphan', key: 'forgotten', detail: 'declared, never used' }]);
  });

  it('counts a key reached through an interpolated name as used', () => {
    const usage = { keys: new Set(), prefixes: new Set(['connection.status.']) };

    expect(findOrphans(['connection.status.ready', 'connection.status.idle'], usage)).toEqual([]);
  });
});

describe('reading what a source names', () => {
  it('finds the static form of a translation call', () => {
    const usage = usageInTypeScript('t(\'session.ping.title\') and t("auth.signIn.action")');

    expect([...usage.keys].sort()).toEqual(['auth.signIn.action', 'session.ping.title']);
  });

  it('finds the interpolated form as a prefix', () => {
    const usage = usageInTypeScript('t(`connection.status.${status}`)');

    expect([...usage.prefixes]).toEqual(['connection.status.']);
  });

  it('finds a Dart getter, however the catalogue was reached', () => {
    const usage = usageInDart('l10n.sessionPingTitle; AppLocalizations.of(context).appTitle;');

    expect([...usage.keys].sort()).toEqual(['appTitle', 'sessionPingTitle']);
  });

  it('finds a key named as a plain string, which is how the backend sends one', () => {
    const usage = usageInLiterals("messageKey: 'session.error.notFound'");

    expect([...usage.keys]).toEqual(['session.error.notFound']);
  });

  it('does not mistake a two-segment string for a key', () => {
    expect([...usageInLiterals("import x from './a.b'").keys]).toEqual([]);
  });

  it('merges what several sources name', () => {
    const merged = mergeUsage([
      { keys: new Set(['a']), prefixes: new Set(['p.']) },
      { keys: new Set(['b']), prefixes: new Set() },
    ]);

    expect([...merged.keys].sort()).toEqual(['a', 'b']);
    expect([...merged.prefixes]).toEqual(['p.']);
  });
});

describe('the keys the backend sends — plan 06, S-01', () => {
  const domainError = [
    'export class WorkspaceDirectoryUnreadableError extends DomainError {',
    "  readonly code = 'WORKSPACE_DIRECTORY_UNREADABLE';",
    "  readonly messageKey = 'workspace.error.directoryUnreadable';",
    '}',
  ].join('\n');

  it('reads the key a domain error declares, and the one a table of refusals names', () => {
    const table =
      'const BY_STATUS = { 400: { code: \'INVALID_INPUT\', messageKey: "common.error.invalidInput" } };';

    expect([...emittedMessageKeys(domainError)]).toEqual(['workspace.error.directoryUnreadable']);
    expect([...emittedMessageKeys(table)]).toEqual(['common.error.invalidInput']);
  });

  it('reads the fix a reason of the health report names beside its key — plan 18, S-02', () => {
    const reasons = [
      'export const HEALTH_REASONS = {',
      '  HEALTH_DISK_LOW: {',
      "    messageKey: 'diagnostics.reason.diskLow',",
      "    fixKey: 'diagnostics.fix.diskLow',",
      '  },',
      '};',
    ].join('\n');

    expect([...emittedMessageKeys(reasons)]).toEqual([
      'diagnostics.reason.diskLow',
      'diagnostics.fix.diskLow',
    ]);
    expect(
      findUntranslated(
        catalogue('en', { 'diagnostics.reason.diskLow': 'The disk is almost full.' }).entries,
        emittedMessageKeys(reasons),
      ).map((problem) => problem.key),
    ).toEqual(['diagnostics.fix.diskLow']);
  });

  it('does not take a code, a comment about keys, or a key built at runtime for a key', () => {
    const source = [
      "readonly code = 'WORKSPACE_NOT_FOUND';",
      '// the messageKey is what the client translates',
      'const messageKey = known ? error.messageKey : INTERNAL.messageKey;',
      'return { messageKey, traceId };',
    ].join('\n');

    expect([...emittedMessageKeys(source)]).toEqual([]);
  });

  it('fails a code whose key the source catalogue lacks', () => {
    const en = catalogue('en', { 'workspace.error.notFound': '{{path}} does not exist.' });

    expect(findUntranslated(en.entries, emittedMessageKeys(domainError))).toEqual([
      {
        kind: 'untranslated',
        key: 'workspace.error.directoryUnreadable',
        detail: 'the backend sends it as a messageKey, and no catalogue translates it',
      },
    ]);
  });

  it('passes it once `en` carries it, and leaves the other language to the parity check', () => {
    const en = catalogue('en', { 'workspace.error.directoryUnreadable': '{{path}} is locked.' });
    const pt = catalogue('pt-BR', {});

    expect(findUntranslated(en.entries, emittedMessageKeys(domainError))).toEqual([]);
    // In `en` and not in `pt-BR` is still a failure — the one parity reports.
    expect(compareCatalogues([en, pt], MUSTACHE).map((problem) => problem.kind)).toEqual([
      'missing',
    ]);
  });

  it('reports a key sent from many places once, in a stable order', () => {
    const en = catalogue('en', {});

    expect(findUntranslated(en.entries, ['b.c.d', 'a.b.c', 'b.c.d']).map((p) => p.key)).toEqual([
      'a.b.c',
      'b.c.d',
    ]);
  });
});

// Plan 17, B-04 — S-04: the two codes of the test notification, read from the real error sources.
// The catalogues here are built in memory: `test/integration/scripts/gates.spec.mjs` edits the real
// locale files for a moment to prove `i18n:check` fails, and the coverage gate runs both specs in
// the same process — reading the real JSON here raced it. That the real en and pt-BR carry the two
// keys is asserted by the web's own `test/unit/shared/i18n/i18n.spec.ts`, which never runs beside it.
describe('the test-notification codes — plan 17, S-04', () => {
  const read = (/** @type {string} */ file) => fs.readFileSync(path.join(repoRoot, file), 'utf8');
  const sent = [
    'backend/src/domain/notification/errors/device-not-reachable.error.ts',
    'backend/src/domain/notification/errors/push-provider-failed.error.ts',
  ].flatMap((file) => [...emittedMessageKeys(read(file))]);
  const translated = (/** @type {string} */ locale) =>
    catalogue(locale, Object.fromEntries(sent.map((key) => [key, `${locale}: ${key}`])));

  it('sees the key each of the two errors sends', () => {
    expect(sent).toEqual(['devices.error.notReachable', 'devices.error.pushProviderFailed']);
  });

  it('finds both translated in a catalogue that has them', () => {
    for (const locale of ['en', 'pt-BR']) {
      expect(findUntranslated(translated(locale).entries, sent)).toEqual([]);
    }
  });

  it('fails when the source catalogue loses one of them', () => {
    const en = translated('en');
    en.entries.delete('devices.error.pushProviderFailed');

    expect(findUntranslated(en.entries, sent).map((problem) => problem.key)).toEqual([
      'devices.error.pushProviderFailed',
    ]);
  });

  it('fails when pt-BR lacks one that en has', () => {
    const en = translated('en');
    const pt = translated('pt-BR');
    pt.entries.delete('devices.error.notReachable');

    expect(
      compareCatalogues([en, pt], MUSTACHE).filter(
        (problem) => problem.key === 'devices.error.notReachable',
      ),
    ).toHaveLength(1);
  });
});

describe('the keys a screen asks for — plan 06, S-84', () => {
  const screen = [
    "const title = t('workspace.welcome.title');",
    "const typo = t('workspace.welcome.titel');",
    'const state = t(`connection.status.${status}`);',
  ].join('\n');

  it('fails a key a screen names that the source catalogue never declared', () => {
    const en = catalogue('en', { 'workspace.welcome.title': 'Welcome' });

    expect(findUndeclared(en.entries, usageInTypeScript(screen).keys)).toEqual([
      {
        kind: 'undeclared',
        key: 'workspace.welcome.titel',
        detail: 'a screen asks for it by name, and no catalogue declares it',
      },
    ]);
  });

  it('does not take a prefix built at runtime for a key', () => {
    const en = catalogue('en', {
      'workspace.welcome.title': 'Welcome',
      'workspace.welcome.titel': 'x',
    });

    expect(findUndeclared(en.entries, usageInTypeScript(screen).keys)).toEqual([]);
  });

  it('reports a key named from many places once, in a stable order', () => {
    expect(
      findUndeclared(new Map(), ['b.c.d', 'a.b.c', 'b.c.d']).map((problem) => problem.key),
    ).toEqual(['a.b.c', 'b.c.d']);
  });
});

describe('the keys the devices screen asks for — plan 17, S-86', () => {
  it('fails a key a component of the screen names that no catalogue declares', () => {
    const component = [
      "const title = t('devices.approve.title', { name });",
      "const typo = t('devices.approve.titel');",
    ].join('\n');
    const en = catalogue('en', { 'devices.approve.title': 'Approve {{name}}?' });

    expect(findUndeclared(en.entries, usageInTypeScript(component).keys)).toEqual([
      {
        kind: 'undeclared',
        key: 'devices.approve.titel',
        detail: 'a screen asks for it by name, and no catalogue declares it',
      },
    ]);
  });
});

describe('the keys the logs screen asks for — plan 18, S-81', () => {
  it('fails a key a component of the screen names that no catalogue declares', () => {
    const component = [
      "const follow = t('diagnostics.logs.follow');",
      "const typo = t('diagnostics.logs.folow');",
    ].join('\n');
    const en = catalogue('en', { 'diagnostics.logs.follow': 'Follow live' });

    expect(findUndeclared(en.entries, usageInTypeScript(component).keys)).toEqual([
      {
        kind: 'undeclared',
        key: 'diagnostics.logs.folow',
        detail: 'a screen asks for it by name, and no catalogue declares it',
      },
    ]);
  });
});

describe('the help of a screen frame — plan 06, S-94', () => {
  const screen = [
    'export function Audit() {',
    '  return (',
    '    <ScreenFrame',
    "      title={t('audit.screen.title')}",
    '      help="audit.help"',
    '      actions={<Button onClick={() => undefined}>go</Button>}',
    '    >',
    '      <Trail />',
    '    </ScreenFrame>',
    '  );',
    '}',
  ].join('\n');

  it('reads the three parts every help panel needs, from the prefix the frame is given', () => {
    expect(screenHelpIn(screen)).toEqual({
      keys: new Set(['audit.help.what', 'audit.help.states', 'audit.help.notRecorded']),
      unreadable: 0,
    });
  });

  it('reads a prefix in single quotes too, and every frame of a source', () => {
    const two = `${screen}\n<ScreenFrame help='rules.help'>x</ScreenFrame>`;

    expect([...screenHelpIn(two).keys]).toEqual(
      expect.arrayContaining(['audit.help.what', 'rules.help.notRecorded']),
    );
  });

  it('counts a frame whose help is not a literal: the check cannot vouch for it', () => {
    expect(screenHelpIn('<ScreenFrame help={prefix} title="x">y</ScreenFrame>')).toEqual({
      keys: new Set(),
      unreadable: 1,
    });
  });

  it('reads the help sheet of a screen with no frame the same way — the workbench, B-34', () => {
    const workbench = '<HelpSheet title={t(\'a.b.c\')} help="workbench.help" shortcuts={s} />';

    expect(screenHelpIn(workbench)).toEqual({
      keys: new Set(['workbench.help.what', 'workbench.help.states', 'workbench.help.notRecorded']),
      unreadable: 0,
    });
  });

  it('counts a help sheet whose help is not a literal', () => {
    expect(screenHelpIn('<HelpSheet help={prefix} />').unreadable).toBe(1);
  });

  it('finds nothing where there is no frame', () => {
    expect(screenHelpIn("const title = t('a.b.c');")).toEqual({ keys: new Set(), unreadable: 0 });
  });

  it('fails a help key the source catalogue lacks — in en, since parity carries it to pt-BR', () => {
    const en = catalogue('en', { 'audit.help.what': 'x', 'audit.help.states': 'y' });

    expect(findMissingHelp(en.entries, screenHelpIn(screen).keys)).toEqual([
      {
        kind: 'help',
        key: 'audit.help.notRecorded',
        detail: 'a screen frame reads it for its help panel, and no catalogue declares it',
      },
    ]);
  });

  it('fails a help key only pt-BR lacks through the parity of the catalogues', () => {
    const en = catalogue('en', { 'audit.help.what': 'x' });
    const ptBR = catalogue('pt-BR', {});

    expect(compareCatalogues([en, ptBR], MUSTACHE)).toEqual([
      { kind: 'missing', key: 'audit.help.what', detail: 'absent from pt-BR' },
    ]);
  });
});

describe('the texts the web and the app both show — plan 10, B-03', () => {
  const locales = [
    { web: 'en', app: 'en' },
    { web: 'pt-BR', app: 'pt' },
  ];
  const verbs = Array.from({ length: 20 }, (_, index) => `verb${String(index)}`);

  /** @param {(verb: string) => string} text */
  function webOf(text) {
    return Object.fromEntries(verbs.map((verb) => [`sessions.workingVerb.${verb}`, text(verb)]));
  }

  /** @param {(verb: string) => string} text */
  function appOf(text) {
    return Object.fromEntries(verbs.map((verb) => [`sessionWorkingVerb${verb}`, text(verb)]));
  }

  const map = Object.fromEntries(
    verbs.map((verb) => [`sessions.workingVerb.${verb}`, `sessionWorkingVerb${verb}`]),
  );

  it('reads the mustache form as the brace form, so a placeholder is not a difference', () => {
    expect(asBraces('Thought for {{seconds}} s')).toBe('Thought for {seconds} s');
    expect(asBraces('Thought for {{ seconds }} s')).toBe('Thought for {seconds} s');
    expect(asBraces('no placeholder')).toBe('no placeholder');
  });

  it('S-04 · the whole map, the same on both ends and in both languages, passes', () => {
    expect(
      compareShared(
        [
          catalogue(
            'en',
            webOf((verb) => `${verb}…`),
          ),
          catalogue(
            'pt-BR',
            webOf((verb) => `${verb}!`),
          ),
        ],
        [
          catalogue(
            'en',
            appOf((verb) => `${verb}…`),
          ),
          catalogue(
            'pt',
            appOf((verb) => `${verb}!`),
          ),
        ],
        map,
        locales,
      ),
    ).toEqual([]);
  });

  it('S-04 · the twentieth verb on the web and missing in the app fails, in each language', () => {
    const app = appOf((verb) => `${verb}…`);
    delete app['sessionWorkingVerbverb19'];

    const problems = compareShared(
      [
        catalogue(
          'en',
          webOf((verb) => `${verb}…`),
        ),
        catalogue(
          'pt-BR',
          webOf((verb) => `${verb}…`),
        ),
      ],
      [catalogue('en', app), catalogue('pt', app)],
      map,
      locales,
    );

    expect(problems).toEqual([
      {
        kind: 'shared',
        key: 'sessions.workingVerb.verb19 ↔ sessionWorkingVerbverb19',
        detail: 'app en has no such key',
      },
      {
        kind: 'shared',
        key: 'sessions.workingVerb.verb19 ↔ sessionWorkingVerbverb19',
        detail: 'app pt has no such key',
      },
    ]);
  });

  it('a key of the map the web lacks fails too', () => {
    const problems = compareShared(
      [catalogue('en', {})],
      [catalogue('en', { thinkingLive: 'Thinking…' })],
      { 'sessions.thinking.live': 'thinkingLive' },
      [{ web: 'en', app: 'en' }],
    );

    expect(problems).toEqual([
      {
        kind: 'shared',
        key: 'sessions.thinking.live ↔ thinkingLive',
        detail: 'web en has no such key',
      },
    ]);
  });

  it('S-03 · a text that differs in pt-BR fails, naming both keys and both texts', () => {
    const problems = compareShared(
      [
        catalogue('en', { 'sessions.thinking.took': 'Thought for {{seconds}} s' }),
        catalogue('pt-BR', { 'sessions.thinking.took': 'Pensou por {{seconds}} s' }),
      ],
      [
        catalogue('en', { thinkingTook: 'Thought for {seconds} s' }),
        catalogue('pt', { thinkingTook: 'Pensou durante {seconds} s' }),
      ],
      { 'sessions.thinking.took': 'thinkingTook' },
      locales,
    );

    expect(problems).toEqual([
      {
        kind: 'shared',
        key: 'sessions.thinking.took ↔ thinkingTook',
        detail: 'pt-BR "Pensou por {{seconds}} s" ≠ pt "Pensou durante {seconds} s"',
      },
    ]);
  });

  it('S-03 · a text that differs in en fails as well, and a locale nobody declared is not read', () => {
    const problems = compareShared(
      [catalogue('en', { 'session.composer.send': 'Send' }), catalogue('fr', {})],
      [catalogue('en', { sessionPromptAction: 'Submit' })],
      { 'session.composer.send': 'sessionPromptAction' },
      [{ web: 'en', app: 'en' }],
    );

    expect(problems.map((problem) => problem.detail)).toEqual(['en "Send" ≠ en "Submit"']);
  });

  it('a language one family does not carry at all fails every pair of the map', () => {
    const problems = compareShared(
      [catalogue('en', { 'sessions.thinking.done': 'Thought' })],
      [catalogue('en', { thinkingDone: 'Thought' })],
      { 'sessions.thinking.done': 'thinkingDone' },
      [{ web: 'de', app: 'de' }],
    );

    expect(problems.map((problem) => problem.detail)).toEqual(['web de has no such key']);
  });
});
