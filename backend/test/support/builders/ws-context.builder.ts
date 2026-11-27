import type { Envelope } from '@remote-claude/contracts';

import type { WsCommandContext } from '@adapter/inbound/ws/ws-command';
import { UserId } from '@domain/auth';
import type { Replay } from '@infra/websocket/event-buffer';
import type { EventDraft } from '@infra/websocket/session-hub';

/** What a test wants to see or to steer, with everything else defaulted. */
export interface WsContextOptions {
  readonly frame: Envelope;
  readonly userId?: UserId;
  readonly connectionId?: string;
  readonly locale?: string;

  /** The installation behind the socket. Absent is a browser, which is the common case. */
  readonly installId?: string | null;
  readonly remoteAddress?: string | null;

  /** The token's `azp` claim. Defaults to the web client, which is the common case. */
  readonly clientId?: string | null;

  /** The token's `auth_time` claim. Defaults to now, which counts as freshly authenticated. */
  readonly authTime?: Date | null;

  /** Locales the handler set on this connection, in order. */
  readonly locales?: string[];

  /** Sessions this connection subscribed to, in order, appended as the handler attaches. */
  readonly attached?: string[];

  /** Sessions this connection unsubscribed from, in order. */
  readonly detached?: string[];

  /** Sessions this connection is taken to be watching. Defaults to whatever it attached to. */
  readonly watching?: readonly string[];

  readonly replay?: (sessionId: string, resumeFromSeq: number | null) => Replay;
  readonly publish?: (sessionId: string, event: EventDraft) => void;
}

/** `undefined` means "default"; an explicit `null` is a value the test chose, kept as `null`. */
function orDefault<T>(value: T | null | undefined, fallback: T): T | null {
  return value === undefined ? fallback : value;
}

/**
 * The context a gateway handler is called with.
 *
 * One builder rather than the same object literal in every handler spec: a member added to
 * `WsCommandContext` would otherwise be a compile error in as many files as there are handlers,
 * and each of them would grow its own slightly different stub.
 */
export function aWsContext(options: WsContextOptions): WsCommandContext {
  const attached = options.attached ?? [];
  const detached = options.detached ?? [];
  const locales = options.locales ?? [];

  return {
    connectionId: options.connectionId ?? 'c1',
    userId: options.userId ?? UserId.create('auth|owner'),
    installId: options.installId ?? null,
    remoteAddress: orDefault(options.remoteAddress, '127.0.0.1'),
    clientId: orDefault(options.clientId, 'remote-claude-web'),
    authTime: orDefault(options.authTime, new Date()),
    locale: options.locale ?? 'en',
    setLocale: (locale) => locales.push(locale),
    frame: options.frame,
    attach: (sessionId) => attached.push(sessionId),
    detach: (sessionId) => detached.push(sessionId),
    isAttached: (sessionId) => (options.watching ?? attached).includes(sessionId),
    replay: options.replay ?? (() => ({ events: [], oldestAvailableSeq: 0, gap: false })),
    publish: options.publish ?? (() => undefined),
  };
}
