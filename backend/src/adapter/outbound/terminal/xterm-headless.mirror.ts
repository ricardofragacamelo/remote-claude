import type { SerializeAddon as SerializeAddonType } from '@xterm/addon-serialize';
import type { Terminal as TerminalType } from '@xterm/headless';

// Both packages are CJS with no named ESM export — `import { Terminal } from '@xterm/headless'`
// type-checks (the `.d.ts` is read for the type) but throws at runtime under Node's own ESM loader
// (`SyntaxError: ... does not provide an export named 'Terminal'`), the same interop gap
// `node-pty` does not have. Only the real backend process (`tsx src/main.ts`, or its e2e twin)
// exercises this path — every unit and integration test here runs through Vitest's own transform,
// which papers over it, so this surfaced only once `pnpm verify:full`'s own e2e booted the real
// process (plan 12, F1 · B-10).
import xtermHeadless from '@xterm/headless';
import xtermAddonSerialize from '@xterm/addon-serialize';

import type { TerminalMirror, TerminalMirrorPort } from '@application/terminal';

const { Terminal } = xtermHeadless;
const { SerializeAddon } = xtermAddonSerialize;

/**
 * A headless copy of a terminal's screen, over `@xterm/headless` (plan 12, D-07, F1 · B-10).
 *
 * The one adapter that may import `@xterm/headless`/`@xterm/addon-serialize` —
 * `dependency-cruiser`'s `xterm-headless-is-isolated` confines it here, the same shape as
 * `node-pty-is-isolated` confines the PTY itself to its one adapter.
 *
 * Measured (B-10, D-07): a headless mirror capped at the configured scrollback costs no more than
 * a raw ring buffer of the same output, under a sustained flood — see `decisions.md`. What it
 * gives back a ring never could is a screen `vim`'s alternate-screen mode reconstructs correctly.
 */
class XtermHeadlessMirror implements TerminalMirror {
  private readonly terminal: TerminalType;
  private readonly serializer: SerializeAddonType;

  /**
   * Every `write` chained onto the last — `@xterm/headless` parses asynchronously, and this is
   * what {@link snapshot} awaits to make sure every byte handed to {@link write} already landed.
   */
  private pending: Promise<void> = Promise.resolve();

  constructor(cols: number, rows: number, scrollback: number) {
    this.terminal = new Terminal({ cols, rows, scrollback, allowProposedApi: true });
    this.serializer = new SerializeAddon();
    this.terminal.loadAddon(this.serializer);
  }

  write(data: string): void {
    this.pending = this.pending.then(
      () => new Promise((resolve) => this.terminal.write(data, resolve)),
    );
  }

  resize(cols: number, rows: number): void {
    this.terminal.resize(cols, rows);
  }

  async snapshot(): Promise<string> {
    await this.pending;
    return this.serializer.serialize();
  }

  dispose(): void {
    this.terminal.dispose();
  }
}

/** Makes a headless mirror, capped at `scrollback` lines (`RC_TERMINAL_SCROLLBACK_LINES`, D-07). */
export class XtermHeadlessMirrorPort implements TerminalMirrorPort {
  /** The terminal's configuration in force: a new mirror takes the scrollback of now (ADR-033). */
  constructor(private readonly terminal: { readonly scrollbackLines: number }) {}

  create(cols: number, rows: number): TerminalMirror {
    return new XtermHeadlessMirror(cols, rows, this.terminal.scrollbackLines);
  }
}
