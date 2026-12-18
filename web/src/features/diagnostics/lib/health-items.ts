import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';
import type { EngineHealthExtension } from './engine-health';
import type { HealthCategory, HealthItem, HealthItemStatus } from '../types/health';

/**
 * Each check of the core: its title and its part of the help, named in full — literals, for the
 * orphan check of the catalogues (plan 18, B-31).
 */
export const CORE_CHECKS: Readonly<Record<string, readonly [title: string, help: string]>> = {
  process: ['diagnostics.checkTitle.process', 'diagnostics.checkHelp.process'],
  database: ['diagnostics.checkTitle.database', 'diagnostics.checkHelp.database'],
  migrations: ['diagnostics.checkTitle.migrations', 'diagnostics.checkHelp.migrations'],
  allowlist: ['diagnostics.checkTitle.allowlist', 'diagnostics.checkHelp.allowlist'],
  identity: ['diagnostics.checkTitle.identity', 'diagnostics.checkHelp.identity'],
  sessions: ['diagnostics.checkTitle.sessions', 'diagnostics.checkHelp.sessions'],
  gateway: ['diagnostics.checkTitle.gateway', 'diagnostics.checkHelp.gateway'],
  push: ['diagnostics.checkTitle.push', 'diagnostics.checkHelp.push'],
  mail: ['diagnostics.checkTitle.mail', 'diagnostics.checkHelp.mail'],
  logBuffer: ['diagnostics.checkTitle.logBuffer', 'diagnostics.checkHelp.logBuffer'],
  logLevel: ['diagnostics.checkTitle.logLevel', 'diagnostics.checkHelp.logLevel'],
  disk: ['diagnostics.checkTitle.disk', 'diagnostics.checkHelp.disk'],
  audit: ['diagnostics.checkTitle.audit', 'diagnostics.checkHelp.audit'],
  watchers: ['diagnostics.checkTitle.watchers', 'diagnostics.checkHelp.watchers'],
  terminals: ['diagnostics.checkTitle.terminals', 'diagnostics.checkHelp.terminals'],
  workflows: ['diagnostics.checkTitle.workflows', 'diagnostics.checkHelp.workflows'],
  engine: ['diagnostics.checkTitle.engine', 'diagnostics.checkHelp.engine'],
};

/** How each status is said, named in full. */
export const STATUS_KEYS: Readonly<Record<HealthItemStatus, string>> = {
  ok: 'diagnostics.health.statusOk',
  warn: 'diagnostics.health.statusWarn',
  fail: 'diagnostics.health.statusFail',
  timeout: 'diagnostics.health.statusTimeout',
  skipped: 'diagnostics.health.statusSkipped',
  unknown: 'diagnostics.health.statusUnknown',
};

/** How each category is named; an engine's group is named by the engine. */
export const CATEGORY_KEYS: Readonly<Record<Exclude<HealthCategory, 'engine'>, string>> = {
  server: 'diagnostics.health.categoryServer',
  database: 'diagnostics.health.categoryDatabase',
  access: 'diagnostics.health.categoryAccess',
  mobile: 'diagnostics.health.categoryMobile',
  resources: 'diagnostics.health.categoryResources',
};

/** The part of the core a check is: `engine` for each engine's own item, its id otherwise. */
function coreIdOf(item: HealthItem): string {
  return item.id.startsWith('engine:') ? 'engine' : item.id;
}

/**
 * What a check is called (plan 18, B-29): the core's own title, the engine's item by the engine's
 * name, a check only one engine has by the title its extension registered — and, for a check this
 * build does not know, its id.
 */
export function titleOf(
  t: TFunction,
  item: HealthItem,
  extensions: readonly EngineHealthExtension[],
): string {
  const agent = item.engine?.displayName ?? '';
  const core = CORE_CHECKS[coreIdOf(item)];
  if (core !== undefined) {
    return t(core[0], { agent });
  }

  const own = extensions.find((extension) => extension.titles?.[item.id] !== undefined);
  const key = own?.titles?.[item.id];
  return key === undefined ? t('diagnostics.checkTitle.unknown', { id: item.id }) : t(key);
}

/** The anchor of a check's part of the help — what its "learn more" opens. */
export function helpAnchorOf(item: HealthItem): string | null {
  const id = coreIdOf(item);
  return CORE_CHECKS[id] === undefined ? null : `health-${id}`;
}

/** The parts of the help besides the three fixed ones that are not one per check. */
const GENERAL: readonly (readonly [string, string, string])[] = [
  ['health-public', 'diagnostics.help.publicHeading', 'diagnostics.help.publicBody'],
  ['health-operator', 'diagnostics.help.operatorHeading', 'diagnostics.help.operatorBody'],
  ['health-report', 'diagnostics.help.reportHeading', 'diagnostics.help.reportBody'],
  ['health-browser', 'diagnostics.help.browserHeading', 'diagnostics.help.browserBody'],
  ['health-doctor', 'diagnostics.help.doctorHeading', 'diagnostics.help.doctorBody'],
];

/**
 * The help of the health screen (plan 18, B-31, S-116): one part per check — what it measures, why it
 * matters, what each state means and what to do —, then the difference with the public `GET /health`,
 * what somebody who does not operate is not shown, the report, this browser, and `pnpm doctor`; and
 * whatever an engine's extension adds (the probe that spends quota).
 */
export function healthScreenHelp(
  t: TFunction,
  extensions: readonly EngineHealthExtension[],
): HelpExtra[] {
  const checks = Object.entries(CORE_CHECKS).map(([id, [title, body]]) => ({
    id: `health-${id}`,
    heading: t(title, { agent: t('diagnostics.help.anyAgent') }),
    body: t(body),
  }));
  const general = GENERAL.map(([id, heading, body]) => ({
    id,
    heading: t(heading),
    body: t(body),
  }));
  const engines = extensions.flatMap((extension) =>
    extension.help === undefined ? [] : [extension.help(t)],
  );

  return [...checks, ...general, ...engines];
}
