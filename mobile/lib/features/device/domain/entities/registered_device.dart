/// This installation, as the backend sees it.
///
/// Pure Dart: no `flutter/*`, no `dio`. That is what makes the rule below testable without a
/// widget or a network. See docs/architecture/mobile/01-architecture.md.
library;

import 'package:equatable/equatable.dart';

/// Where this device is in its life, as the backend reports it.
///
/// A value the app does not know is read as [unknown] rather than throwing: an app already on a
/// store has to survive a state added after it shipped, and the safe reading of "I do not know
/// what this is" is the same as pending — watch, do not decide.
enum DeviceStatus {
  /// Registered, waiting for somebody to approve it from the browser.
  pending,

  /// May answer a permission request.
  approved,

  /// Was approved and is not any more. Terminal.
  revoked,

  /// A status this build does not know.
  unknown,
}

/// The registration of this installation.
class RegisteredDevice extends Equatable {
  const RegisteredDevice({
    required this.id,
    required this.name,
    required this.status,
    required this.pushEnabled,
    this.verificationCode,
  });

  /// The backend's id for this device, which the devices screen acts on.
  final String id;

  /// What the person sees in the approval list.
  final String name;

  final DeviceStatus status;

  /// Whether the backend holds a push token for this installation.
  final bool pushEnabled;

  /// The short code the browser shows beside this device while it waits for approval, so the
  /// person can tell it is the phone in their hand (plan 17, D-04).
  ///
  /// Computed by the backend and only shown here — the app never derives it. `null` when the
  /// backend predates it, and then the pending state simply does not show one. It recognises; it
  /// is not a secret and proves nothing.
  final String? verificationCode;

  /// This device, carrying [code] when it has none of its own.
  ///
  /// The code is derived from the installation, so it never changes: an answer that left it out
  /// (a backend that sends it on the registration only) has not taken it away.
  RegisteredDevice keepingCode(String? code) => verificationCode != null || code == null
      ? this
      : RegisteredDevice(
          id: id,
          name: name,
          status: status,
          pushEnabled: pushEnabled,
          verificationCode: code,
        );

  /// Whether this device may answer a permission request.
  ///
  /// The asymmetry this expresses is the point of the whole phase: a device that cannot decide can
  /// still **watch** a session, and the screen says why the controls are off. A disabled button
  /// with no reason is a security rule that looks like a bug
  /// (docs/architecture/mobile/07-auth.md).
  bool get canDecide => status == DeviceStatus.approved;

  @override
  List<Object?> get props => <Object?>[id, name, status, pushEnabled, verificationCode];
}
