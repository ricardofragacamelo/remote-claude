/// Reads the backend's device payload as a [RegisteredDevice] (plan 28, B-48).
///
/// Read by the generated types of the contract — after checking the shape first: the generated
/// readers assert their fields, which is right for a frame this app built and wrong for an answer
/// from the network (`mobile/lib/core/network/contracts/frame_codec.dart`). A field the contract
/// requires but this build does not carry into the entity (`platform`, `registeredAt`…) is
/// normalised to a safe value rather than costing the whole device.
///
/// This is the only file that knows both the wire and the entity. A DTO never leaves `data/`.
library;

import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/features/device/domain/entities/registered_device.dart';

/// The status named by [raw].
///
/// An unknown value is [DeviceStatus.unknown], never an exception: an app already on a store has
/// to survive a state added after it shipped, and the screen treats not-knowing exactly as it
/// treats pending — watch, do not decide.
DeviceStatus deviceStatusFrom(String raw) => switch (raw) {
  'pending' => DeviceStatus.pending,
  'approved' => DeviceStatus.approved,
  'revoked' => DeviceStatus.revoked,
  _ => DeviceStatus.unknown,
};

bool _looksLikeDevice(Map<String, Object?> payload) =>
    payload['id'] is String && payload['name'] is String && payload['status'] is String;

String _text(Object? value, [String fallback = '']) => value is String ? value : fallback;

String? _optionalText(Object? value) => value is String ? value : null;

/// [payload], with the fields the contract requires but this build never reads coerced to a value
/// that reads rather than throws — a device missing `pushEnabled` is read as not having it, never
/// as an unreadable device.
///
/// The enriched device of plan 17 (B-09) is normalised the same way: an answer from a backend
/// before it lacks every one of those fields, and one after it may grow more. The last delivery
/// is dropped outright — this build never reads it, and a malformed one must not cost the device.
Map<String, Object?> _normalized(Map<String, Object?> payload) {
  final String name = _text(payload['name']);
  final bool pushEnabled = payload['pushEnabled'] == true;
  final Object? push = payload['push'];

  return <String, Object?>{
    ...payload,
    'platform': _text(payload['platform']),
    'appVersion': _text(payload['appVersion']),
    'locale': _text(payload['locale']),
    'pushEnabled': pushEnabled,
    'registeredAt': _text(payload['registeredAt']),
    'lastSeenAt': _text(payload['lastSeenAt']),
    'approvedAt': _optionalText(payload['approvedAt']),
    'revokedAt': _optionalText(payload['revokedAt']),
    'displayName': _text(payload['displayName'], name),
    'reportedName': _text(payload['reportedName'], name),
    'label': _optionalText(payload['label']),
    'model': _optionalText(payload['model']),
    'osVersion': _optionalText(payload['osVersion']),
    'verificationCode': _text(payload['verificationCode']),
    'connected': payload['connected'] == true,
    'pendingExpiresAt': _optionalText(payload['pendingExpiresAt']),
    'inactive': payload['inactive'] == true,
    'push': <String, Object?>{
      'tokenPresent': push is Map<String, Object?> ? push['tokenPresent'] == true : pushEnabled,
      'osPermission': push is Map<String, Object?> ? _optionalText(push['osPermission']) : null,
      'lastDelivery': null,
    },
  };
}

/// The verification code in [payload], or `null` when there is none worth showing.
///
/// Read from the payload itself and not from the generated type: the code reaches the HTTP schema
/// with the backend task that computes it (plan 17, B-06), and a backend from before it simply
/// leaves the field out — which shows no code rather than failing the registration (B-15).
String? verificationCodeIn(Map<String, Object?> payload) {
  final Object? code = payload['verificationCode'];

  return code is String && code.trim().isNotEmpty ? code.trim() : null;
}

RegisteredDevice _deviceFrom({
  required String id,
  required String name,
  required String statusRaw,
  required bool pushEnabled,
  required String? verificationCode,
}) => RegisteredDevice(
  id: id,
  name: name,
  status: deviceStatusFrom(statusRaw),
  pushEnabled: pushEnabled,
  verificationCode: verificationCode,
);

/// The device in [payload], or `null` when the answer is not one.
RegisteredDevice? deviceFrom(Object? payload) {
  if (payload is! Map<String, Object?> || !_looksLikeDevice(payload)) {
    return null;
  }

  final wire.DevicePayload body = wire.DevicePayload.fromJson(_normalized(payload));

  return _deviceFrom(
    id: body.id,
    name: body.name,
    statusRaw: body.status,
    pushEnabled: body.pushEnabled,
    verificationCode: verificationCodeIn(payload),
  );
}

/// The device [deviceId] in a `GET /devices` body, or `null` when it is not there.
RegisteredDevice? deviceIn(Object? body, String deviceId) {
  final Object? devices = body is Map<String, Object?> ? body['devices'] : null;

  if (body is! Map<String, Object?> || devices is! List<Object?>) {
    return null;
  }

  final List<Map<String, Object?>> rows = devices
      .whereType<Map<String, Object?>>()
      .where(_looksLikeDevice)
      .toList(growable: false);

  final wire.DeviceListPayload list = wire.DeviceListPayload.fromJson(<String, Object?>{
    'devices': rows.map(_normalized).toList(growable: false),
    // Required since plan 17 (B-09), and never read by this build.
    'pushConfigured': body['pushConfigured'] == true,
  });

  for (final (int index, wire.Device device) in list.devices.indexed) {
    if (device.id == deviceId) {
      return _deviceFrom(
        id: device.id,
        name: device.name,
        statusRaw: device.status,
        pushEnabled: device.pushEnabled,
        verificationCode: verificationCodeIn(rows[index]),
      );
    }
  }

  return null;
}
