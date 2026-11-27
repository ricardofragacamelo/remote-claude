import type { CancelScheduled, Scheduler } from '@application/shared';
import type { TerminalId } from '@domain/terminal';
import type { PtyHandle } from './ports/pty.port';
import type { TerminalBroadcaster } from './ports/terminal-broadcaster.port';

/** The two marks of D-05's hysteresis, and how often a paused terminal looks again. */
export interface TerminalFlowSettings {
  readonly highWaterBytes: number;
  readonly lowWaterBytes: number;
  readonly recheckIntervalMs: number;
}

/**
 * Pauses a terminal's PTY once its one watcher's socket backs up past the high mark, and resumes
 * it once that drains below the low mark (plan 12, D-05, S-56) — a flood (`yes`) backs up the
 * socket, not the PTY, and the connection that also carries an agent session never pays for it
 * with a dropped (`1013`) connection (S-57).
 *
 * One instance per open terminal, owned by `OpenTerminalUseCase` — `afterPublish` runs after every
 * `terminal.output`, and `dispose` runs once the terminal itself is gone, so a paused terminal
 * that never drains does not leave a recheck ticking forever.
 */
export class TerminalFlowControl {
  private paused = false;
  private recheck: CancelScheduled | null = null;

  constructor(
    private readonly terminalId: TerminalId,
    private readonly handle: Pick<PtyHandle, 'pause' | 'resume'>,
    private readonly broadcaster: Pick<TerminalBroadcaster, 'bufferedBytes'>,
    private readonly scheduler: Scheduler,
    private readonly settings: TerminalFlowSettings,
  ) {}

  afterPublish(): void {
    if (this.paused) {
      return;
    }

    if (this.broadcaster.bufferedBytes(this.terminalId) > this.settings.highWaterBytes) {
      this.paused = true;
      this.handle.pause();
      this.scheduleRecheck();
    }
  }

  dispose(): void {
    this.recheck?.();
    this.recheck = null;
  }

  private scheduleRecheck(): void {
    this.recheck ??= this.scheduler.after(this.settings.recheckIntervalMs, () => {
      // Only this callback ever clears `paused`, and `dispose` cancels it — so it runs paused.
      this.recheck = null;

      if (this.broadcaster.bufferedBytes(this.terminalId) <= this.settings.lowWaterBytes) {
        this.paused = false;
        this.handle.resume();
        return;
      }

      this.scheduleRecheck();
    });
  }
}
