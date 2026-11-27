import type { TerminalMirror, TerminalMirrorPort } from '@application/terminal';

/** A `TerminalMirror` a test can inspect — no real xterm instance behind it. */
export class FakeTerminalMirror implements TerminalMirror {
  readonly written: string[] = [];
  readonly resizes: { cols: number; rows: number }[] = [];
  disposed = false;

  constructor(private readonly snapshotValue = '') {}

  write(data: string): void {
    this.written.push(data);
  }

  resize(cols: number, rows: number): void {
    this.resizes.push({ cols, rows });
  }

  snapshot(): Promise<string> {
    return Promise.resolve(this.snapshotValue);
  }

  dispose(): void {
    this.disposed = true;
  }
}

/** A `TerminalMirrorPort` handing out `FakeTerminalMirror`s, one per terminal. */
export class FakeTerminalMirrorPort implements TerminalMirrorPort {
  readonly created: FakeTerminalMirror[] = [];

  create(): TerminalMirror {
    const mirror = new FakeTerminalMirror();
    this.created.push(mirror);
    return mirror;
  }
}
