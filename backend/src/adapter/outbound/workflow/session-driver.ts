import type {
  CloseSessionUseCase,
  InterruptSessionUseCase,
  PromptSessionUseCase,
} from '@application/session';
import { UserId } from '@domain/auth';
import type { Logger } from '@shared/logging/logger';

/** What the log says of each gesture — the op, and a line per gesture. */
export interface DriverWords {
  readonly op: string;
  readonly prompt: string;
  readonly interrupt: string;
  readonly close: string;
}

/**
 * Drives a session the workflow opened, through the `session` module's own use cases — a prompt into
 * the queue, an interrupt, a close — logging each with the length of a text, never the text. Shared by
 * the sessions of a run (plan 32) and of the assistant (plan 38).
 */
export class SessionDriver {
  constructor(
    private readonly prompting: PromptSessionUseCase,
    private readonly interrupting: InterruptSessionUseCase,
    private readonly closing: CloseSessionUseCase,
    protected readonly logger: Logger,
    private readonly words: DriverWords,
  ) {}

  async prompt(sessionId: string, userId: string, text: string): Promise<void> {
    this.logger.debug(
      { op: this.words.op, layer: 'adapter', sessionId, chars: text.length },
      this.words.prompt,
    );
    const send = await this.prompting.execute(sessionId, text, UserId.create(userId), 'web');
    send();
  }

  interrupt(sessionId: string, userId: string): Promise<void> {
    this.logger.debug({ op: this.words.op, layer: 'adapter', sessionId }, this.words.interrupt);
    return this.interrupting.execute(sessionId, UserId.create(userId));
  }

  close(sessionId: string, userId: string): Promise<void> {
    this.logger.debug({ op: this.words.op, layer: 'adapter', sessionId }, this.words.close);
    return this.closing.execute(sessionId, UserId.create(userId));
  }
}
