/// What the phone says about itself on every registration (plan 17, B-15 · S-72).
library;

import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/notifications/push_gateway.dart';
import 'package:remote_claude/features/device/data/datasources/device_report_data_source.dart';

import '../../../../../support/fakes/fake_push_gateway.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const MethodChannel channel = MethodChannel('test/device');

  late FakePushGateway push;

  setUp(() => push = FakePushGateway());
  tearDown(() => push.dispose());

  /// Answers [answers] to every call on the channel, and counts them.
  List<MethodCall> install(Object? Function(MethodCall call) answers) {
    final List<MethodCall> calls = <MethodCall>[];

    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      channel,
      (MethodCall call) async {
        calls.add(call);
        return answers(call);
      },
    );
    addTearDown(
      () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, null),
    );

    return calls;
  }

  test('reads the model and the system version the platform described', () async {
    final List<MethodCall> calls = install(
      (MethodCall call) => <String, Object?>{'model': ' Pixel 8 ', 'osVersion': 'Android 15'},
    );
    push.current = PushPermission.granted;

    final DeviceReport report = await PlatformDeviceReportDataSource(
      push: push,
      channel: channel,
    ).read();

    expect(calls.single.method, 'describe');
    expect(report.model, 'Pixel 8');
    expect(report.osVersion, 'Android 15');
    expect(report.notificationPermission, 'granted');
  });

  test('asks the platform once, and the permission on every read', () async {
    final List<MethodCall> calls = install(
      (MethodCall call) => <String, Object?>{'model': 'Pixel 8'},
    );
    final PlatformDeviceReportDataSource source = PlatformDeviceReportDataSource(
      push: push,
      channel: channel,
    );

    push.current = PushPermission.granted;
    final DeviceReport first = await source.read();
    push.current = PushPermission.denied;
    final DeviceReport second = await source.read();

    expect(calls, hasLength(1));
    expect(first.notificationPermission, 'granted');
    expect(second.notificationPermission, 'denied');
    expect(second.model, 'Pixel 8');
  });

  test('a blank or odd value is left out, never sent empty', () async {
    install((MethodCall call) => <String, Object?>{'model': '   ', 'osVersion': 15});

    final DeviceReport report = await PlatformDeviceReportDataSource(
      push: push,
      channel: channel,
    ).read();

    expect(report.model, isNull);
    expect(report.osVersion, isNull);
    expect(report.notificationPermission, 'notAsked');
  });

  test('a platform that answers nothing describes nothing', () async {
    install((MethodCall call) => null);

    final DeviceReport report = await PlatformDeviceReportDataSource(
      push: push,
      channel: channel,
    ).read();

    expect(report.model, isNull);
    expect(report.osVersion, isNull);
  });

  test('a platform with no channel (iOS, a test host) registers without the description', () async {
    final DeviceReport report = await PlatformDeviceReportDataSource(
      push: push,
      channel: const MethodChannel('nothing/is/here'),
    ).read();

    expect(report.model, isNull);
    expect(report.osVersion, isNull);
    expect(report.notificationPermission, 'notAsked');
  });

  test('a platform that fails describes nothing, and is not a crash', () async {
    install((MethodCall call) => throw PlatformException(code: 'no'));

    final DeviceReport report = await PlatformDeviceReportDataSource(
      push: push,
      channel: channel,
    ).read();

    expect(report.model, isNull);
  });

  test('the default is the product’s own channel', () {
    expect(deviceChannel.name, 'remote_claude/device');
    expect(PlatformDeviceReportDataSource(push: push), isA<DeviceReportDataSource>());
  });

  // Every word the app can send is one the contract accepts — the schema is read, not retyped.
  test('each permission is sent as the word the contract names', () {
    final Map<String, Object?> schema =
        jsonDecode(
              File(
                '../packages/contracts/schema/commands/device-register.schema.json',
              ).readAsStringSync(),
            )
            as Map<String, Object?>;
    final Object? words =
        ((schema['properties']! as Map<String, Object?>)['notificationPermission']!
            as Map<String, Object?>)['enum'];

    expect(
      PushPermission.values.map(notificationPermissionWord).toSet(),
      (words! as List<Object?>).toSet(),
    );
  });
}
