import { InvalidTerminalIdError } from '../errors/invalid-terminal-id.error';

/** Crockford base32, as ULID defines it: 26 characters, without I, L, O and U. */
const ULID = /^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{26}$/;

/**
 * Identity of a terminal.
 *
 * A pure rule with no I/O, like {@link import('@domain/session').SessionId} before it: "is this a
 * terminal id?" is answered without the in-memory registry that actually holds one.
 */
export class TerminalId {
  private constructor(readonly value: string) {}

  /**
   * @param raw candidate identifier, as it arrived from the outside
   * @throws {InvalidTerminalIdError} when it is not a ULID
   */
  static create(raw: string): TerminalId {
    if (!ULID.test(raw)) {
      throw new InvalidTerminalIdError(raw);
    }

    return new TerminalId(raw);
  }

  equals(other: TerminalId): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
