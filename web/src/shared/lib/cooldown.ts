import type { TFunction } from 'i18next';

/**
 * Where an action the server rations stands once it answered — a test notification, a test mail:
 * not sending any more, how it ended, and, when the answer spent the slot, until when the server
 * refuses the next one (epoch ms) and how many seconds that was.
 */
export interface Answered<T> {
  readonly sending: false;
  readonly outcome: T;
  readonly readyAt: number | null;
  readonly wait: number;
}

/** The state after [outcome], with [wait] seconds before the server takes another. */
export function answeredWith<T>(outcome: T, wait: number, now: number = Date.now()): Answered<T> {
  return { sending: false, outcome, readyAt: wait > 0 ? now + wait * 1_000 : null, wait };
}

/** The keys of what the button of a rationed action says. */
export interface CooldownKeys {
  readonly sending: string;
  /** With `{{seconds}}`. */
  readonly wait: string;
  readonly ready: string;
}

/** What the button says: sending, how long to wait, or what it does. */
export function cooldownLabel(
  t: TFunction,
  keys: CooldownKeys,
  sending: boolean,
  wait: number,
): string {
  if (sending) {
    return t(keys.sending);
  }
  return wait > 0 ? t(keys.wait, { seconds: wait }) : t(keys.ready);
}
