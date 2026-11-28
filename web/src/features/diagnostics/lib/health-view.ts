import type { HealthCategory, HealthGroup, HealthItem, HealthItemStatus } from '../types/health';

/** How bad each status is — the worst first when the screen orders the items. */
const SEVERITY: Readonly<Record<HealthItemStatus, number>> = {
  fail: 0,
  timeout: 1,
  warn: 2,
  unknown: 3,
  skipped: 4,
  ok: 5,
};

/** The order of the groups on the screen; the engines come where `engine` is. */
const CATEGORY_ORDER: readonly HealthCategory[] = [
  'server',
  'database',
  'engine',
  'access',
  'mobile',
  'resources',
];

/** A status that asks something of somebody — what the summary counts as a problem. */
export function isProblem(status: HealthItemStatus): boolean {
  return status === 'fail' || status === 'timeout' || status === 'warn';
}

/** How many items of a report ask something of somebody. */
export function problemsOf(items: readonly HealthItem[]): number {
  return items.filter((item) => isProblem(item.status)).length;
}

/** The items problems first, the worst first, and the rest in the order the backend gave. */
export function problemsFirst(items: readonly HealthItem[]): HealthItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => SEVERITY[a.item.status] - SEVERITY[b.item.status] || a.index - b.index)
    .map(({ item }) => item);
}

/** The group an item belongs to: its category, or its engine for an engine's. */
function groupIdOf(item: HealthItem): string {
  return item.category === 'engine' ? `engine:${item.engine?.id ?? ''}` : item.category;
}

/** The name an engine group shows: the one `GET /engines` says, then the item's own, then the id. */
function engineOf(item: HealthItem, names: ReadonlyMap<string, string>): HealthGroup['engine'] {
  if (item.category !== 'engine') {
    return null;
  }

  const id = item.engine?.id ?? '';
  return { id, displayName: names.get(id) ?? item.engine?.displayName ?? id };
}

/**
 * The report as the screen draws it (plan 18, B-29, S-110): one group per category — Server,
 * Database, one per engine, Access, Phone, Resources —, the groups with a problem first, and in each
 * group the problems first.
 *
 * @param names each engine's name as `GET /engines` says it — the item's own when it is not there
 */
export function groupsOf(
  items: readonly HealthItem[],
  names: ReadonlyMap<string, string> = new Map(),
): HealthGroup[] {
  const groups = new Map<string, HealthGroup & { items: HealthItem[] }>();

  for (const item of items) {
    const id = groupIdOf(item);
    const group = groups.get(id) ?? {
      id,
      category: item.category,
      engine: engineOf(item, names),
      items: [],
    };
    group.items.push(item);
    groups.set(id, group);
  }

  return [...groups.values()]
    .map((group) => ({ ...group, items: problemsFirst(group.items) }))
    .sort(
      (a, b) =>
        Number(problemsOf(b.items) > 0) - Number(problemsOf(a.items) > 0) ||
        CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category),
    );
}

/** A report with the items of a run of only some checks put in place of the old ones. */
export function mergedItems(
  items: readonly HealthItem[],
  fresh: readonly HealthItem[],
): HealthItem[] {
  const byId = new Map(fresh.map((item) => [item.id, item]));
  const merged = items.map((item) => byId.get(item.id) ?? item);
  const known = new Set(items.map((item) => item.id));

  return [...merged, ...fresh.filter((item) => !known.has(item.id))];
}

/** The worst status of some items — `ok` when none asks anything. */
export function worstOf(items: readonly HealthItem[]): 'ok' | 'warn' | 'fail' {
  if (items.some((item) => item.status === 'fail' || item.status === 'timeout')) return 'fail';
  return items.some((item) => item.status === 'warn') ? 'warn' : 'ok';
}
