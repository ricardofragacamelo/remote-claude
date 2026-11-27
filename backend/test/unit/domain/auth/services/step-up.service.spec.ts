import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import {
  assertRecentlyAuthenticated,
  isRecentlyAuthenticated,
  STEP_UP_CLOCK_TOLERANCE_MS,
  StepUpRequiredError,
} from '@domain/auth';
import type { Principal } from '@domain/auth';
import { httpStatusFor } from '@shared/errors/error-catalogue';

const NOW = new Date('2026-11-20T12:00:00.000Z');
const WINDOW_MS = 5 * 60_000;

function principal(authTime: Date | null): Principal {
  return { userId: UserId.create('auth|owner'), clientId: null, installId: null, authTime };
}

describe('isRecentlyAuthenticated — plan 12, D-02', () => {
  it('accepts a principal authenticated well inside the window — S-15', () => {
    const authTime = new Date(NOW.getTime() - 60_000);

    expect(isRecentlyAuthenticated(principal(authTime), NOW, WINDOW_MS)).toBe(true);
  });

  it('accepts exactly at the edge of the window, and refuses a second past it — S-16', () => {
    const atTheEdge = new Date(NOW.getTime() - WINDOW_MS);
    const pastTheEdge = new Date(NOW.getTime() - WINDOW_MS - 1_000);

    expect(isRecentlyAuthenticated(principal(atTheEdge), NOW, WINDOW_MS)).toBe(true);
    expect(isRecentlyAuthenticated(principal(pastTheEdge), NOW, WINDOW_MS)).toBe(false);
  });

  it('refuses a principal with no `auth_time` claim at all — fails closed — S-17', () => {
    expect(isRecentlyAuthenticated(principal(null), NOW, WINDOW_MS)).toBe(false);
  });

  it('tolerates `auth_time` in the future within clock skew, refuses beyond it — S-18', () => {
    const withinSkew = new Date(NOW.getTime() + STEP_UP_CLOCK_TOLERANCE_MS);
    const beyondSkew = new Date(NOW.getTime() + STEP_UP_CLOCK_TOLERANCE_MS + 1_000);

    expect(isRecentlyAuthenticated(principal(withinSkew), NOW, WINDOW_MS)).toBe(true);
    expect(isRecentlyAuthenticated(principal(beyondSkew), NOW, WINDOW_MS)).toBe(false);
  });
});

// Plan 17, B-33: the same check, refusing with the error every entry point answers.
describe('assertRecentlyAuthenticated — plan 17, D-12', () => {
  const KEY = 'devices.error.stepUpRequired';

  /** What refusing threw, for a test that reads its code, key and parameters. */
  function refusal(authTime: Date | null): StepUpRequiredError {
    try {
      assertRecentlyAuthenticated({ authTime }, NOW, WINDOW_MS, KEY);
    } catch (error) {
      return error as StepUpRequiredError;
    }

    throw new Error('the check let the caller through');
  }

  // S-136
  it('passes exactly at the edge of the window — S-136', () => {
    expect(() =>
      assertRecentlyAuthenticated(
        { authTime: new Date(NOW.getTime() - WINDOW_MS) },
        NOW,
        WINDOW_MS,
        KEY,
      ),
    ).not.toThrow();
  });

  // S-136
  it('refuses a second past the edge, and the future beyond the tolerance — S-136', () => {
    expect(refusal(new Date(NOW.getTime() - WINDOW_MS - 1_000))).toBeInstanceOf(
      StepUpRequiredError,
    );
    expect(refusal(new Date(NOW.getTime() + STEP_UP_CLOCK_TOLERANCE_MS + 1_000))).toBeInstanceOf(
      StepUpRequiredError,
    );
  });

  // S-135
  it('refuses a token without the claim — fails closed — S-135', () => {
    expect(refusal(null)).toBeInstanceOf(StepUpRequiredError);
  });

  // S-134
  it('answers STEP_UP_REQUIRED, 401, with the window in whole seconds and the key it was given — S-134', () => {
    const error = refusal(null);

    expect(error.code).toBe('STEP_UP_REQUIRED');
    expect(error.messageKey).toBe(KEY);
    expect(error.params).toEqual({ maxAgeSeconds: 300 });
    expect(error.maxAgeSeconds).toBe(300);
    expect(httpStatusFor(error.code)).toBe(401);
  });

  it('rounds a window that is not whole seconds down', () => {
    expect(() => assertRecentlyAuthenticated({ authTime: null }, NOW, 90_500, KEY)).toThrow(
      expect.objectContaining({ maxAgeSeconds: 90 }) as Error,
    );
  });
});
