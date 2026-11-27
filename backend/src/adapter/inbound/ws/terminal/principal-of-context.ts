import type { ZodType } from 'zod';

import type { TerminalConnection } from '@application/terminal';
import type { Principal } from '@domain/auth';
import { payloadOf } from '../frame-payload';
import type { WsCommandContext } from '../ws-command';

/** The caller, as the terminal policy guards need it — the connection's own claims. */
export function principalOf(context: WsCommandContext): Principal {
  return {
    userId: context.userId,
    clientId: context.clientId,
    installId: context.installId,
    authTime: context.authTime,
  };
}

/**
 * The socket, as the terminal's trail records it (D-03): its id, the kind of client — `app` when the
 * handshake named an installation, `web` otherwise — and the peer address of the TCP connection.
 */
export function connectionOf(context: WsCommandContext): TerminalConnection {
  return {
    connectionId: context.connectionId,
    clientKind: context.installId === null ? 'web' : 'app',
    address: context.remoteAddress,
  };
}

/**
 * The command, validated, with who asks and from which socket — what opening and reattaching both
 * start from.
 */
export function commandAndCaller<T>(
  context: WsCommandContext,
  schema: ZodType<T>,
): { readonly command: T; readonly principal: Principal; readonly connection: TerminalConnection } {
  return {
    command: payloadOf(context.frame, schema),
    principal: principalOf(context),
    connection: connectionOf(context),
  };
}
