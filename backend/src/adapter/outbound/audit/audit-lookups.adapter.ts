import { Inject, Injectable } from '@nestjs/common';

import type {
  ConversationTitleLookup,
  DeviceNameLookup,
  LiveSessionLookup,
} from '@application/audit';
import { GetDeviceUseCase } from '@application/auth';
import { PermissionRegistry } from '@application/permission';
import { SessionRegistry } from '@application/session';
import { TRANSCRIPT_STORE } from '@application/transcript';
import type { TranscriptStore } from '@application/transcript';
import { DeviceNotFoundError } from '@domain/auth';
import type { UserId } from '@domain/auth';
import type { ConversationRef } from '@domain/engine';
import { SessionId } from '@domain/session';
import { isUlid } from '@domain/audit';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * Whether a session of an invocation runs in this process, and which of its invocations have a
 * question open (plan 14, D-05) — the two registries read, never written, and only the answer to
 * those two questions leaves here.
 */
@Injectable()
export class RegistryLiveSessionLookup implements LiveSessionLookup {
  constructor(
    @Inject(SessionRegistry) private readonly sessions: SessionRegistry,
    @Inject(PermissionRegistry) private readonly permissions: PermissionRegistry,
  ) {}

  isLive(sessionId: string): boolean {
    return isUlid(sessionId) && this.sessions.find(SessionId.create(sessionId)) !== null;
  }

  awaiting(sessionId: string): ReadonlySet<string> {
    if (!isUlid(sessionId)) {
      return new Set();
    }
    const id = SessionId.create(sessionId);

    return new Set(
      this.permissions
        .pendingFor(id)
        .flatMap((request) => (request.toolUseId === null ? [] : [request.toolUseId])),
    );
  }
}

/**
 * The title of a conversation, read from the engine through `transcript` (plan 14, D-04), with its
 * cache by `lastModified`. A hundred readings of the facets at once read each conversation once: the
 * read in flight is shared (S-53). An engine that cannot be read is a session without a title, never
 * a failure of the facets (S-52) — said in the log, absorbed here.
 */
@Injectable()
export class TranscriptConversationTitleLookup implements ConversationTitleLookup {
  private readonly inFlight = new Map<string, Promise<string | null>>();

  constructor(
    @Inject(TRANSCRIPT_STORE) private readonly store: TranscriptStore,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  titleOf(conversation: ConversationRef): Promise<string | null> {
    const key = conversation.key;
    const running = this.inFlight.get(key);
    if (running !== undefined) {
      return running;
    }

    const read = this.read(conversation).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, read);
    return read;
  }

  private async read(conversation: ConversationRef): Promise<string | null> {
    try {
      const session = await this.store.find(conversation);
      const title = session?.summary.trim() ?? '';
      return title === '' ? null : title;
    } catch (error) {
      this.logger.warn(
        { op: 'audit.title', layer: 'adapter', conversation: conversation.key, err: error },
        'the title of a conversation could not be read — the facets show it without one',
      );
      return null;
    }
  }
}

/** The name of a device of the user now — its label, or the name the app reports (plan 17). */
@Injectable()
export class AuthDeviceNameLookup implements DeviceNameLookup {
  constructor(@Inject(GetDeviceUseCase) private readonly devices: GetDeviceUseCase) {}

  async nameOf(userId: UserId, deviceId: string): Promise<string | null> {
    try {
      return (await this.devices.execute(userId, deviceId)).device.displayName;
    } catch (error) {
      // A device gone, or never the caller's: the story says "from the phone", without a name.
      if (error instanceof DeviceNotFoundError) {
        return null;
      }
      throw error;
    }
  }
}
