import type {
  AuditEventFact,
  AuditInvocation,
  AuditTimelinePagePayload,
} from '@remote-claude/contracts';

/** One item of the list, as the screen reads it: an invocation, or a fact of the account. */
export type TimelineItem =
  | { readonly type: 'invocation'; readonly invocation: AuditInvocation }
  | { readonly type: 'event'; readonly event: AuditEventFact };

/** The items of a page, each with what its type says — an item that says neither is dropped. */
export function itemsOf(page: AuditTimelinePagePayload): TimelineItem[] {
  return page.items.flatMap((item): TimelineItem[] => {
    if (item.type === 'invocation' && item.invocation !== undefined) {
      return [{ type: 'invocation', invocation: item.invocation }];
    }
    if (item.type === 'event' && item.event !== undefined) {
      return [{ type: 'event', event: item.event }];
    }
    return [];
  });
}

/** The key of an item in the list — what keeps a row when the pages are read again. */
export function itemKey(item: TimelineItem): string {
  return item.type === 'invocation' ? `i ${item.invocation.id}` : `e ${item.event.id}`;
}
