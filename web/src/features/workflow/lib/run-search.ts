import { searchIndex, searchText } from '@/shared/lib/search-text';
import type { RunPlace } from '../components/RunPanel';

/** The search of a run's panel, as the router keeps it (plan 36, S-126). */
export interface RunSearch {
  readonly tab?: string | undefined;
  readonly node?: string | undefined;
  readonly item?: number | undefined;
  /** Back from the editor: the error to resume, and the version saved for it (S-127). */
  readonly resume?: number | undefined;
  readonly version?: number | undefined;
}

/** What `?tab=flow&node=check&item=3` says — anything else in it is left out. */
export function readRunSearch(search: Readonly<Record<string, unknown>>): RunSearch {
  const entries = {
    tab: searchText(search['tab']),
    node: searchText(search['node']),
    item: searchIndex(search['item']),
    resume: searchIndex(search['resume']),
    version: searchIndex(search['version']),
  };
  return Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined));
}

/** The place a run's panel opens at, from its search. */
export function placeOfSearch(search: RunSearch): RunPlace {
  const { resume, version, ...rest } = search;
  const place = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined),
  ) as RunPlace;
  return resume === undefined || version === undefined
    ? place
    : { ...place, resume: { error: resume, version } };
}

/** The search a place of the panel is kept as — never the way back from the editor, used once. */
export function searchOfPlace(place: RunPlace): RunSearch {
  return Object.fromEntries(
    Object.entries({ tab: place.tab, node: place.node, item: place.item }).filter(
      ([, value]) => value !== undefined,
    ),
  );
}
