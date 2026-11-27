import { Inject, Injectable } from '@nestjs/common';

import type { PushReadiness } from '@application/auth';
import { APP_CONFIG } from '@infra/config/environment';
import type { AppConfig } from '@infra/config/environment';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { readPushCredentials } from './push-credentials';

/**
 * Whether the push credential the configuration points at exists and reads (plan 17, D-05).
 *
 * Read on every question rather than once at boot, for the reason the sender reads it lazily: a
 * credential dropped in after the backend started is one the next push uses, and the screen should
 * not go on saying "not configured" until a restart. The file is small, and the answer is a word.
 *
 * The answer never says **why** a credential is unusable, nor whose it is: the provider's name is
 * inside the file, and the reason belongs to the operator's log — at `debug`, without the contents.
 */
@Injectable()
export class CredentialFilePushReadiness implements PushReadiness {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async isConfigured(): Promise<boolean> {
    const configured = await readPushCredentials(this.config.push.credentialsFile).then(
      () => true,
      (error: unknown) => {
        this.logger.debug(
          { op: 'push.readiness', layer: 'adapter', module: 'notification', err: error },
          'push credential unusable',
        );
        return false;
      },
    );

    this.logger.debug(
      { op: 'push.readiness', layer: 'adapter', module: 'notification', configured },
      'push readiness read',
    );

    return configured;
  }
}
