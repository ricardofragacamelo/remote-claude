import type {
  AuditEventFact,
  Device as ContractDevice,
  DeviceHistoryPayload,
  DeviceHistoryPayloadAnswersItem,
  DeviceRevocationsPayloadResultsItem,
  DeviceTestPushPayload,
} from '@remote-claude/contracts';

/** Where a device is in its life. `revoked` is terminal: bringing one back is registering again. */
export type DeviceStatus = ContractDevice['status'];

/**
 * One installation of the app, as the screen knows it (`GET /devices` and friends).
 *
 * There is no push token here, and there never will be: the backend does not send one. The screen
 * needs to know **whether** a device can be reached, and why not — not with what.
 */
export type Device = ContractDevice;

/** The devices of the signed-in person, and whether this server can send a push at all. */
export interface DeviceRoster {
  readonly devices: readonly Device[];
  readonly pushConfigured: boolean;
}

/** One page of a device's history: every fact about it, and a page of the answers given from it. */
export type DeviceHistoryPage = DeviceHistoryPayload;

/** One fact about a device on the trail — registered, approved, renamed, tested, revoked, expired. */
export type DeviceFact = AuditEventFact;

/** One answer to a permission request given from the device. */
export type DeviceAnswer = DeviceHistoryPayloadAnswersItem;

/** What happened to one device of a revocation batch — `error` only for `notFound` and `failed`. */
export type DeviceRevocation = DeviceRevocationsPayloadResultsItem;

/** A test notification the provider took. It does not say anybody saw it. */
export type TestPushReceipt = DeviceTestPushPayload;
