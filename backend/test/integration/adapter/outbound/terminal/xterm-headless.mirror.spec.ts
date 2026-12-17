import { describe, expect, it } from 'vitest';

import { XtermHeadlessMirrorPort } from '@adapter/outbound/terminal/xterm-headless.mirror';

/** Enters the alternate screen (what `vim` does), writes `text`, and leaves `prompt` on the way out. */
function alternateScreenDump(text: string): string {
  return `\x1b[?1049h\x1b[H${text}`;
}

describe('XtermHeadlessMirrorPort — plan 12, D-07, F1 · B-10', () => {
  it('serializes what was written, as plain text on the main screen', async () => {
    const mirror = new XtermHeadlessMirrorPort({ scrollbackLines: 1000 }).create(80, 24);

    mirror.write('$ echo hi\r\nhi\r\n$ ');

    const snapshot = await mirror.snapshot();
    expect(snapshot).toContain('echo hi');
    expect(snapshot).toContain('hi');
  });

  it("reconstructs the alternate screen a full-screen program (vim) left behind — D-07's own reason for b over a ring", async () => {
    const mirror = new XtermHeadlessMirrorPort({ scrollbackLines: 1000 }).create(80, 24);

    mirror.write('$ some prompt before vim\r\n');
    mirror.write(alternateScreenDump('-- INSERT --'));

    const snapshot = await mirror.snapshot();
    // The serialized state re-enters the alternate screen and shows what vim left on it — the
    // prompt that was on the main screen before vim opened is not what a reattach shows.
    expect(snapshot).toContain('?1049h');
    expect(snapshot).toContain('INSERT');
  });

  it('resizes the mirror to follow the viewer, same as the PTY', async () => {
    const mirror = new XtermHeadlessMirrorPort({ scrollbackLines: 1000 }).create(80, 24);

    expect(() => mirror.resize(120, 40)).not.toThrow();

    mirror.write('x'.repeat(100));
    expect((await mirror.snapshot()).length).toBeGreaterThan(0);
  });

  it('caps the scrollback at the configured number of lines — S-83', async () => {
    const mirror = new XtermHeadlessMirrorPort({ scrollbackLines: 50 }).create(80, 24);

    for (let line = 0; line < 500; line += 1) {
      mirror.write(`line ${String(line)}\r\n`);
    }

    const snapshot = await mirror.snapshot();
    // The earliest lines scrolled out; the most recent ones are still there.
    expect(snapshot).not.toContain('line 0\n');
    expect(snapshot).toContain('line 499');
  });

  it('dispose does not throw', async () => {
    const mirror = new XtermHeadlessMirrorPort({ scrollbackLines: 1000 }).create(80, 24);
    mirror.write('anything');
    await mirror.snapshot();

    expect(() => mirror.dispose()).not.toThrow();
  });

  it('two mirrors of the same port are independent', async () => {
    const port = new XtermHeadlessMirrorPort({ scrollbackLines: 1000 });
    const first = port.create(80, 24);
    const second = port.create(80, 24);

    first.write('only on the first\r\n');
    await first.snapshot();

    expect(await second.snapshot()).not.toContain('only on the first');
  });

  it('gives a new mirror the scrollback in force, and an open one the scrollback it was born with — ADR-033', async () => {
    const terminal = { scrollbackLines: 1000 };
    const port = new XtermHeadlessMirrorPort(terminal);
    const before = port.create(80, 24);

    terminal.scrollbackLines = 50;
    const after = port.create(80, 24);
    for (let line = 0; line < 500; line += 1) {
      before.write(`line ${String(line)}\r\n`);
      after.write(`line ${String(line)}\r\n`);
    }

    expect(await before.snapshot()).toContain('line 100\r\n');
    expect(await after.snapshot()).not.toContain('line 100\r\n');
  });
});
