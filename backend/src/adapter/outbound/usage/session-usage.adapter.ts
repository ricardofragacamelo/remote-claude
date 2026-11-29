import type { UsageRecorder } from '@application/session';
import type { RecordTurnUsageUseCase } from '@application/usage';
import type { ConversationRef } from '@domain/engine';
import { totalTokens } from '@domain/usage';
import type { UsageTurn } from '@domain/usage';
import type { Logger } from '@shared/logging/logger';

/**
 * The ports `session` declares towards `usage`, implemented over the `usage` use cases (plan 16,
 * D-20) — the one place the two modules meet, outside both.
 *
 * Every crossing is logged at `debug` with ids, the engine, the models, the counts and the cost —
 * never a word of what the turn said (S-26) — and a failure is logged at `error` with the `turnId`
 * and swallowed: the `turn.completed` already left, and usage is not what keeps a session alive
 * (S-25).
 */
export class SessionUsageAdapter implements UsageRecorder {
  constructor(
    private readonly recording: RecordTurnUsageUseCase,
    private readonly logger: Logger,
  ) {}

  async record(turn: UsageTurn): Promise<void> {
    const fields = {
      op: 'usage.record',
      layer: 'adapter',
      turnId: turn.turnId,
      sessionId: turn.sessionId,
      engine: turn.engine,
      conversationId: turn.conversationId,
    };

    this.logger.debug(
      {
        ...fields,
        costBasis: turn.costBasis,
        costUsd: turn.cost?.toWire() ?? null,
        models: turn.models.map((model) => model.model),
        tokens: turn.models.reduce((sum, model) => sum + totalTokens(model.tokens), 0),
      },
      'recording the usage of a turn',
    );

    try {
      const written = await this.recording.execute(turn);
      this.logger.debug({ ...fields, written }, 'usage of a turn recorded');
    } catch (error) {
      this.logger.error({ ...fields, err: error }, 'failed to record the usage of a turn');
    }
  }

  async baselineOf(
    conversation: ConversationRef,
  ): Promise<Readonly<Record<string, unknown>> | null> {
    const fields = {
      op: 'usage.baseline',
      layer: 'adapter',
      engine: conversation.engine.value,
      conversationId: conversation.id,
    };

    try {
      const baseline = await this.recording.baselineOf(conversation.engine.value, conversation.id);
      this.logger.debug(
        { ...fields, found: baseline !== null },
        'usage baseline of a conversation',
      );
      return baseline;
    } catch (error) {
      this.logger.error({ ...fields, err: error }, 'failed to read the usage baseline');
      return null;
    }
  }
}
