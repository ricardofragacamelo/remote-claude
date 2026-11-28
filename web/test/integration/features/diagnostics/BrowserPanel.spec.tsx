import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { PROTOCOL_VERSION } from '@remote-claude/contracts';

import { BrowserPanel } from '@/features/diagnostics/components/BrowserPanel';
import { setAccessToken } from '@/shared/api/credentials';
import { wsClient } from '@/shared/api/ws';
import { config } from '@/shared/config/env';
import { installFakeWebSocket } from '../../../support/fake-websocket';
import type { InstalledWebSocket } from '../../../support/fake-websocket';
import { render, translator } from '../../../support/render';

const t = translator('en');

/** The `connection.ready` of a server two seconds ahead of this browser, announcing its limits. */
function ready(ts: string): Record<string, unknown> {
  return {
    v: 1,
    id: 'srv-ready',
    kind: 'ack',
    type: 'connection.ready',
    ts,
    payload: {
      connectionId: 'c1',
      serverVersion: '9.8.7',
      limits: {
        maxFrameBytes: 65536,
        maxFramesPerSecond: 20,
        maxAttachedSessions: 16,
        replayBufferSize: 500,
      },
    },
  };
}

/** The value beside a label of the panel. */
function valueOf(label: string): string | null {
  return screen.getByText(label).nextElementSibling?.textContent ?? null;
}

describe('"This browser" — plan 18, B-29, S-113', () => {
  let sockets: InstalledWebSocket;

  beforeEach(() => {
    setAccessToken('token-1');
    sockets = installFakeWebSocket();
  });

  afterEach(() => {
    wsClient.close();
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it('says what it does not know yet before the connection was ever up', () => {
    render(<BrowserPanel />);

    expect(valueOf(t('diagnostics.browser.webVersion'))).toBe(config.appVersion);
    expect(valueOf(t('diagnostics.browser.protocol'))).toBe(String(PROTOCOL_VERSION));
    expect(valueOf(t('diagnostics.browser.limits'))).toBe(t('diagnostics.browser.notAnnounced'));
    expect(valueOf(t('diagnostics.browser.language'))).toBe('en');
  });

  it('shows the versions, since when, the reconnections, the limits and the clock difference', async () => {
    const { container } = render(<BrowserPanel />);
    const before = Date.now();

    act(() => {
      wsClient.connect();
      sockets.latest.open();
      sockets.latest.receive(ready(new Date(Date.now() + 2_000).toISOString()));
    });

    expect(valueOf(t('diagnostics.browser.backendVersion'))).toBe('9.8.7');
    expect(valueOf(t('diagnostics.browser.status'))).toBe(t('connection.status.ready'));
    expect(valueOf(t('diagnostics.browser.reconnections'))).toBe('0');
    const offset = Number(/^(-?\d+)/.exec(valueOf(t('diagnostics.browser.clock')) ?? '')?.[1]);
    expect(offset).toBeGreaterThan(1_900);
    expect(offset).toBeLessThanOrEqual(2_000);
    expect(valueOf(t('diagnostics.browser.limits'))).toContain('maxFramesPerSecond: 20');
    expect(valueOf(t('diagnostics.browser.connectedSince'))).not.toBe(
      t('diagnostics.browser.never'),
    );
    expect(Date.parse(valueOf(t('diagnostics.browser.connectedSince')) ?? '')).toBeGreaterThan(
      before - 1_000,
    );
    expect(valueOf(t('diagnostics.browser.lastGap'))).toBe(t('diagnostics.browser.never'));

    act(() => {
      sockets.latest.close(4000);
    });
    expect(valueOf(t('diagnostics.browser.connectedSince'))).toBe(t('diagnostics.browser.never'));

    act(() => {
      wsClient.reconnect();
      sockets.latest.open();
      sockets.latest.receive(ready('not a date'));
    });
    expect(valueOf(t('diagnostics.browser.reconnections'))).toBe('1');
    expect(valueOf(t('diagnostics.browser.clock'))).toBe(t('diagnostics.browser.unknown'));
    expect(await axe(container)).toHaveNoViolations();
  });
});
