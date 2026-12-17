import { Inject, Injectable, Module } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';

import { RecordAuditEventUseCase } from '@application/audit';
import type { ConfiguredOperators } from '@application/auth';
import { ChangeLogLevelUseCase, OPERATOR_POLICY } from '@application/diagnostics';
import { InstallationSettingsUseCases, STORED_SETTINGS } from '@application/installation-settings';
import type { StoredSettings } from '@application/installation-settings';
import { CLOCK } from '@application/shared';
import { isLogLevel } from '@domain/diagnostics';
import type { Clock } from '@domain/shared';
import { InstallationSettingsController } from '@adapter/inbound/http/installation-settings/installation-settings.controller';
import { DrizzleStoredSettings } from '@adapter/outbound/persistence/installation-settings/drizzle-stored-settings';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { INSTALLATION_BOOT } from '../config/installation-settings/boot';
import type { InstallationBoot } from '../config/installation-settings/boot';
import { LiveSettings } from '../config/installation-settings/live-settings';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { DiagnosticsModule } from './diagnostics.module';

/**
 * Says, once the container is up, what the boot made of the configuration (ADR-033): how many values
 * came from the command line, whether the table was ignored, which stored values were set aside —
 * names and counts, never a value. And keeps the backend's logger on `LOG_LEVEL` when the screen
 * changes it.
 */
@Injectable()
export class InstallationSettingsBoot implements OnModuleInit {
  constructor(
    @Inject(INSTALLATION_BOOT) private readonly boot: InstallationBoot,
    @Inject(LiveSettings) private readonly live: LiveSettings,
    @Inject(ChangeLogLevelUseCase) private readonly levels: ChangeLogLevelUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  onModuleInit(): void {
    const { settings } = this.boot;
    this.logger.info(
      {
        op: 'installationSettings.boot',
        layer: 'infrastructure',
        commandLine: Object.keys(settings.commandLine).length,
        stored: Object.keys(settings.accepted).length,
        // The names — never a value (S-17, S-137).
        commandLineKeys: Object.keys(settings.commandLine),
        storedKeys: Object.keys(settings.accepted),
        tableIgnored: settings.tableIgnored,
      },
      'configuration of the installation read',
    );
    for (const [key, reason] of settings.rejected) {
      this.logger.warn(
        { op: 'installationSettings.rejected', layer: 'infrastructure', key, reason },
        'a stored value of the configuration was set aside at boot',
      );
    }
    if (settings.unknown.length > 0) {
      this.logger.warn(
        { op: 'installationSettings.unknown', layer: 'infrastructure', keys: settings.unknown },
        'the table holds variables this backend does not know; ignored',
      );
    }
    this.live.onRuntimeChange((keys, before) => {
      this.logger.info(
        { op: 'installationSettings.applied', layer: 'infrastructure', keys },
        'configuration changed in execution',
      );
      const previous = before['LOG_LEVEL'];
      if (keys.includes('LOG_LEVEL')) {
        this.levels.configuredChanged(isLogLevel(previous ?? '') ? (previous as never) : 'info');
      }
    });
  }
}

/**
 * The "Environment variables" section of the settings screen (ADR-033): the table of what the
 * screen changed, the use cases that read and change it, and the route.
 */
@Module({
  imports: [AuthModule, AuditModule, DiagnosticsModule],
  controllers: [InstallationSettingsController],
  providers: [
    { provide: STORED_SETTINGS, useClass: DrizzleStoredSettings },
    {
      provide: InstallationSettingsUseCases,
      inject: [
        INSTALLATION_BOOT,
        STORED_SETTINGS,
        LiveSettings,
        RecordAuditEventUseCase,
        OPERATOR_POLICY,
        CLOCK,
      ],
      useFactory: (
        boot: InstallationBoot,
        store: StoredSettings,
        live: LiveSettings,
        trail: RecordAuditEventUseCase,
        operators: ConfiguredOperators,
        clock: Clock,
      ) =>
        new InstallationSettingsUseCases(
          { definitions: boot.catalog },
          store,
          live,
          trail,
          operators,
          clock,
        ),
    },
    InstallationSettingsBoot,
  ],
})
export class InstallationSettingsModule {}
