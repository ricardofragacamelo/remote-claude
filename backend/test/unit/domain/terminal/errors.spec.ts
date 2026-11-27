import { describe, expect, it } from 'vitest';

import { StepUpRequiredError } from '@domain/auth';
import {
  TerminalDisabledError,
  TerminalLimitReachedError,
  TerminalLockedError,
  TerminalNotFoundError,
  TerminalProfileInvalidError,
  TerminalSpawnFailedError,
  TerminalUnknownProfileError,
  TerminalWebOnlyError,
} from '@domain/terminal';
import { httpStatusFor, toErrorEnvelope } from '@shared/errors/error-catalogue';

describe('the errors of the terminal — plan 12, B-05', () => {
  it.each([
    [new TerminalDisabledError(), 403, 'terminal.error.disabled', {}],
    [
      new StepUpRequiredError(300, 'terminal.error.stepUpRequired'),
      401,
      'terminal.error.stepUpRequired',
      { maxAgeSeconds: 300 },
    ],
    [new TerminalNotFoundError(), 404, 'terminal.error.notFound', {}],
    [new TerminalLimitReachedError(5), 429, 'terminal.error.limitReached', { limit: 5 }],
    [new TerminalLockedError(), 423, 'terminal.error.locked', {}],
    [new TerminalWebOnlyError(), 403, 'terminal.error.webOnly', {}],
    [new TerminalUnknownProfileError('nu'), 400, 'terminal.error.unknownProfile', {}],
    [
      new TerminalProfileInvalidError([{ field: 'profile', rule: 'notExecutable' }]),
      400,
      'terminal.error.profileInvalid',
      {},
    ],
    [new TerminalSpawnFailedError(new Error('ENOENT')), 500, 'terminal.error.spawnFailed', {}],
  ])('%s answers %i with its key and parameters', (error, status, messageKey, params) => {
    expect(httpStatusFor(error.code)).toBe(status);
    expect(error.messageKey).toBe(messageKey);
    expect(error.params).toEqual(params);
    expect(toErrorEnvelope(error, 't').error.httpEquivalent).toBe(status);
  });
});
