import { describe, expect, it } from 'vitest';

import { StepUpRequiredError, UserId } from '@domain/auth';
import type { Principal } from '@domain/auth';
import {
  TerminalDimensionsInvalidError,
  TerminalDisabledError,
  TerminalLimitReachedError,
  TerminalWebOnlyError,
  TERMINAL_STEP_UP_MESSAGE_KEY,
  assertTerminalCanOpen,
  assertValidTerminalDimensions,
  assertWithinTerminalLimits,
} from '@domain/terminal';

const NOW = new Date('2026-11-20T12:00:00.000Z');
const WEB_CLIENT_ID = 'remote-claude-web';
const WINDOW_MS = 5 * 60_000;

function principal(overrides: Partial<Principal> = {}): Principal {
  return {
    userId: UserId.create('auth|owner'),
    clientId: WEB_CLIENT_ID,
    installId: null,
    authTime: NOW,
    ...overrides,
  };
}

describe('assertTerminalCanOpen — plan 12, B-06', () => {
  it('accepts a web principal, enabled, recently authenticated', () => {
    expect(() =>
      assertTerminalCanOpen(true, principal(), WEB_CLIENT_ID, NOW, WINDOW_MS),
    ).not.toThrow();
  });

  it('refuses first on the interruptor, even when origin and step-up would also fail — S-40', () => {
    expect(() =>
      assertTerminalCanOpen(
        false,
        principal({ installId: 'device-1', authTime: null }),
        WEB_CLIENT_ID,
        NOW,
        WINDOW_MS,
      ),
    ).toThrow(TerminalDisabledError);
  });

  it('refuses on origin before step-up, when the interruptor is open — S-40', () => {
    expect(() =>
      assertTerminalCanOpen(
        true,
        principal({ installId: 'device-1', authTime: null }),
        WEB_CLIENT_ID,
        NOW,
        WINDOW_MS,
      ),
    ).toThrow(TerminalWebOnlyError);
  });

  it('refuses on step-up last, once the interruptor and origin both pass — S-40', () => {
    expect(() =>
      assertTerminalCanOpen(true, principal({ authTime: null }), WEB_CLIENT_ID, NOW, WINDOW_MS),
    ).toThrow(StepUpRequiredError);
  });

  // Plan 17, S-139: the error moved to `auth` and is shared; the terminal still says its own words,
  // with its own window.
  it("refuses with the terminal's key and the terminal's window — plan 17, S-139", () => {
    expect(() =>
      assertTerminalCanOpen(true, principal({ authTime: null }), WEB_CLIENT_ID, NOW, WINDOW_MS),
    ).toThrow(
      expect.objectContaining({
        code: 'STEP_UP_REQUIRED',
        messageKey: 'terminal.error.stepUpRequired',
        maxAgeSeconds: Math.floor(WINDOW_MS / 1_000),
      }) as Error,
    );
    expect(TERMINAL_STEP_UP_MESSAGE_KEY).toBe('terminal.error.stepUpRequired');
  });
});

describe('assertWithinTerminalLimits — plan 12, D-06', () => {
  it('accepts the last terminal a user is allowed — S-38', () => {
    expect(() =>
      assertWithinTerminalLimits({ ofCaller: 4, total: 4 }, { maxPerUser: 5, maxConcurrent: 20 }),
    ).not.toThrow();
  });

  it('refuses the next one past the per-user ceiling, naming the limit — S-38', () => {
    expect.assertions(2);
    try {
      assertWithinTerminalLimits({ ofCaller: 5, total: 5 }, { maxPerUser: 5, maxConcurrent: 20 });
    } catch (error) {
      expect(error).toBeInstanceOf(TerminalLimitReachedError);
      expect((error as TerminalLimitReachedError).limit).toBe(5);
    }
  });

  it("another person's open terminals never count against my own ceiling — S-39", () => {
    // ofCaller stays low even though the installation as a whole is near its own ceiling.
    expect(() =>
      assertWithinTerminalLimits({ ofCaller: 1, total: 19 }, { maxPerUser: 5, maxConcurrent: 20 }),
    ).not.toThrow();
  });

  it('refuses past the installation-wide ceiling, which counts everyone — S-39', () => {
    expect(() =>
      assertWithinTerminalLimits({ ofCaller: 1, total: 20 }, { maxPerUser: 5, maxConcurrent: 20 }),
    ).toThrow(TerminalLimitReachedError);
  });
});

describe('assertValidTerminalDimensions — plan 12, S-26', () => {
  it('accepts the ceiling exactly: 500 columns, 200 rows', () => {
    expect(() => assertValidTerminalDimensions(500, 200)).not.toThrow();
  });

  it('refuses one column past the ceiling', () => {
    expect(() => assertValidTerminalDimensions(501, 24)).toThrow(TerminalDimensionsInvalidError);
  });

  it('refuses one row past the ceiling', () => {
    expect(() => assertValidTerminalDimensions(80, 201)).toThrow(TerminalDimensionsInvalidError);
  });
});
