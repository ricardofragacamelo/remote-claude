import { DomainError } from '@domain/shared';

/**
 * The tool call a page was asked around is not in the conversation (plan 14, B-27, S-121).
 *
 * The trail knows the call; the transcript on disk does not have it — compacted away, or written by a
 * conversation that was rewritten since. Guessing a place would show the wrong part of the
 * conversation, so it is refused, and the client offers the conversation from its latest messages.
 */
export class TranscriptToolUseUnknownError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'transcript.error.toolUseUnknown';

  constructor(sessionId: string, toolUseId: string) {
    super(`the tool call ${toolUseId} is not in transcript ${sessionId}`, { sessionId, toolUseId });
  }
}
