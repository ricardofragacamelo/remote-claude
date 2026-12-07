import { RE2JS } from 're2js';

import type { PatternMatcher } from '@domain/workflow';

/**
 * `matches` with the semantics of RE2 (plan 32, D-06): linear time, no backreference, no
 * lookaround — a workflow runs with nobody looking, so a pattern can never hang it. Pure JavaScript,
 * with no native dependency for the distribution (plan 19).
 */
export class Re2PatternMatcher implements PatternMatcher {
  private readonly compiled = new Map<string, RE2JS | null>();

  accepts(pattern: string): boolean {
    return this.compile(pattern) !== null;
  }

  test(pattern: string, text: string): boolean {
    return this.compile(pattern)?.matcher(text).find() ?? false;
  }

  private compile(pattern: string): RE2JS | null {
    if (!this.compiled.has(pattern)) {
      this.compiled.set(pattern, compiled(pattern));
    }
    return this.compiled.get(pattern) ?? null;
  }
}

/** [pattern] compiled, or `null` when RE2 does not take it. */
function compiled(pattern: string): RE2JS | null {
  try {
    return RE2JS.compile(pattern);
  } catch {
    return null;
  }
}
