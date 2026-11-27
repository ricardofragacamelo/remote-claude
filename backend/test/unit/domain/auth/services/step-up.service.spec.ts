import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { STEP_UP_CLOCK_TOLERANCE_MS, isRecentlyAuthenticated } from '@domain/auth';
import type { Principal } from '@domain/auth';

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
