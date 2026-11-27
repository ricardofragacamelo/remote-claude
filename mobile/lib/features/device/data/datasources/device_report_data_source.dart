/// What the phone says about itself on every registration (plan 17, B-15).
///
/// The model, the operating system's version and whether the system lets the app notify — the
/// three things the devices screen needs to tell two phones apart and to say why a notification
/// did not arrive ([D-05](../../../../../docs/plans/17-devices/decisions.md#d-05--o-estado-do-push)).
/// All three are optional on the wire: a fact this phone cannot read is left out, never invented.
library;

import 'package:flutter/services.dart';
import 'package:remote_claude/core/notifications/push_gateway.dart';

/// The channel the platform describes the phone on. Named after the product, like the push one.
const MethodChannel deviceChannel = MethodChannel('remote_claude/device');

/// What this phone reports about itself, at the moment of one registration.
class DeviceReport {
  const DeviceReport({this.model, this.osVersion, this.notificationPermission});

  /// What the maker calls the phone — "Pixel 8".
  final String? model;

  /// The operating system and its version — "Android 15".
  final String? osVersion;

  /// Where the notification permission stands, in the contract's words.
  final String? notificationPermission;
}

/// Reads what this phone reports about itself.
abstract interface class DeviceReportDataSource {
  /// The report, read now: the permission may have changed since the last one.
  Future<DeviceReport> read();
}

/// The contract's word for [permission] — the enum's names are the schema's, one for one.
String notificationPermissionWord(PushPermission permission) => permission.name;

/// [value] as the contract accepts it, or `null`: blank is refused by the backend, and a phone with
/// nothing to say says nothing.
String? _reported(Object? value) =>
    value is String && value.trim().isNotEmpty ? value.trim() : null;

/// [DeviceReportDataSource] over the platform: the description from the device channel, read once
/// per run because it does not change while the app is open, and the permission from the push
/// gateway, read on every call because it does.
class PlatformDeviceReportDataSource implements DeviceReportDataSource {
  PlatformDeviceReportDataSource({required this._push, MethodChannel? channel})
    : _channel = channel ?? deviceChannel;

  final PushGateway _push;
  final MethodChannel _channel;

  Future<Map<Object?, Object?>>? _description;

  @override
  Future<DeviceReport> read() async {
    final Map<Object?, Object?> description = await (_description ??= _describe());
    final PushPermission permission = await _push.permission();

    return DeviceReport(
      model: _reported(description['model']),
      osVersion: _reported(description['osVersion']),
      notificationPermission: notificationPermissionWord(permission),
    );
  }

  Future<Map<Object?, Object?>> _describe() async {
    try {
      return await _channel.invokeMapMethod<Object?, Object?>('describe') ??
          const <Object?, Object?>{};
    } on MissingPluginException {
      // A platform that does not describe itself (iOS, a test host) registers without the two
      // optional fields — exactly what an app from before this plan does.
      return const <Object?, Object?>{};
    } on PlatformException {
      return const <Object?, Object?>{};
    }
  }
}
