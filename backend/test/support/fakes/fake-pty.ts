import type { PtyExit, PtyHandle, PtyPort, PtySpawnOptions } from '@application/terminal';

/** A `PtyHandle` a test drives by hand — no real process behind it. */
export class FakePtyHandle implements PtyHandle {
  readonly writes: string[] = [];
  readonly resizes: { cols: number; rows: number }[] = [];
  readonly pauseCalls: number[] = [];
  readonly resumeCalls: number[] = [];
  readonly closeCalls: number[] = [];
  private paused = 0;

  private readonly dataListeners = new Set<(data: string) => void>();
  private readonly titleListeners = new Set<(title: string) => void>();
  private readonly exitListeners = new Set<(exit: PtyExit) => void>();

  constructor(readonly pid = 4242) {}

  write(data: string): void {
    this.writes.push(data);
  }

  resize(cols: number, rows: number): void {
    this.resizes.push({ cols, rows });
  }

  pause(): void {
    this.paused += 1;
    this.pauseCalls.push(this.paused);
  }

  resume(): void {
    this.paused = Math.max(0, this.paused - 1);
    this.resumeCalls.push(this.paused);
  }

  close(killAfterMs: number): void {
    this.closeCalls.push(killAfterMs);
  }

  onData(listener: (data: string) => void): () => void {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onTitleChanged(listener: (title: string) => void): () => void {
    this.titleListeners.add(listener);
    return () => this.titleListeners.delete(listener);
  }

  onExit(listener: (exit: PtyExit) => void): () => void {
    this.exitListeners.add(listener);
    return () => this.exitListeners.delete(listener);
  }

  /** Delivers [data] to every subscriber, as the real adapter would once it coalesced it. */
  emitData(data: string): void {
    for (const listener of this.dataListeners) {
      listener(data);
    }
  }

  emitTitle(title: string): void {
    for (const listener of this.titleListeners) {
      listener(title);
    }
  }

  emitExit(exit: PtyExit): void {
    for (const listener of this.exitListeners) {
      listener(exit);
    }
  }
}

/** A `PtyPort` that hands out `FakePtyHandle`s instead of spawning anything real. */
export class FakePtyPort implements PtyPort {
  readonly spawned: PtySpawnOptions[] = [];
  readonly handles: FakePtyHandle[] = [];
  private failWith: unknown = null;

  start(options: PtySpawnOptions): PtyHandle {
    this.spawned.push(options);

    if (this.failWith !== null) {
      throw this.failWith;
    }

    const handle = new FakePtyHandle();
    this.handles.push(handle);
    return handle;
  }

  /** The next (and every later) `spawn` throws [error] instead of returning a handle. */
  refuseWith(error: unknown): void {
    this.failWith = error;
  }
}
