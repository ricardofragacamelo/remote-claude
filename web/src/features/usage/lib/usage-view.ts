import type { UsageSearch } from './usage-search';
import type { UsageQuery, UsageRate } from '../types/usage';

/** Where a row of the screen leads — the routes decide how, the screen only asks (B-17). */
export interface UsageNavigation {
  /** The folder's tab of the workbench. */
  openFolder(folder: string): void;

  /** The conversation, read in the panel of its folder's tab. */
  openConversation(folder: string, conversationId: string): void;

  /** The detail of a session, beside the screen (B-19). */
  openSession(sessionId: string): void;

  /** The detail of a conversation, beside the screen (B-19). */
  openConversationDetail(engine: string, conversationId: string): void;
}

/** How the screen moves: to another search, as a step of the back button or in place of this one. */
export type UsageSearchChange = (
  next: UsageSearch,
  options?: { readonly replace?: boolean },
) => void;

/** Everything a tab of the usage screen is given (plan 16, B-05). */
export interface UsageView {
  readonly search: UsageSearch;
  readonly onSearch: UsageSearchChange;

  /** What every read is filtered by — `null` while the zone is unknown or the period is invalid. */
  readonly query: UsageQuery | null;

  /** The manual rate, shown beside a cost as an approximation (D-04). */
  readonly rate: UsageRate | null;

  /** Whether any agent of this installation reports a cost — tokens only, when none does. */
  readonly reportsCost: boolean;
  readonly navigation: UsageNavigation;
}
