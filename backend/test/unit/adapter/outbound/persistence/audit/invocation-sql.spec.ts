import { describe, expect, it } from 'vitest';

import { likePattern } from '@adapter/outbound/persistence/audit/invocation-sql';

/** The search is literal — plan 14, S-66. */
describe('likePattern', () => {
  it.each([
    ['rm -rf', '%rm -rf%'],
    ['100%', '%100\\%%'],
    ['a_b', '%a\\_b%'],
    ['C:\\temp', '%C:\\\\temp%'],
    ['"quoted"', '%"quoted"%'],
  ])('%j matches itself — %j', (term, pattern) => {
    expect(likePattern(term)).toBe(pattern);
  });
});
