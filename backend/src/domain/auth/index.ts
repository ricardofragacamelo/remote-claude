/** Public surface of the `auth` domain. */
export { UserId } from './value-objects/user-id.value-object';
export type { Principal } from './value-objects/principal.value-object';
export {
  assertRecentlyAuthenticated,
  isRecentlyAuthenticated,
  STEP_UP_CLOCK_TOLERANCE_MS,
} from './services/step-up.service';
export type { StepUpCaller } from './services/step-up.service';
export { isWebOrigin } from './services/origin.service';
export { Device, INACTIVE_DEVICE_AFTER_MS, PENDING_DEVICE_TTL_MS } from './entities/device.entity';
export type {
  DevicePushDelivery,
  DeviceRefresh,
  DeviceRegistration,
  DeviceSnapshot,
} from './entities/device.entity';
export { DeviceLabel, DEVICE_LABEL_MAX_LENGTH } from './value-objects/device-label.value-object';
export {
  deriveVerificationCode,
  VERIFICATION_CODE_ALPHABET,
  VERIFICATION_CODE_LENGTH,
  verificationCodeOf,
} from './services/verification-code.service';
export {
  DeviceLocale,
  DEVICE_LOCALES,
  FALLBACK_DEVICE_LOCALE,
} from './value-objects/device-locale.value-object';
export type { DeviceLocaleValue } from './value-objects/device-locale.value-object';
export {
  DEVICE_NOTIFICATION_PERMISSIONS,
  DEVICE_PLATFORMS,
  DEVICE_PUSH_OUTCOMES,
  DEVICE_STATUSES,
  isDeviceNotificationPermission,
  isDevicePlatform,
  isDevicePushOutcome,
  isDeviceStatus,
} from './value-objects/device-status.value-object';
export type {
  DeviceNotificationPermission,
  DevicePlatform,
  DevicePushOutcome,
  DeviceStatus,
} from './value-objects/device-status.value-object';
export { DeviceApprovalForbiddenError } from './errors/device-approval-forbidden.error';
export { DeviceNotFoundError } from './errors/device-not-found.error';
export { DeviceRenameForbiddenError } from './errors/device-rename-forbidden.error';
export { DeviceNotRegisteredError } from './errors/device-not-registered.error';
export { DeviceRevokedError } from './errors/device-revoked.error';
export { InvalidDeviceLabelError } from './errors/invalid-device-label.error';
export type { DeviceLabelViolation } from './errors/invalid-device-label.error';
export { StepUpRequiredError } from './errors/step-up-required.error';
export { InvalidUserIdError } from './errors/invalid-user-id.error';
export { TokenExpiredError } from './errors/token-expired.error';
export { UnauthenticatedError } from './errors/unauthenticated.error';
