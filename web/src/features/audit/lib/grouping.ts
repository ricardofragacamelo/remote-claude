import type { AuditGroup } from './audit-search';
import type { TimelineItem } from './timeline';

/** One group of the list: its key, what its header names, and its items, in the list's order. */
export interface ItemGroup {
  readonly key: string;
  /** What the header says — the folder, the kind, the session or the turn; `null` for "none". */
  readonly name: string | null;
  readonly items: readonly TimelineItem[];
}

/** The key and the name of an item in a grouping — the facts of the account in a group of their own. */
function keyOf(item: TimelineItem, group: AuditGroup): { key: string; name: string | null } {
  if (item.type === 'event') {
    return { key: 'events', name: null };
  }
  const invocation = item.invocation;
  switch (group) {
    case 'session':
      return { key: `s ${invocation.sessionId}`, name: invocation.sessionId };
    case 'turn':
      return {
        key: `t ${invocation.sessionId} ${invocation.promptId ?? '—'}`,
        name: invocation.promptId,
      };
    case 'folder':
      return { key: `f ${invocation.folder ?? '—'}`, name: invocation.folder };
    default:
      return { key: `k ${invocation.kind}`, name: invocation.kind };
  }
}

/**
 * The items grouped, in the order the list brought them: a group is where its first item was, and an
 * item of a page that came later joins the group it belongs to — a group that crosses pages is one
 * header, never a second (S-81).
 */
export function groupItems(items: readonly TimelineItem[], group: AuditGroup): ItemGroup[] {
  if (group === 'none') {
    return [{ key: 'all', name: null, items }];
  }

  const groups = new Map<string, { key: string; name: string | null; items: TimelineItem[] }>();
  for (const item of items) {
    const { key, name } = keyOf(item, group);
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, { key, name, items: [item] });
    } else {
      existing.items.push(item);
    }
  }
  return [...groups.values()];
}
