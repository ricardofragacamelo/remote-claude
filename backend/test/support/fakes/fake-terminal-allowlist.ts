import type { TerminalAllowlistSource } from '@application/terminal';

/** A `TerminalAllowlistSource` a test sets by hand — everybody allowed, unless told otherwise. */
export class FakeTerminalAllowlist implements TerminalAllowlistSource {
  private readonly denied = new Set<string>();
  private anyone = true;

  deny(userId: string): void {
    this.denied.add(userId);
  }

  /** Nobody at all, as if the `terminal:` section were absent or empty (D-04). */
  denyEveryone(): void {
    this.anyone = false;
  }

  allowsTerminal(userId: string): boolean {
    return !this.denied.has(userId);
  }

  anyTerminalUsers(): boolean {
    return this.anyone;
  }
}
