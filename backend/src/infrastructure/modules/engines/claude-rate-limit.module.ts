import { Module } from '@nestjs/common';

import { RATE_LIMIT_STORE } from '@application/engines/claude';
import { PersistentRateLimitStore } from '@adapter/outbound/engines/claude/persistent-rate-limit.store';

/**
 * The one store of the account's rate-limit windows (plan 16, B-11, D-09), kept across restarts.
 *
 * A module of its own for the same reason as `NoticeModule`: the session writes a reading as its
 * stream reports it, and the settings module reads them for the usage screen — and the two never
 * import one another. Both import this one, and Nest gives them the same instance.
 */
@Module({
  providers: [{ provide: RATE_LIMIT_STORE, useClass: PersistentRateLimitStore }],
  exports: [RATE_LIMIT_STORE],
})
export class ClaudeRateLimitModule {}
