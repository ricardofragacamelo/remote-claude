import type { Principal } from '../value-objects/principal.value-object';

/**
 * Clock skew tolerated between us and the provider, for `auth_time` as for `exp`/`nbf`
 * (plan 12, D-02) — the same 60s the access token's own validation already tolerates
 * (see `OidcTokenVerifier`, docs/architecture/shared/08-authentication.md#validação-no-backend).
 * Domain code never imports the adapter that defines the other copy, so the number is repeated
 * here, not shared — the two are kept equal by the normative doc, not by an import.
 */
export const STEP_UP_CLOCK_TOLERANCE_MS = 60_000;

/**
 * Whether `principal` proved their identity recently enough to open or reattach a terminal
 * (plan 12, D-02) — step-up guards **opening** and **reattaching**, never the life of a shell
 * already running (S-24).
 *
 * Fails closed: a token with no `auth_time` claim is never treated as recent, whatever `windowMs`
 * is — the alternative, treating "no claim" as "no information, let it pass", is exactly the gap a
 * stolen token from before this feature existed would walk through.
 *
 * @param principal the caller, carrying the token's `auth_time` claim if it has one
 * @param now the instant to measure against — passed in, so a test never races the clock
 * @param windowMs how long ago is still "recent"; validated with a floor and a ceiling at boot
 *   (`RC_TERMINAL_STEP_UP_WINDOW_MS`), never trusted un-bounded here
 */
export function isRecentlyAuthenticated(
  principal: Principal,
  now: Date,
  windowMs: number,
): boolean {
  if (principal.authTime === null) {
    return false;
  }

  const elapsedMs = now.getTime() - principal.authTime.getTime();

  // `auth_time` in the future is clock skew, up to the tolerance — beyond it, it is not a
  // trustworthy claim and the request is refused the same as a claim that is simply too old.
  if (elapsedMs < -STEP_UP_CLOCK_TOLERANCE_MS) {
    return false;
  }

  return elapsedMs <= windowMs;
}
