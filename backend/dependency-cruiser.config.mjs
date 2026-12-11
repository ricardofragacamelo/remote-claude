/**
 * What a package resolves to, not what it is called.
 *
 * `dependency-cruiser` matches `to.path` against the **resolved** path of a dependency, so a rule
 * written against the bare package name silently matches nothing — a gate that is switched on and
 * inspects nothing. Under pnpm the real path ends in `node_modules/<name>/`, which is what this
 * matches, and `test/unit/architecture/dependency-rule.spec.ts` proves each rule still fires.
 */
const FRAMEWORK = 'node_modules/(@nestjs/|drizzle-orm/|@anthropic-ai/|pg/|ws/|express/)';

/**
 * The Dependency Rule, as a machine check.
 *
 * Every structural rule in the architecture documents has a verifier, or it is folklore that
 * erodes in the first busy week — docs/architecture/shared/09-code-quality.md. A violation here
 * breaks the build; it is not a warning.
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
export default {
  forbidden: [
    {
      name: 'domain-is-pure',
      comment:
        'src/domain/ is plain TypeScript. A framework import here is the first crack: an entity ' +
        'that knows Nest cannot be tested without Nest, and a rule that imports an ORM has ' +
        'stopped being a rule. See docs/architecture/backend/01-clean-architecture.md.',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { dependencyTypes: ['npm'], path: FRAMEWORK },
    },
    {
      name: 'application-is-framework-free',
      comment:
        'A use case is constructed with `new` and plain interfaces. A decorator here means the ' +
        'unit test needs a container, which is exactly what this layer exists to avoid.',
      severity: 'error',
      from: { path: '^src/application/' },
      to: { dependencyTypes: ['npm'], path: FRAMEWORK },
    },
    {
      name: 'no-outward-dependency',
      comment:
        'The dependency always points inwards: domain ← application ← adapter ← infrastructure.',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { path: '^src/(application|adapter|infrastructure|shared)/' },
    },
    {
      name: 'no-outward-dependency-application',
      comment: 'application/ declares ports; it never reaches for the adapter that implements one.',
      severity: 'error',
      from: { path: '^src/application/' },
      to: { path: '^src/(adapter|infrastructure|shared)/' },
    },
    {
      name: 'no-cross-domain-internals',
      comment:
        'One domain reaches another through its barrel only. A deep path welds the two together ' +
        'and makes the public surface of a domain impossible to change.',
      severity: 'error',
      from: { path: '^src/(domain|application)/([^/]+)/' },
      to: {
        path: '^src/(?:domain|application)/[^/]+/',
        // Its own inside is fine, and so is anybody's barrel — that is what a barrel is for.
        pathNot: '(^src/$1/$2/)|(/index\\.ts$)',
      },
    },
    {
      name: 'sdk-is-isolated',
      comment:
        'The Agent SDK lives behind one adapter. The rule exists before the code it protects, ' +
        'on purpose: added afterwards it would be born already violated.',
      severity: 'error',
      from: { pathNot: '^src/adapter/outbound/engines/claude/' },
      to: { dependencyTypes: ['npm'], path: 'node_modules/@anthropic-ai/' },
    },
    {
      name: 'engine-extension-is-isolated',
      comment:
        'What only one coding agent has lives in `engines/<engine>/` of its layer, and the core ' +
        'never imports it: the composition in `infrastructure/modules/engines/` is the one place ' +
        'that knows an extension, and wires it into the registries of the core. An import from the ' +
        'core is the core learning an engine — ADR-025, docs/architecture/shared/12-engines.md.',
      severity: 'error',
      from: { pathNot: '/engines/' },
      to: { path: '^src/.+/engines/[^/]+/' },
    },
    {
      name: 'engines-do-not-know-each-other',
      comment:
        'An engine extension depends on the core alone, never on another extension: adding or ' +
        'removing an engine touches its folders and the composition, and nothing else — ADR-025.',
      severity: 'error',
      from: { path: '/engines/([^/]+)/' },
      to: { path: '/engines/[^/]+/', pathNot: '/engines/$1/' },
    },
    {
      name: 'adapters-do-not-know-each-other',
      comment:
        'No other adapter reaches into the adapter of an engine: what it needs from the engine comes ' +
        'through a port of the core, or the next engine has to be wired into that adapter too. It ' +
        'holds with no exception since plan 28, F5 (B-34): the versions are asked of the registry ' +
        'of engines, and the loop is released through a port — ADR-025, plan 28 D-19.',
      severity: 'error',
      from: { path: '^src/adapter/', pathNot: '^src/adapter/outbound/engines/' },
      to: { path: '^src/adapter/outbound/engines/[^/]+/' },
    },
    {
      name: 'transcript-reads-through-the-sdk',
      comment:
        'The history is read by `listSessions`, `getSessionInfo` and `getSessionMessages` of the ' +
        'Agent SDK, and never by a parser of ours: the JSONL is internal to Claude Code, shared ' +
        'with the editor and changes format without notice, so a parser of our own breaks on the ' +
        'next SDK release without a word. Nothing in the transcript slice may reach for the ' +
        'filesystem. See docs/architecture/backend/03-modules.md#transcript.',
      severity: 'error',
      from: {
        path: '^src/(domain/transcript/|application/transcript/|adapter/inbound/http/transcript/|adapter/outbound/transcript/|adapter/outbound/engines/claude/transcript)',
      },
      to: {
        dependencyTypes: ['core'],
        path: '^(node:)?(fs|fs/promises|readline|readline/promises)$',
      },
    },
    {
      name: 'transcript-is-never-persisted',
      comment:
        "No message of a transcript is copied into PostgreSQL. The conversation is Claude's file, " +
        'shared with the editor; a copy of it here is a second source of truth that diverges the ' +
        'first time either is written, and a store of every conversation of the machine that ' +
        'nobody released. What the database keeps is provenance — that we opened a conversation — ' +
        'and never what it said. Persistence may name a conversation (`@domain/transcript` for its ' +
        'id) but may not reach what reads one: the transcript use cases and store, the adapters ' +
        'over the SDK, or the message type. See docs/architecture/backend/05-persistence.md and ' +
        'S-28 of plan 04.',
      severity: 'error',
      from: { path: '^src/(adapter/outbound/persistence/|infrastructure/database/)' },
      to: {
        path: '^src/(application/transcript/|adapter/outbound/transcript/|adapter/outbound/engines/claude/transcript|domain/transcript/value-objects/transcript-message)',
      },
    },
    {
      name: 'audit-readers-stay-in-the-query',
      comment:
        'The trail is write-only to every module that writes to it: everybody writes, nobody reads ' +
        'from inside the flow. The reader of the trail as invocations is wired by `AuditQueryModule` ' +
        'alone — a module that writes and could read would be a session deciding by what the trail ' +
        'says. See docs/architecture/backend/03-modules.md#audit and plan 14, S-71.',
      severity: 'error',
      from: {
        pathNot:
          '^src/(infrastructure/modules/audit-query\\.module\\.ts|adapter/outbound/persistence/audit/)',
      },
      to: {
        path: '^src/adapter/outbound/persistence/audit/drizzle-audit-invocation\\.reader\\.ts$',
      },
    },
    {
      name: 'no-line-reader',
      comment:
        'Reading a file line by line is how a JSONL parser begins, and nothing in this backend ' +
        'has another reason to. The transcript is read by the SDK — see the rule above.',
      severity: 'error',
      from: {},
      to: { dependencyTypes: ['core'], path: '^(node:)?(readline|readline/promises)$' },
    },
    {
      name: 'identity-is-isolated',
      comment:
        'Everything that knows what OIDC is lives in one folder — which is what makes changing ' +
        'identity provider a change of configuration. See docs/architecture/shared/08-authentication.md. ' +
        'The push adapter is the one other place allowed to reach for `jose`, and for something ' +
        'that is not identity at all: it signs the assertion its own provider exchanges for an ' +
        'access token. The rule is about OIDC knowledge spreading, not about a crypto primitive, ' +
        'and `openid-client` and `oidc-client` stay out of there.',
      severity: 'error',
      from: { pathNot: '^src/adapter/outbound/(identity|push)/' },
      to: { dependencyTypes: ['npm'], path: 'node_modules/(jose|openid-client|oidc-client)/' },
    },
    {
      name: 'push-does-not-learn-oidc',
      comment:
        'The exception above is for one library and one reason. A push adapter that imported an ' +
        'OIDC client would be identity knowledge in a second folder, which is what the rule it ' +
        'is excepted from exists to prevent.',
      severity: 'error',
      from: { path: '^src/adapter/outbound/push/' },
      to: { dependencyTypes: ['npm'], path: 'node_modules/(openid-client|oidc-client)/' },
    },
    {
      name: 'files-never-reaches-session',
      comment:
        'The `files` module talks to `workspace` through a port and to `audit` by writing, and to ' +
        '`session` and `transcript` not at all: what Claude wrote reaches it as ' +
        '`session.fileStateRecorded` on the internal bus. An import here would draw the arrow ' +
        'files → session that the catalogue leaves out, and close a cycle through `workspace`. See ' +
        'docs/architecture/backend/03-modules.md#files and plan 07, D-01 and S-08.',
      severity: 'error',
      from: {
        path: '^src/(domain/files|application/files|adapter/inbound/http/files|adapter/inbound/ws/files|adapter/outbound/files|adapter/outbound/filesystem/(node-folder-disk|folder-|atomic-file|chokidar-folder))',
      },
      to: { path: '^src/(domain|application)/(session|transcript)/' },
    },
    {
      name: 'settings-never-reach-session',
      comment:
        'The settings of the engines — the core `agent-settings` and `mcp`, and every engine ' +
        'extension above its outbound adapter (`domain/engines/*`, `application/engines/*`, ' +
        '`adapter/inbound/http/engines/*`) — are asked by `session` through a port `session` ' +
        'declares, and reach the live sessions through the registry module, `workspace` through ' +
        'ports of their own: the outbound adapters that implement those ports are the whole of the ' +
        'coupling. An import of the application of `session` here would close the cycle session → ' +
        'settings → session; the pure types of its domain (a model, a mode) are not a module. ' +
        'See docs/architecture/backend/03-modules.md#agent-settings and plan 28, B-36.',
      severity: 'error',
      from: {
        path: '^src/(domain/(agent-settings|mcp|engines)/|application/(agent-settings|mcp|engines)/|adapter/inbound/http/(agent-settings/|engines/[^/]+/))',
      },
      to: { path: '^src/application/session/' },
    },
    {
      name: 'usage-never-reaches-session',
      comment:
        'The arrow is session → usage: a session hands the finished turn over and asks whether a ' +
        'prompt may enter, through the ports `session` declares (`UsageRecorder`, `TurnAdmission`), ' +
        'implemented by an outbound adapter outside `usage`. `usage` importing `session` back — ' +
        'even through its barrel — would close the cycle the boundaries forbid. See ' +
        'docs/architecture/backend/03-modules.md#usage and plan 16, B-01, S-01.',
      severity: 'error',
      from: {
        path: '^src/(domain/usage/|application/usage/|adapter/inbound/http/usage/|adapter/outbound/persistence/usage/)',
      },
      to: { path: '^src/(domain|application)/session/' },
    },
    {
      name: 'nobody-reaches-decision',
      comment:
        'The decision box is of the core, and the arrow points into it: whoever opens a decision ' +
        'calls `OpenDecisionUseCase` from its own composition, and the answer goes back on the bus. ' +
        'No other domain or use case imports `decision` — not `permission`, whose pending requests ' +
        'the box projects through a port it declares, and not `notification`, which hears of a ' +
        'decision on the bus. See docs/architecture/backend/03-modules.md#decision and plan 31, D-01.',
      severity: 'error',
      from: { path: '^src/(domain|application)/', pathNot: '^src/(domain|application)/decision/' },
      to: { path: '^src/(domain|application)/decision/' },
    },
    {
      name: 'decision-reads-permission-by-port',
      comment:
        'The box reads the pending permission requests through the `PendingPermissions` port it ' +
        'declares, implemented by an adapter of its own — never by the registry itself, so its use ' +
        'cases are tested without the permission module (plan 31, B-07).',
      severity: 'error',
      from: { path: '^src/(domain|application)/decision/' },
      to: { path: '^src/(domain|application)/permission/' },
    },
    {
      name: 'nobody-reaches-workflow',
      comment:
        'The workflow listens to the bus and calls the other modules by ports of its own; no other ' +
        'domain or use case imports it — not `session`, which publishes facts, and not `permission`, ' +
        'which reads the policy of a session as data of the session (ADR-027, plan 32). See ' +
        'docs/architecture/backend/03-modules.md#workflow.',
      severity: 'error',
      from: { path: '^src/(domain|application)/', pathNot: '^src/(domain|application)/workflow/' },
      to: { path: '^src/(domain|application)/workflow/' },
    },
    {
      name: 'workflow-reaches-others-by-port',
      comment:
        'The workflow calls `session`, `permission`, `decision`, `notification`, `audit`, ' +
        '`workspace` and `files` through ports it declares in `application/workflow/ports/`, ' +
        'implemented by adapters of its own (plan 32, proposal §8.1): its use cases are tested ' +
        'without any of them, and none of their changes reaches its domain.',
      severity: 'error',
      from: { path: '^src/(domain|application)/workflow/' },
      to: {
        path: '^src/(domain|application)/(session|permission|decision|notification|audit|workspace|files|transcript|usage)/',
      },
    },
    {
      name: 'child-process-is-isolated',
      comment:
        '`node:child_process` runs a program that is not the Claude Agent SDK, with input the ' +
        'user typed — pattern, glob, path, replacement text, or a plugin’s own git remote. Two ' +
        'places own the discipline of ADR-016 (argv as an array, `shell: false`, an absolute or ' +
        'resolved binary, explicit env, a deadline): `shared/process/` for the short-lived, ' +
        'read-only CLI call (`execFileText`, plan 13 — an engine’s `--version`, `git`), and ' +
        '`adapter/outbound/process/` for the long-running, streamed subprocess the search engine ' +
        'needs (plan 11, SIGTERM then SIGKILL, a byte cap, killed on abort). A second import point ' +
        'anywhere else is a second place to get either wrong.',
      severity: 'error',
      from: { pathNot: '^src/(adapter/outbound/process|shared/process)/' },
      to: { dependencyTypes: ['core'], path: '^(node:)?child_process$' },
    },
    {
      name: 'git-runs-by-its-port',
      comment:
        'A run commits, branches and reverts only through the `GitPort` of the workflow (plan 34, ' +
        'B-19, S-110) — which has no `push`. The short-lived subprocess helper runs `git` in its ' +
        'adapter and in the engine extension that fetches marketplaces, and nowhere else.',
      severity: 'error',
      from: {
        pathNot:
          '^src/(adapter/outbound/(git|engines/claude)|infrastructure/config|shared/process)/',
      },
      to: { path: '^src/shared/process/exec-file-text' },
    },
    {
      name: 'node-pty-is-isolated',
      comment:
        '`node-pty` opens a real pseudo-terminal — a shell outside `canUseTool`, the allowlist ' +
        'and the per-command trail (ADR-017, plan 12). One adapter owns that boundary so the ' +
        'rest of the backend never touches a PTY file descriptor directly, and so the native ' +
        'module is loaded dynamically, only when the terminal is enabled for somebody (D-04) — ' +
        'see docs/architecture/backend/03-modules.md#terminal.',
      severity: 'error',
      from: { pathNot: '^src/adapter/outbound/terminal/' },
      to: { dependencyTypes: ['npm'], path: 'node_modules/node-pty/' },
    },
    {
      name: 'xterm-headless-is-isolated',
      comment:
        '`@xterm/headless` reconstructs the screen a reattach needs (D-07, plan 12) — one ' +
        'adapter owns it, the same reasoning as `node-pty-is-isolated`: the rest of the backend ' +
        'reaches it through `TerminalMirrorPort`, never the library directly.',
      severity: 'error',
      from: { pathNot: '^src/adapter/outbound/terminal/' },
      to: {
        dependencyTypes: ['npm'],
        path: 'node_modules/@xterm/(headless|addon-serialize)/',
      },
    },
    {
      name: 'no-test-in-src',
      comment: 'Tests mirror the source from test/; they never sit beside it.',
      severity: 'error',
      from: {},
      to: { path: '^src/.+\\.(spec|test)\\.ts$' },
    },
    {
      name: 'no-test-engine-in-production',
      comment:
        'The test engine of plan 28, B-43 (`backend/test/fakes/engine/`) is a real, honest second ' +
        '`AgentEnginePort` built only so the port contract suite and the web/app e2e of B-44…B-45 ' +
        'have a second engine to run against — it must never be reachable from a production build ' +
        '(S-121). This is the structural half of that guarantee: `lint:arch` cruises `src`, and this ' +
        'rule fails it the moment anything there imports the fake, however indirectly. The other ' +
        'half is that nothing under `src/infrastructure/modules/engines/` ever does — see ' +
        '`docs/architecture/backend/07-testing.md`.',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^test/fakes/engine/' },
    },
    {
      name: 'no-circular',
      comment: 'A cycle is a module that cannot be built, tested or reasoned about on its own.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      comment: 'A module nothing imports is either dead or wired in a way nobody can see.',
      severity: 'error',
      from: { orphan: true, pathNot: '^src/main\\.ts$' },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require'] },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
