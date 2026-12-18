import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

import { ConfigurationError } from '@remote-claude/config';
import { UserId } from '@domain/auth';
import { loadWorkspaceAllowlist } from '@infra/config/workspace-allowlist';
import type { AllowlistFileSystem } from '@infra/config/workspace-allowlist';

const FILE = '/etc/remote-claude/workspaces.yaml';

const VALID = `
# Why this root is here.
roots:
  - path: /srv/projects
    label: Projects
    users:
      - auth|owner
`;

/** A filesystem that answers exactly what a test says, and nothing it did not say. */
function fakeFs(
  text: string,
  directories: readonly string[] = ['/srv/projects'],
  links: Readonly<Record<string, string>> = {},
): AllowlistFileSystem {
  return {
    read: (file) => {
      if (file !== FILE) {
        throw new Error('ENOENT');
      }
      return text;
    },
    realDirectory: (path) => {
      const real = links[path] ?? path;
      return directories.includes(real) ? real : null;
    },
  };
}

/** The problems a load reported, or a failure if it did not report any. */
function problemsOf(load: () => unknown): readonly string[] {
  try {
    load();
  } catch (error) {
    return (error as ConfigurationError).problems;
  }

  throw new Error('the load was expected to fail and did not');
}

describe('loadWorkspaceAllowlist', () => {
  it('reads a root, its label and its users', () => {
    const [workspace] = loadWorkspaceAllowlist(FILE, fakeFs(VALID), parseYaml).workspaces;

    expect(workspace?.root.value).toBe('/srv/projects');
    expect(workspace?.label).toBe('Projects');
    expect(workspace?.allows(UserId.create('auth|owner'))).toBe(true);
  });

  it('accepts the comments the file exists to carry', () => {
    // The reason this configuration is a file and not an environment variable — D-02.
    expect(loadWorkspaceAllowlist(FILE, fakeFs(VALID), parseYaml).workspaces).toHaveLength(1);
  });

  it('reads every root, not only the first', () => {
    const text = `
roots:
  - { path: /srv/projects, label: A, users: [auth|owner] }
  - { path: /srv/other, label: B, users: [auth|other] }
`;

    const loaded = loadWorkspaceAllowlist(
      FILE,
      fakeFs(text, ['/srv/projects', '/srv/other']),
      parseYaml,
    ).workspaces;

    expect(loaded.map((workspace) => workspace.label)).toEqual(['A', 'B']);
  });

  it('is off — an empty list, nothing more — when the file declares no marketplaces at all', () => {
    // Absent is off (D-15, B-47): no line to maintain for an installation that never wants it.
    expect(loadWorkspaceAllowlist(FILE, fakeFs(VALID), parseYaml).marketplaces).toEqual([]);
  });

  it('reads a declared marketplace, by name and git source — S-202', () => {
    const text = `
roots:
  - path: /srv/projects
    label: Projects
    users:
      - auth|owner
marketplaces:
  - name: acme
    source:
      type: git
      url: https://example.invalid/acme/marketplace.git
`;

    const { marketplaces } = loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml);

    expect(marketplaces).toEqual([
      {
        name: 'acme',
        source: { type: 'git', url: 'https://example.invalid/acme/marketplace.git' },
      },
    ]);
  });

  it('refuses a marketplace section that does not match the schema — S-202', () => {
    const text = `${VALID}\nmarketplaces:\n  - name: acme\n`;

    expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))[0]).toContain(
      'marketplaces[0]',
    );
  });

  it('refuses a marketplace of a source type other than git — S-204', () => {
    const text = `${VALID}\nmarketplaces:\n  - name: acme\n    source: { type: http, url: https://example.invalid }\n`;

    expect(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml)).toThrow(ConfigurationError);
  });

  it('refuses a marketplace name declared twice', () => {
    const text = `${VALID}\nmarketplaces:\n  - name: acme\n    source: { type: git, url: https://example.invalid/a.git }\n  - name: acme\n    source: { type: git, url: https://example.invalid/b.git }\n`;

    expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))[0]).toContain(
      'declared more than once',
    );
  });

  describe('what stops the process from starting — S-18', () => {
    it('refuses an allowlist with no roots at all', () => {
      // A backend up with an open or empty allowlist is worse than a backend that is down: down
      // is visible.
      expect(() => loadWorkspaceAllowlist(FILE, fakeFs('roots: []'), parseYaml)).toThrow(
        ConfigurationError,
      );
    });

    it('refuses a file with no `roots` key', () => {
      expect(() => loadWorkspaceAllowlist(FILE, fakeFs('other: 1'), parseYaml)).toThrow(
        ConfigurationError,
      );
    });

    it('refuses a relative root, instead of resolving it into something absolute', () => {
      const text = 'roots:\n  - { path: projects, label: A, users: [auth|owner] }\n';

      expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))[0]).toContain(
        'must be absolute',
      );
    });

    it('refuses a root that does not exist on disk', () => {
      const text = 'roots:\n  - { path: /srv/gone, label: A, users: [auth|owner] }\n';

      expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))[0]).toContain(
        'not an existing directory',
      );
    });

    it('refuses a root that exists and is a file', () => {
      const text = 'roots:\n  - { path: /srv/projects/readme.md, label: A, users: [auth|owner] }\n';

      expect(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml)).toThrow(
        ConfigurationError,
      );
    });

    it('refuses a root nobody is allowed to use', () => {
      const text = 'roots:\n  - { path: /srv/projects, label: A, users: [] }\n';

      expect(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml)).toThrow(
        ConfigurationError,
      );
    });

    it('refuses a root without a label', () => {
      const text = 'roots:\n  - { path: /srv/projects, users: [auth|owner] }\n';

      expect(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml)).toThrow(
        ConfigurationError,
      );
    });

    it('refuses a file it cannot read, without quoting the system error', () => {
      const problems = problemsOf(() =>
        loadWorkspaceAllowlist('/nowhere.yaml', fakeFs(VALID), parseYaml),
      );

      // Never the underlying message: it carries absolute server paths, and on some systems the
      // surrounding directory listing.
      expect(problems).toEqual(['/nowhere.yaml: the workspace allowlist cannot be read']);
    });

    it('refuses a file that is not a YAML document', () => {
      const problems = problemsOf(() =>
        loadWorkspaceAllowlist(FILE, fakeFs('roots: [\n  - unterminated'), parseYaml),
      );

      expect(problems[0]).toContain('not a valid YAML document');
    });

    it('names the file and the entry, so the message is actionable', () => {
      const text = 'roots:\n  - { path: projects, label: A, users: [auth|owner] }\n';

      expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))[0]).toContain(
        `${FILE}: roots[0].path`,
      );
    });

    it('reports every bad root at once, not one boot attempt per mistake', () => {
      const text = `
roots:
  - { path: relative, label: A, users: [auth|owner] }
  - { path: /srv/gone, label: B, users: [auth|owner] }
`;

      expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))).toHaveLength(
        2,
      );
    });

    it('reports every schema problem at once as well', () => {
      const text = 'roots:\n  - { path: /srv/projects }\n';

      expect(
        problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml)).length,
      ).toBeGreaterThan(1);
    });
  });

  describe('the `terminal` section — plan 12, D-08', () => {
    it('is off for everyone when the file declares no `terminal` section at all — S-01', () => {
      expect(loadWorkspaceAllowlist(FILE, fakeFs(VALID), parseYaml).terminalUsers.size).toBe(0);
    });

    it('is open only to the subjects it names — S-02', () => {
      const text = `${VALID}\nterminal:\n  users:\n    - auth|owner\n`;

      const { terminalUsers } = loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml);

      expect(terminalUsers.has('auth|owner')).toBe(true);
      expect(terminalUsers.has('auth|someone-else')).toBe(false);
    });

    it('treats `users: []` as valid and equivalent to off — S-05', () => {
      const text = `${VALID}\nterminal:\n  users: []\n`;

      expect(loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml).terminalUsers.size).toBe(0);
    });

    it('refuses a `terminal` section whose `users` is not a list — S-04', () => {
      const text = `${VALID}\nterminal:\n  users: auth|owner\n`;

      expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))[0]).toContain(
        'terminal.users',
      );
    });

    it('refuses a `terminal` section with an empty subject — S-04', () => {
      const text = `${VALID}\nterminal:\n  users:\n    - ''\n`;

      expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))[0]).toContain(
        'terminal.users',
      );
    });

    it('refuses a `terminal` section with an unknown key — S-04', () => {
      const text = `${VALID}\nterminal:\n  users: []\n  enabled: true\n`;

      expect(problemsOf(() => loadWorkspaceAllowlist(FILE, fakeFs(text), parseYaml))[0]).toContain(
        'terminal',
      );
    });
  });

  it('stores the resolved root, so a root that is itself a symlink still contains things', () => {
    // Resolving only the candidate and not the root would make such a root contain nothing: every
    // comparison would be a resolved path against an unresolved one.
    const text = 'roots:\n  - { path: /srv/link, label: A, users: [auth|owner] }\n';
    const fs = fakeFs(text, ['/data/projects'], { '/srv/link': '/data/projects' });

    expect(loadWorkspaceAllowlist(FILE, fs, parseYaml).workspaces[0]?.root.value).toBe(
      '/data/projects',
    );
  });
});

describe('the `webhooks` section — plan 37, B-08', () => {
  const ENTRY = [
    'webhooks:',
    '  - label: CI',
    '    origin: https://ci.example.com',
    '    pathPrefix: /hooks/',
    '    users: [auth|owner]',
    '    headers:',
    '      X-Source: remote-claude',
    '      Authorization: { file: ./.secrets/ci-token }',
    '  - label: Local',
    '    origin: http://127.0.0.1:8080',
    '    pathPrefix: /',
    '    users: []',
  ].join('\n');

  const load = (section: string) =>
    loadWorkspaceAllowlist(FILE, fakeFs(`${VALID}\n${section}\n`), parseYaml);

  it('reads a whole entry: label, origin, prefix, users, a literal and a file header — S-41', () => {
    const [ci, local] = load(ENTRY).webhooks;

    expect(ci).toMatchObject({
      label: 'CI',
      origin: 'https://ci.example.com',
      pathPrefix: '/hooks/',
    });
    expect([...(ci?.users ?? [])]).toEqual(['auth|owner']);
    expect([...(ci?.headers ?? [])]).toEqual([
      ['X-Source', { kind: 'literal', value: 'remote-claude' }],
      // Relative to the folder of the allowlist, never to where the backend started (D-41).
      ['Authorization', { kind: 'file', file: '/etc/remote-claude/.secrets/ci-token' }],
    ]);
    // `users: []` is nobody, and a loopback `http` origin is accepted (D-10).
    expect(local?.users.size).toBe(0);
    expect(local?.headers.size).toBe(0);
  });

  it('refuses an entry with `private`, which D-10 took out, as an unknown key — S-41', () => {
    const problems = problemsOf(() => load(`${ENTRY}\n    private: true`));

    expect(problems).toEqual([expect.stringContaining('webhooks[1]')]);
    expect(problems[0]).toContain('private');
  });

  it.each([
    ['http off loopback', 'origin: http://ci.example.com', 'webhooks[0].origin'],
    ['an origin with a path', 'origin: https://ci.example.com/hooks', 'webhooks[0].origin'],
    ['an origin that is no address', 'origin: ci.example.com', 'webhooks[0].origin'],
    ['another scheme', 'origin: ftp://ci.example.com', 'webhooks[0].origin'],
    ['a relative prefix', 'pathPrefix: hooks/', 'webhooks[0].pathPrefix'],
    ['a prefix with ..', 'pathPrefix: /hooks/../admin', 'webhooks[0].pathPrefix'],
    ['a prefix with %', 'pathPrefix: /hooks/%2e', 'webhooks[0].pathPrefix'],
    ['a file header with no path', 'headers: { Authorization: { file: "" } }', 'webhooks[0]'],
    ['a header the backend sets', 'headers: { Idempotency-Key: x }', 'webhooks[0].headers'],
    ['a header named twice', 'headers: { X-A: a, x-a: b }', 'webhooks[0].headers'],
    ['a header value with a line', 'headers: { X-A: "a\\nb" }', 'webhooks[0].headers'],
    ['a header name that is not one', 'headers: { "X A": a }', 'webhooks[0].headers'],
  ])('refuses the whole file for %s, saying where — S-42', (_, line, where) => {
    const key = line.slice(0, line.indexOf(':'));
    const lines = [
      '    origin: https://ci.example.com',
      '    pathPrefix: /hooks/',
      '    users: [auth|owner]',
    ].filter((each) => !each.trimStart().startsWith(`${key}:`));
    const section = ['webhooks:', '  - label: CI', ...lines, `    ${line}`].join('\n');

    const problems = problemsOf(() => load(section));

    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]).toContain(where);
  });

  it('refuses an entry with no `users` — the typo it almost always is (D-37) — S-42', () => {
    const section =
      'webhooks:\n  - { label: CI, origin: "https://ci.example.com", pathPrefix: /hooks/ }';

    expect(problemsOf(() => load(section))[0]).toContain('webhooks[0].users');
  });

  it('refuses more than twenty headers — S-42', () => {
    const headers = Array.from({ length: 21 }, (_, index) => `X-H${String(index)}: v`).join(', ');
    const section = `webhooks:\n  - { label: CI, origin: "https://ci.example.com", pathPrefix: /, users: [], headers: { ${headers} } }`;

    expect(problemsOf(() => load(section))[0]).toContain('at most 20 headers');
  });

  it('reads no section as no webhook, and the rest of the file still holds — S-43', () => {
    const loaded = loadWorkspaceAllowlist(FILE, fakeFs(VALID), parseYaml);

    expect(loaded.webhooks).toEqual([]);
    expect(loaded.workspaces).toHaveLength(1);
  });
});
