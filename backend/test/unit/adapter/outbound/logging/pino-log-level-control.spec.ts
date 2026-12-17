import { describe, expect, it } from 'vitest';

import { PinoLogLevelControl } from '@adapter/outbound/logging/pino-log-level-control';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

describe('the level of the backend in execution, over pino — plan 18, B-15', () => {
  it('says the level it was born at, and the one it is at', () => {
    const log = new RecordingLogger('info');
    const control = new PinoLogLevelControl(log.logger, { logLevel: 'info' });

    expect(control.configured).toBe('info');
    expect(control.current()).toBe('info');

    control.set('debug');

    expect(control.current()).toBe('debug');
    expect(log.logger.level).toBe('debug');
  });

  it('reaches the loggers derived at boot, measured — D-25, S-51', () => {
    const log = new RecordingLogger('info');
    const bornAtBoot = log.logger.child({ module: 'session' });
    const control = new PinoLogLevelControl(log.logger, { logLevel: 'info' });

    bornAtBoot.debug('before');
    control.set('debug');
    bornAtBoot.debug('after');
    control.set('warn');
    bornAtBoot.info('silenced');

    expect(log.lines.map((line) => line.msg)).toEqual(['after']);
  });

  it('reads a level it does not know as the configured one', () => {
    const log = new RecordingLogger('info');
    log.logger.level = 'silent';

    expect(new PinoLogLevelControl(log.logger, { logLevel: 'warn' }).current()).toBe('warn');
  });

  it('follows LOG_LEVEL when the settings screen changes it — ADR-033, S-75', () => {
    const log = new RecordingLogger('info');
    const config = { logLevel: 'info' };
    const control = new PinoLogLevelControl(log.logger, config);

    config.logLevel = 'debug';
    expect(control.configured).toBe('debug');

    config.logLevel = 'loud';
    expect(control.configured).toBe('info');
  });
});
