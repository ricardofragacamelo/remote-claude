import { Global, Module } from '@nestjs/common';

import { CLOCK, ID_GENERATOR, PATH_LOCK, SCHEDULER } from '@application/shared';
import { InMemoryPathLock } from '@shared/concurrency/in-memory-path-lock';
import { UlidGenerator } from '@shared/ids/ulid-generator';
import { createRootLogger, LOGGER, stdoutDestination } from '@shared/logging/logger';
import type { DestinationStream } from '@shared/logging/logger';
import { LOG_STORE } from '@application/diagnostics';
import type { LogStore } from '@application/diagnostics';
import type { Clock } from '@domain/shared';
import {
  InMemoryLogStore,
  LOG_BUFFER_MAX_LINE_BYTES,
  LOG_BUFFER_RESERVE_BYTES,
} from '@adapter/outbound/logging/in-memory-log-store';
import { LOG_OUTPUT, LogTee } from '../logging/log-tee';
import type { AppConfig } from '../config/environment';
import { APP_CONFIG, loadConfig } from '../config/environment';
import { SystemClock } from '@shared/time/system-clock';
import { SystemScheduler } from '@shared/time/system-scheduler';
import {
  bootInstallation,
  INSTALLATION_BOOT,
  loaderOf,
  validatorOf,
} from '../config/installation-settings/boot';
import type { InstallationBoot } from '../config/installation-settings/boot';
import { LiveSettings } from '../config/installation-settings/live-settings';
import { ENGINE_ENVIRONMENTS } from './engines';

/**
 * Configuration, clock, scheduler, identity and logging — the five things everything else needs —
 * and the lock two modules write files under: one instance, here, because the person's save
 * (`files`) and the undo's restore (`session`) have to wait for **each other** (plan 07, B-18).
 *
 * The configuration factory is what makes an invalid environment fatal: it throws, Nest fails to
 * build the container, and the process never reaches a state where it serves requests with a
 * silently defaulted setting.
 */
@Global()
@Module({
  providers: [
    // What this boot is configured with (ADR-033): the command line over what the settings screen
    // stored over the environment — read before anything else, the stored values a validator refuses
    // set aside.
    {
      provide: INSTALLATION_BOOT,
      useFactory: (): Promise<InstallationBoot> =>
        bootInstallation(process.argv, ENGINE_ENVIRONMENTS),
    },
    // The core's variables and every engine's, validated together: one list of every problem.
    {
      provide: APP_CONFIG,
      inject: [INSTALLATION_BOOT],
      useFactory: (boot: InstallationBoot) => loadConfig(boot.raw, ENGINE_ENVIRONMENTS),
    },
    // The same object, changed in place when a `runtime` value changes on the screen.
    {
      provide: LiveSettings,
      inject: [INSTALLATION_BOOT, APP_CONFIG],
      useFactory: (boot: InstallationBoot, config: AppConfig) =>
        new LiveSettings(
          boot.settings,
          boot.catalog,
          config,
          validatorOf(ENGINE_ENVIRONMENTS),
          loaderOf(ENGINE_ENVIRONMENTS),
        ),
    },
    { provide: CLOCK, useClass: SystemClock },
    { provide: SCHEDULER, useClass: SystemScheduler },
    { provide: ID_GENERATOR, useClass: UlidGenerator },
    { provide: PATH_LOCK, useClass: InMemoryPathLock },
    // The log: stdout, as always, and the buffer the product reads it back from (plan 18, B-09,
    // B-10) — both fed by the one destination of the root logger, so the buffer holds exactly the
    // lines stdout got.
    { provide: LOG_OUTPUT, useFactory: (): DestinationStream => stdoutDestination() },
    {
      provide: LOG_STORE,
      inject: [APP_CONFIG, CLOCK],
      useFactory: (config: AppConfig, clock: Clock): LogStore =>
        new InMemoryLogStore(
          {
            maxBytes: config.diagnostics.bufferBytes,
            reserveBytes: LOG_BUFFER_RESERVE_BYTES,
            maxLineBytes: LOG_BUFFER_MAX_LINE_BYTES,
          },
          clock,
        ),
    },
    {
      provide: LogTee,
      inject: [LOG_OUTPUT, LOG_STORE],
      useFactory: (output: DestinationStream, store: LogStore) => new LogTee(output, store),
    },
    {
      provide: LOGGER,
      inject: [APP_CONFIG, LogTee],
      useFactory: (config: AppConfig, tee: LogTee) =>
        createRootLogger({ level: config.logLevel, service: 'backend' }, tee),
    },
  ],
  exports: [
    APP_CONFIG,
    CLOCK,
    ID_GENERATOR,
    INSTALLATION_BOOT,
    LiveSettings,
    LOGGER,
    LOG_STORE,
    LogTee,
    PATH_LOCK,
    SCHEDULER,
  ],
})
export class PlatformModule {}
