import { vi } from 'vitest';
import type { MockInstance } from 'vitest';

import type {
  Setting,
  SettingsView,
} from '@/features/installation-settings/types/installation-settings';
import { api } from '@/shared/api/api';
import type { RequestOptions } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';

/** One variable as `GET /installation-settings` answers it — the defaults of a runtime one, unset. */
export function aSetting(overrides: Partial<Setting> = {}): Setting {
  return {
    key: 'RC_WORKFLOW_MAX_COST_USD',
    id: 'workflowMaxCostUsd',
    group: 'workflows',
    engine: null,
    apply: 'runtime',
    fileReason: null,
    secret: false,
    kind: 'text',
    min: null,
    max: null,
    options: [],
    codeDefault: null,
    commandLineValue: null,
    environmentValue: null,
    storedValue: null,
    effectiveValue: null,
    secretSet: null,
    source: 'default',
    shadowedBy: null,
    pending: false,
    rejectedAtBoot: null,
    revision: '0',
    updatedAt: null,
    updatedBy: null,
    ...overrides,
  };
}

/** A list of the given variables, in groups named by their own, in order of first appearance. */
export function aView(
  settings: readonly Setting[],
  overrides: Partial<Omit<SettingsView, 'settings'>> = {},
): SettingsView {
  const groups = [...new Set(settings.map((setting) => setting.group))].map((id) => ({
    id,
    engine: settings.find((setting) => setting.group === id)?.engine ?? null,
  }));
  return {
    canEdit: true,
    tableIgnored: false,
    pendingRestart: settings.filter((setting) => setting.pending).length,
    groups,
    settings,
    ...overrides,
  };
}

/** The variables the screen specs read: one of each kind, class, source and state. */
export const COST = aSetting({
  storedValue: '5',
  effectiveValue: '5',
  environmentValue: '10',
  source: 'database',
  revision: '3',
  updatedAt: '2026-12-17T10:00:00.000Z',
  updatedBy: 'auth|42',
});
export const TIMEOUT = aSetting({
  key: 'RC_WORKFLOW_MAX_TIMEOUT',
  id: 'workflowMaxTimeout',
  environmentValue: '48h',
  effectiveValue: '48h',
  source: 'environment',
});
export const SESSIONS = aSetting({
  key: 'RC_SESSION_MAX_CONCURRENT',
  id: 'sessionMaxConcurrent',
  group: 'sessions',
  kind: 'number',
  min: '1',
  max: '50',
  codeDefault: '10',
  environmentValue: '8',
  effectiveValue: '8',
  source: 'environment',
});
export const LOG_LEVEL = aSetting({
  key: 'LOG_LEVEL',
  id: 'logLevel',
  group: 'logsAndDiagnostics',
  kind: 'option',
  options: ['trace', 'debug', 'info', 'warn', 'error', 'fatal'],
  codeDefault: 'info',
  effectiveValue: 'info',
  source: 'default',
});
export const AUDIENCE = aSetting({
  key: 'OIDC_AUDIENCE',
  id: 'oidcAudience',
  group: 'openidConnect',
  apply: 'restart',
  environmentValue: 'remote-claude',
  storedValue: 'other-audience',
  effectiveValue: 'remote-claude',
  source: 'environment',
  pending: true,
  revision: '2',
});
export const DATABASE_URL = aSetting({
  key: 'DATABASE_URL',
  id: 'databaseUrl',
  group: 'postgresql',
  apply: 'file',
  fileReason: 'database',
  secret: true,
  secretSet: true,
  environmentValue: 'set',
  effectiveValue: 'set',
  source: 'environment',
});
export const POSTGRES_PASSWORD = aSetting({
  key: 'RC_POSTGRES_PASSWORD',
  id: 'postgresPassword',
  group: 'postgresql',
  apply: 'file',
  fileReason: 'stack',
  secret: true,
  secretSet: false,
  environmentValue: 'empty',
  effectiveValue: 'empty',
  source: 'environment',
});
export const OPERATORS = aSetting({
  key: 'RC_OPERATOR_SUBS',
  id: 'operatorSubs',
  group: 'permission',
  apply: 'file',
  fileReason: 'authority',
  environmentValue: 'auth|1',
  effectiveValue: 'auth|1',
  source: 'environment',
});
export const REMINDER = aSetting({
  key: 'RC_PERMISSION_RULE_REMINDER_INTERVAL_MS',
  id: 'permissionRuleReminderIntervalMs',
  group: 'permission',
  apply: 'file',
  fileReason: 'unread',
  codeDefault: '3600000',
  source: 'default',
});
export const RULE_MAX = aSetting({
  key: 'RC_PERMISSION_RULE_MAX_LIFETIME_MS',
  id: 'permissionRuleMaxLifetimeMs',
  group: 'permission',
  apply: 'runtime',
  storedValue: '1',
  environmentValue: '86400000',
  effectiveValue: '86400000',
  source: 'environment',
  rejectedAtBoot: 'invalid',
  revision: '4',
});
export const PERMISSION_TIMEOUT = aSetting({
  key: 'RC_PERMISSION_TIMEOUT_MS',
  id: 'permissionTimeoutMs',
  group: 'permission',
  commandLineValue: '60000',
  storedValue: '30000',
  effectiveValue: '60000',
  environmentValue: '120000',
  source: 'commandLine',
  shadowedBy: 'commandLine',
  revision: '1',
});

/** The list the screen specs start from, for an operator. */
export function theView(overrides: Partial<Omit<SettingsView, 'settings'>> = {}): SettingsView {
  return aView(
    [
      COST,
      TIMEOUT,
      SESSIONS,
      AUDIENCE,
      LOG_LEVEL,
      DATABASE_URL,
      POSTGRES_PASSWORD,
      OPERATORS,
      REMINDER,
      RULE_MAX,
      PERMISSION_TIMEOUT,
    ],
    overrides,
  );
}

/** A refusal as `api.ts` hands it over. */
export function refusal(
  code: string,
  messageKey: string,
  params: Record<string, unknown> = {},
): AppError {
  return new AppError(code, messageKey, 'trace-1', params);
}

/** What a fake route answers: a value, a refusal, or a promise the test holds. */
export type Answer<T> = T | AppError | (() => Promise<T>);

function settle<T>(answer: Answer<T>): Promise<T> {
  if (answer instanceof AppError) return Promise.reject(answer);
  if (typeof answer === 'function') return (answer as () => Promise<T>)();
  return Promise.resolve(answer);
}

/** A promise the test resolves when it wants — a request held in flight. */
export function deferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** One change the screen asked for. */
export interface AskedChange {
  readonly method: 'PUT' | 'DELETE';
  readonly key: string;
  readonly value: string | undefined;
  readonly ifMatch: string | undefined;
}

export interface SettingsServer {
  /** The list as the server has it now — what the next `GET` answers. */
  view: SettingsView;
  readonly request: MockInstance<ApiRequest>;
  /** The `PUT`s and `DELETE`s, in order. */
  changes(): AskedChange[];
  /** How many times the list was read. */
  reads(): number;
  /** Replaces one variable of the list — another person's change, seen at the next read. */
  replace(setting: Setting): void;
}

type ApiRequest = (path: string, options?: RequestOptions) => Promise<unknown>;

export interface SettingsRoutes {
  get?: () => Answer<SettingsView>;
  put?: (key: string, value: string, server: SettingsServer) => Answer<Setting> | undefined;
  remove?: (key: string, server: SettingsServer) => Answer<Setting> | undefined;
}

/** What a stored value makes of a variable, as the backend does it. */
export function stored(setting: Setting, value: string): Setting {
  const runtime = setting.apply === 'runtime';
  return {
    ...setting,
    storedValue: value,
    effectiveValue: runtime ? value : setting.effectiveValue,
    source: runtime ? 'database' : setting.source,
    pending: !runtime && value !== setting.effectiveValue,
    rejectedAtBoot: null,
    revision: String(Number(setting.revision) + 1),
  };
}

/** What restoring makes of a variable: back to the command line, the environment, the default. */
export function restored(setting: Setting): Setting {
  const back = setting.commandLineValue ?? setting.environmentValue;
  return {
    ...setting,
    storedValue: null,
    effectiveValue: back ?? setting.codeDefault,
    source:
      setting.commandLineValue !== null
        ? 'commandLine'
        : setting.environmentValue !== null
          ? 'environment'
          : 'default',
    shadowedBy: null,
    pending: false,
    rejectedAtBoot: null,
    revision: '0',
  };
}

/**
 * Stands the backend's `/installation-settings` in for the one HTTP client: the list read from
 * `view`, a `PUT` stored and a `DELETE` restored as the backend does — unless the test answers them
 * itself. Every other request never answers.
 */
export function fakeInstallationSettingsApi(
  initial: SettingsView,
  routes: SettingsRoutes = {},
): SettingsServer {
  const asked: AskedChange[] = [];
  let reads = 0;

  const server: SettingsServer = {
    view: initial,
    request: undefined as unknown as MockInstance<ApiRequest>,
    changes: () => [...asked],
    reads: () => reads,
    replace: (setting) => {
      const settings = server.view.settings.map((each) =>
        each.key === setting.key ? setting : each,
      );
      server.view = {
        ...server.view,
        settings,
        pendingRestart: settings.filter((each) => each.pending).length,
      };
    },
  };

  const apply = (answer: Answer<Setting>): Promise<Setting> =>
    settle(answer).then((setting) => {
      server.replace(setting);
      return setting;
    });

  /** What one asked change reads in a request: the key, the method, the value, the revision. */
  const changeOf = (path: string, options: RequestOptions): AskedChange | null => {
    const match = /^\/installation-settings\/(.+)$/.exec(path);
    if (match === null) return null;
    return {
      method: options.method === 'DELETE' ? 'DELETE' : 'PUT',
      key: decodeURIComponent(match[1] ?? ''),
      value: (options.body as { value?: string } | undefined)?.value,
      ifMatch: options.headers?.['If-Match'],
    };
  };

  /** A change answered as the test said, else as the backend does. */
  const answer = (change: AskedChange): Promise<Setting> => {
    const current = server.view.settings.find((setting) => setting.key === change.key);
    if (current === undefined) {
      return Promise.reject(
        refusal('INSTALLATION_SETTING_NOT_FOUND', 'installationSettings.error.notFound'),
      );
    }
    const value = change.value ?? '';
    return change.method === 'DELETE'
      ? apply(routes.remove?.(change.key, server) ?? restored(current))
      : apply(routes.put?.(change.key, value, server) ?? stored(current, value));
  };

  const request = vi.spyOn(api, 'request').mockImplementation(((
    path: string,
    options: RequestOptions = {},
  ) => {
    if (path === '/installation-settings') {
      reads += 1;
      return routes.get === undefined ? Promise.resolve(server.view) : settle(routes.get());
    }
    const change = changeOf(path, options);
    if (change === null) return new Promise(() => undefined);
    asked.push(change);
    return answer(change);
  }) as never);

  Object.assign(server, { request });
  return server;
}

/** What the browser was handed to save: the texts, their types and their names. */
export function savedFiles(): { texts: Promise<string>[]; types: string[]; names: string[] } {
  const saved = { texts: [] as Promise<string>[], types: [] as string[], names: [] as string[] };
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: (blob: Blob) => {
      saved.texts.push(blob.text());
      saved.types.push(blob.type);
      return 'blob:env';
    },
    revokeObjectURL: () => undefined,
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.names.push(this.download);
  });
  return saved;
}
