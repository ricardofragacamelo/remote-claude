import { AppError } from './errors';

/**
 * An answer that is not the shape the contract promises becomes the unexpected error, with where it
 * came from as its trace — never a crash further down, in a component that trusted it. Shared by the
 * services that read a generated guard of `@remote-claude/contracts` (the logs, the usage).
 */
export function checked<T>(
  payload: unknown,
  guard: (value: unknown) => value is T,
  origin: string,
): T {
  if (!guard(payload)) {
    throw new AppError('INTERNAL_ERROR', 'common.error.unexpected', origin);
  }

  return payload;
}
