import { describe, expect, it } from 'vitest';

import {
  announcedLimits,
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_TIMEOUT_MS,
  REPLAY_BUFFER_SIZE,
  wsSettingsFrom,
} from '@infra/websocket/limits';

const websocket = {
  maxFramesPerSecond: 20,
  maxFrameBytes: 65_536,
  maxAttachedSessions: 16,
  trustedProxies: [],
};

describe('the settings of the gateway — B-06', () => {
  it('takes the limits from configuration and the timings from the protocol', () => {
    expect(wsSettingsFrom({ websocket })).toMatchObject({
      ...websocket,
      replayBufferSize: REPLAY_BUFFER_SIZE,
      heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
      heartbeatTimeoutMs: HEARTBEAT_TIMEOUT_MS,
    });
  });

  it('announces exactly what a client can run into, and no timing', () => {
    expect(announcedLimits(wsSettingsFrom({ websocket }))).toEqual({
      maxFrameBytes: 65_536,
      maxFramesPerSecond: 20,
      maxAttachedSessions: 16,
      replayBufferSize: REPLAY_BUFFER_SIZE,
    });
  });

  it('reads the limits in force, not a copy made at boot — ADR-033, S-73', () => {
    const live = { ...websocket, trustedProxies: ['10.0.0.1'] };
    const settings = wsSettingsFrom({ websocket: live });

    live.maxFramesPerSecond = 5;
    live.maxFrameBytes = 1024;
    live.maxAttachedSessions = 2;
    live.trustedProxies = ['10.0.0.2'];

    expect(settings).toMatchObject({
      maxFramesPerSecond: 5,
      maxFrameBytes: 1024,
      maxAttachedSessions: 2,
      trustedProxies: ['10.0.0.2'],
    });
    expect(announcedLimits(settings)).toMatchObject({ maxFramesPerSecond: 5, maxFrameBytes: 1024 });
  });
});
