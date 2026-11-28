import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  ENGINE_HEALTH_REASONS,
  HEALTH_REASONS,
  healthReasonText,
  isHealthReason,
} from '@domain/diagnostics';
import type { HealthReason } from '@domain/diagnostics';

/** The reasons of the "Motivos de check" section of doc 04 — written before the code (B-06). */
function documentedReasons(): string[] {
  const doc = readFileSync(
    path.join(import.meta.dirname, '../../../../../docs/architecture/shared/04-errors-and-http.md'),
    'utf8',
  );

  return [...doc.matchAll(/^\| `(HEALTH_[A-Z_]+)` \|/gm)].map((row) => row[1] ?? '');
}

const REASONS = Object.keys(HEALTH_REASONS) as HealthReason[];

/** Plan 18, B-06 — what a check found wrong, and how the client says it (S-02). */
describe('the reasons of a check of the health', () => {
  it('is exactly the catalogue doc 04 declares, in the same order', () => {
    expect(REASONS).toEqual(documentedReasons());
  });

  it.each(REASONS)('gives %s a key of the diagnostics namespace to be said by', (reason) => {
    expect(healthReasonText(reason).messageKey).toMatch(/^diagnostics\.reason\.[a-z]\w+$/);
  });

  it.each(
    REASONS.filter((reason) => !(ENGINE_HEALTH_REASONS as readonly string[]).includes(reason)),
  )('gives the core’s %s a key of what to do, too', (reason) => {
    expect(healthReasonText(reason).fixKey).toMatch(/^diagnostics\.fix\.[a-z]\w+$/);
  });

  // How to install or sign in to one agent is that engine's extension's text (D-17).
  it.each(ENGINE_HEALTH_REASONS)('leaves the fix of %s to the engine’s extension', (reason) => {
    expect(healthReasonText(reason)).not.toHaveProperty('fixKey');
  });

  it('knows a reason of the catalogue, and nothing else', () => {
    expect(isHealthReason('HEALTH_LOG_LEVEL_ELEVATED')).toBe(true);
    expect(isHealthReason('HEALTH_CLAUDE_CLI_MISSING')).toBe(false);
    expect(isHealthReason('toString')).toBe(false);
  });

  it('is never an HTTP status — no reason names a code of the error catalogue', () => {
    for (const reason of REASONS) {
      expect(reason.startsWith('HEALTH_')).toBe(true);
    }
  });
});
