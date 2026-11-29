import { fetchFileFacts } from '../services/file-facts.service';
import type { FileFact } from '../types/file-facts';
import { useAccountFacts } from './useAccountFacts';
import type { AccountFacts } from './useAccountFacts';

/** The keys of the facts in the cache. */
export const fileFactKeys = { all: ['audit', 'fileFacts'] as const };

/** The facts about files, a page at a time, and the four states of the first page. */
export type FileFacts = AccountFacts<FileFact>;

/** What the person did to their files — newest first, paged by cursor, held in the cache (S-197). */
export function useFileFacts(): FileFacts {
  return useAccountFacts(fileFactKeys.all, fetchFileFacts);
}
