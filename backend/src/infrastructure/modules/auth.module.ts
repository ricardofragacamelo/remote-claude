import { Module } from '@nestjs/common';

import {
  ACCESS_TOKEN_VERIFIER,
  ApproveDeviceUseCase,
  AuthenticateUseCase,
  ConfiguredOperators,
  DEVICE_CONNECTIONS,
  DEVICE_EVENTS,
  DEVICE_CONTEXT,
  DEVICE_REPOSITORY,
  EstablishSessionUseCase,
  DeviceViews,
  ExpirePendingDevicesUseCase,
  ForgetPushTokenUseCase,
  GetDeviceUseCase,
  IDENTITY_PROVIDER,
  ListApprovedDevicesUseCase,
  ListDevicesUseCase,
  PUSH_READINESS,
  RecordPushDeliveryUseCase,
  RegisterDeviceUseCase,
  RenameDeviceUseCase,
  RenewSessionUseCase,
  ResolveDeviceUseCase,
  AuthorizeFolderReadUseCase,
  RevokeDeviceUseCase,
  RevokeDevicesUseCase,
  RevokeInactiveDevicesUseCase,
  TouchDeviceUseCase,
  VERIFIED_ADDRESSES,
} from '@application/auth';
import type {
  AccessTokenVerifier,
  DeviceConnections,
  DeviceEvents,
  DeviceContext,
  DeviceRepository,
  IdentityProvider,
  PushReadiness,
  VerifiedAddresses,
} from '@application/auth';
import { RecordAuditEventUseCase } from '@application/audit';
import { IDENTITY_PROBE, OPERATOR_POLICY } from '@application/diagnostics';
import { CLOCK, ID_GENERATOR } from '@application/shared';
import type { Clock, IdGenerator } from '@domain/shared';
import { AuthController } from '@adapter/inbound/http/auth/auth.controller';
import { DevicesController } from '@adapter/inbound/http/devices/devices.controller';
import { EmitterDeviceEvents } from '@adapter/outbound/auth/emitter-device.events';
import { RegistryDeviceConnections } from '@adapter/outbound/auth/registry-device-connections';
import { AcceptedIssuers } from '@adapter/outbound/identity/accepted-issuers';
import { IDENTITY_DISCOVERY, IDENTITY_ISSUERS } from '@adapter/outbound/identity/identity.tokens';
import { OidcIdentityProvider } from '@adapter/outbound/identity/oidc-identity-provider.adapter';
import { DiscoveryIdentityProbe } from '@adapter/outbound/identity/identity-health.probe';
import { OidcTokenVerifier } from '@adapter/outbound/identity/oidc-token-verifier.adapter';
import { DrizzleDeviceRepository } from '@adapter/outbound/persistence/auth/drizzle-device.repository';
import { CredentialFilePushReadiness } from '@adapter/outbound/push/file-push-readiness.adapter';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { DeviceExpiryJob } from '../jobs/device-expiry.job';
import { AuditModule } from './audit.module';
import { MailAddressModule } from './mail-address.module';
import { WebsocketModule } from './websocket.module';

/**
 * Identity: who the caller is, and which of their devices may decide something.
 *
 * Every use case is built with `new` in a factory. It is three extra lines each, and it is what
 * keeps `application/` free of decorators — which is what lets its tests run without a container.
 *
 * It imports `WebsocketModule` for one reason, and the reason is the whole point of B-04: revoking
 * a device has to close the sockets that device already has open. Nothing points back — the
 * transport knows nothing about devices — so there is no cycle.
 */
@Module({
  imports: [AuditModule, MailAddressModule, WebsocketModule],
  controllers: [AuthController, DevicesController],
  providers: [
    {
      // Every accepted issuer, each with its own discovery and key set (ADR-021).
      provide: IDENTITY_ISSUERS,
      inject: [APP_CONFIG, CLOCK],
      useFactory: (config: AppConfig, clock: Clock) =>
        new AcceptedIssuers(config.oidc.issuers, clock),
    },
    {
      // The primary issuer's discovery — the same instance the verifier reads, so the token
      // endpoint of the web's exchange shares its cache and its read in flight.
      provide: IDENTITY_DISCOVERY,
      inject: [IDENTITY_ISSUERS],
      useFactory: (issuers: AcceptedIssuers) => issuers.primary.discovery,
    },
    { provide: ACCESS_TOKEN_VERIFIER, useClass: OidcTokenVerifier },
    { provide: IDENTITY_PROVIDER, useClass: OidcIdentityProvider },
    { provide: DEVICE_REPOSITORY, useClass: DrizzleDeviceRepository },
    { provide: DEVICE_CONNECTIONS, useClass: RegistryDeviceConnections },
    {
      // The three things every device use case needs, bundled once — the same reason
      // `PersistenceContext` exists for the repositories.
      provide: DEVICE_CONTEXT,
      inject: [DEVICE_REPOSITORY, RecordAuditEventUseCase, CLOCK],
      useFactory: (
        devices: DeviceRepository,
        trail: RecordAuditEventUseCase,
        clock: Clock,
      ): DeviceContext => ({ devices, trail, clock }),
    },
    {
      // The address each token carries goes on to the book of `mail` (plan 37, B-04).
      provide: AuthenticateUseCase,
      inject: [ACCESS_TOKEN_VERIFIER, VERIFIED_ADDRESSES],
      useFactory: (verifier: AccessTokenVerifier, addresses: VerifiedAddresses) =>
        new AuthenticateUseCase(verifier, addresses),
    },
    {
      provide: EstablishSessionUseCase,
      inject: [IDENTITY_PROVIDER, AuthenticateUseCase],
      useFactory: (provider: IdentityProvider, authenticate: AuthenticateUseCase) =>
        new EstablishSessionUseCase(provider, authenticate),
    },
    {
      provide: RenewSessionUseCase,
      inject: [IDENTITY_PROVIDER, AuthenticateUseCase, CLOCK],
      useFactory: (provider: IdentityProvider, authenticate: AuthenticateUseCase, clock: Clock) =>
        new RenewSessionUseCase(provider, authenticate, clock),
    },
    {
      provide: RegisterDeviceUseCase,
      inject: [DEVICE_CONTEXT, ID_GENERATOR],
      useFactory: (context: DeviceContext, ids: IdGenerator) =>
        new RegisterDeviceUseCase(context, ids),
    },
    // Whether a push can go out at all — the list's `pushConfigured` (plan 17, D-05).
    { provide: PUSH_READINESS, useClass: CredentialFilePushReadiness },
    {
      // What the screen reads about a device that is not in its row (plan 17, B-09).
      provide: DeviceViews,
      inject: [DEVICE_CONNECTIONS, CLOCK, APP_CONFIG],
      useFactory: (connections: DeviceConnections, clock: Clock, config: AppConfig) =>
        new DeviceViews(connections, clock, config.devices.inactiveAfterMs),
    },
    {
      provide: ListDevicesUseCase,
      inject: [DEVICE_REPOSITORY, DeviceViews, PUSH_READINESS],
      useFactory: (devices: DeviceRepository, views: DeviceViews, push: PushReadiness) =>
        new ListDevicesUseCase(devices, views, push),
    },
    {
      provide: GetDeviceUseCase,
      inject: [DEVICE_REPOSITORY, DeviceViews],
      useFactory: (devices: DeviceRepository, views: DeviceViews) =>
        new GetDeviceUseCase(devices, views),
    },
    {
      provide: RenameDeviceUseCase,
      inject: [DEVICE_CONTEXT],
      useFactory: (context: DeviceContext) => new RenameDeviceUseCase(context),
    },
    {
      // The handshake of a device moving its last access forward (plan 17, D-02).
      provide: TouchDeviceUseCase,
      inject: [DEVICE_CONTEXT],
      useFactory: (context: DeviceContext) => new TouchDeviceUseCase(context),
    },
    {
      // Approving asks for a recent login, in a window of its own (plan 17, D-12).
      provide: ApproveDeviceUseCase,
      inject: [DEVICE_CONTEXT, DEVICE_EVENTS, APP_CONFIG],
      useFactory: (context: DeviceContext, events: DeviceEvents, config: AppConfig) =>
        new ApproveDeviceUseCase(context, events, config.devices.approvalStepUpWindowMs),
    },
    // Who tells the phone it was approved is `notification`'s business, over the bus (plan 17, F3).
    { provide: DEVICE_EVENTS, useClass: EmitterDeviceEvents },
    {
      provide: RevokeDeviceUseCase,
      inject: [DEVICE_CONTEXT, DEVICE_CONNECTIONS],
      useFactory: (context: DeviceContext, connections: DeviceConnections) =>
        new RevokeDeviceUseCase(context, connections),
    },
    {
      // Several at once, each the revocation above, item by item (plan 17, D-07).
      provide: RevokeDevicesUseCase,
      inject: [RevokeDeviceUseCase],
      useFactory: (revoke: RevokeDeviceUseCase) => new RevokeDevicesUseCase(revoke),
    },
    {
      // Off unless configured (plan 17, D-09): `null` revokes nothing.
      provide: RevokeInactiveDevicesUseCase,
      inject: [DEVICE_CONTEXT, RevokeDeviceUseCase, APP_CONFIG],
      useFactory: (context: DeviceContext, revoke: RevokeDeviceUseCase, config: AppConfig) =>
        new RevokeInactiveDevicesUseCase(context, revoke, config.devices.inactiveRevokeAfterMs),
    },
    {
      provide: ResolveDeviceUseCase,
      inject: [DEVICE_REPOSITORY],
      useFactory: (devices: DeviceRepository) => new ResolveDeviceUseCase(devices),
    },
    {
      // Only the web's own client reads the folder without a device (plan 25, D-12, D-24).
      provide: AuthorizeFolderReadUseCase,
      inject: [ResolveDeviceUseCase, APP_CONFIG],
      useFactory: (devices: ResolveDeviceUseCase, config: AppConfig) =>
        new AuthorizeFolderReadUseCase(devices, config.oidc.webClientId),
    },
    {
      provide: ExpirePendingDevicesUseCase,
      inject: [DEVICE_CONTEXT],
      useFactory: (context: DeviceContext) => new ExpirePendingDevicesUseCase(context),
    },
    {
      provide: ListApprovedDevicesUseCase,
      inject: [DEVICE_CONTEXT],
      useFactory: (context: DeviceContext) => new ListApprovedDevicesUseCase(context),
    },
    {
      provide: ForgetPushTokenUseCase,
      inject: [DEVICE_CONTEXT],
      useFactory: (context: DeviceContext) => new ForgetPushTokenUseCase(context),
    },
    {
      provide: RecordPushDeliveryUseCase,
      inject: [DEVICE_CONTEXT],
      useFactory: (context: DeviceContext) => new RecordPushDeliveryUseCase(context),
    },
    DeviceExpiryJob,
    {
      // Who operates this installation (plan 18, B-12): the configured `sub`s, read at boot — never
      // a claim of the token, never granted by a request.
      provide: OPERATOR_POLICY,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new ConfiguredOperators(config.diagnostics.operators),
    },
    {
      provide: IDENTITY_PROBE,
      inject: [IDENTITY_ISSUERS, LOGGER],
      useFactory: (issuers: AcceptedIssuers, logger: Logger) =>
        new DiscoveryIdentityProbe(issuers, logger),
    },
  ],
  exports: [
    AuthenticateUseCase,
    ResolveDeviceUseCase,
    // For `files`, whose every route asks it (plan 25, B-32).
    AuthorizeFolderReadUseCase,
    ExpirePendingDevicesUseCase,
    // For `notification`, which asks `auth` a question rather than reading its table.
    ListApprovedDevicesUseCase,
    ForgetPushTokenUseCase,
    // For `notification`, which hands every push's outcome back to the device (plan 17, D-05).
    RecordPushDeliveryUseCase,
    // For the gateway, whose device handshake is the last access (plan 17, D-02).
    TouchDeviceUseCase,
    // For `notification`'s test push and `audit`'s device history, which ask for one device of the
    // caller exactly as the screen reads it (plan 17, B-12, B-13).
    GetDeviceUseCase,
    // For the test push, which answers `503` before anything when no push can go out (B-12).
    PUSH_READINESS,
    // For `diagnostics`, which asks whether the caller operates the installation (plan 18, B-12).
    OPERATOR_POLICY,
    // For the health of the installation: whether the identity provider answers now (plan 18, B-25).
    IDENTITY_PROBE,
  ],
})
export class AuthModule {}
