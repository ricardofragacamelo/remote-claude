import type { AuditSearch } from './audit-search';
import { periodOf } from './period';

/**
 * The query string of the trail a search asks for — the same search, the same string, so the cache
 * serves a filter applied twice (B-17). The period of a preset is computed once, at `now`.
 */
export function filterQuery(search: AuditSearch, now: Date): URLSearchParams {
  const query = new URLSearchParams();
  const set = (name: string, value: string | undefined): void => {
    if (value !== undefined) {
      query.set(name, value);
    }
  };

  set('sessionId', search.session);
  set('folder', search.folder);
  set('kind', search.kind);
  set('tool', search.tool);
  set('ruleId', search.rule);
  set('decision', search.decision?.join(','));
  set('outcome', search.outcome?.join(','));
  set('q', search.q);
  const period = periodOf(search, now);
  set('from', period.from?.toISOString());
  set('to', period.to?.toISOString());
  return query;
}

/** The query of a page of the timeline: the filters, the types, the sort and the order. */
export function timelineQuery(search: AuditSearch, now: Date): URLSearchParams {
  const query = filterQuery(search, now);
  if (search.types !== undefined && search.types !== 'all') {
    query.set('types', search.types);
  }
  if (search.sort !== undefined && search.sort !== 'moment') {
    query.set('sort', search.sort);
  }
  if (search.order === 'asc') {
    query.set('order', 'asc');
  }
  return query;
}
