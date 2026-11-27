import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/notifications/push_gateway.dart';
import 'package:remote_claude/core/notifications/push_providers.dart';
import 'package:remote_claude/features/device/device.dart';
import 'package:remote_claude/features/device/device_providers.dart';
import 'package:remote_claude/features/device/domain/repositories/device_repository.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_device_repository.dart';
import '../../../support/fakes/fake_push_gateway.dart';
import '../../../support/fakes/recording_writer.dart';
import '../../../support/fakes/stub_device_controller.dart';
import '../../../support/pump_app.dart';

RegisteredDevice device(DeviceStatus status) => aRegisteredDevice(status: status);

void main() {
  late AppLocalizations l10n;

  setUpAll(() async {
    l10n = await englishCatalogue();
  });

  Future<void> pumpBanner(
    WidgetTester tester,
    AsyncValue<RegisteredDevice?> value, {
    ThemeData? theme,
    bool pumpOnce = true,
  }) => tester.pumpApp(
    const DeviceStatusBanner(),
    overrides: <Override>[deviceControllerAnswering(value)],
    theme: theme,
    pumpOnce: pumpOnce,
  );

  testWidgets('says it is registering while the request is in flight', (WidgetTester tester) async {
    await pumpBanner(tester, const AsyncLoading<RegisteredDevice?>(), pumpOnce: false);

    expect(find.text(l10n.deviceStatusRegisteringTitle), findsOneWidget);
  });

  // The rule this whole banner exists for: a pending device watches and does not decide, and the
  // screen says **why**. A disabled control with no reason is a security rule that looks like a
  // bug (docs/architecture/mobile/07-auth.md).
  testWidgets('explains the pending state, in words', (WidgetTester tester) async {
    await pumpBanner(tester, AsyncData<RegisteredDevice?>(device(DeviceStatus.pending)));

    expect(find.text(l10n.deviceStatusPendingTitle), findsOneWidget);
    expect(find.text(l10n.deviceStatusPendingBody), findsOneWidget);
  });

  // Plan 17, B-15 · S-73: the code that tells this phone apart in the browser, under the reason.
  testWidgets('S-73 · shows the verification code under the reason, when there is one', (
    WidgetTester tester,
  ) async {
    await pumpBanner(
      tester,
      const AsyncData<RegisteredDevice?>(
        RegisteredDevice(
          id: 'dev_1',
          name: 'android 14',
          status: DeviceStatus.pending,
          pushEnabled: false,
          verificationCode: 'K7Q-4MZ',
        ),
      ),
    );

    expect(
      find.text('${l10n.deviceStatusPendingBody}\n\n${l10n.deviceStatusPendingCode('K7Q-4MZ')}'),
      findsOneWidget,
    );
  });

  testWidgets('says nothing at all once the device is approved', (WidgetTester tester) async {
    await pumpBanner(tester, AsyncData<RegisteredDevice?>(device(DeviceStatus.approved)));

    expect(find.byType(Card), findsNothing);
  });

  testWidgets('says nothing while nobody is signed in', (WidgetTester tester) async {
    await pumpBanner(tester, const AsyncData<RegisteredDevice?>(null));

    expect(find.byType(Card), findsNothing);
  });

  testWidgets('explains a revoked device, and what to do about it', (WidgetTester tester) async {
    await pumpBanner(tester, AsyncData<RegisteredDevice?>(device(DeviceStatus.revoked)));

    expect(find.text(l10n.deviceStatusRevokedTitle), findsOneWidget);
    expect(find.text(l10n.deviceStatusRevokedBody), findsOneWidget);
  });

  testWidgets('reads a state it does not know as one that cannot decide', (
    WidgetTester tester,
  ) async {
    await pumpBanner(tester, AsyncData<RegisteredDevice?>(device(DeviceStatus.unknown)));

    expect(find.text(l10n.deviceStatusUnknownTitle), findsOneWidget);
  });

  testWidgets('shows the translated failure when the registration could not go through', (
    WidgetTester tester,
  ) async {
    await pumpBanner(
      tester,
      const AsyncError<RegisteredDevice?>(NetworkFailure(traceId: 't'), StackTrace.empty),
    );
    // A second frame: the stub rejects on a microtask, so the first one still shows loading.
    await tester.pump();

    expect(find.text(l10n.deviceStatusUnknownTitle), findsOneWidget);
    expect(find.text(l10n.commonErrorOffline), findsOneWidget);
  });

  testWidgets('falls back to its own words for a failure that is not one of ours', (
    WidgetTester tester,
  ) async {
    await pumpBanner(tester, AsyncError<RegisteredDevice?>(StateError('boom'), StackTrace.empty));

    expect(find.text(l10n.deviceStatusUnknownBody), findsOneWidget);
  });

  // Colour comes from the scheme, never from a literal: a warning that is unreadable in the dark
  // theme is a real problem, not a cosmetic one. Two tests and not a loop, so a failure names
  // which theme it was.
  testWidgets('takes the warning colour from the light scheme', (WidgetTester tester) async {
    final ThemeData theme = AppTheme.light();
    await pumpBanner(
      tester,
      AsyncData<RegisteredDevice?>(device(DeviceStatus.revoked)),
      theme: theme,
    );

    expect(tester.widget<Icon>(find.byIcon(Icons.block)).color, theme.colorScheme.error);
  });

  testWidgets('takes the warning colour from the dark scheme', (WidgetTester tester) async {
    final ThemeData theme = AppTheme.dark();
    await pumpBanner(
      tester,
      AsyncData<RegisteredDevice?>(device(DeviceStatus.revoked)),
      theme: theme,
    );

    expect(tester.widget<Icon>(find.byIcon(Icons.block)).color, theme.colorScheme.error);
  });

  testWidgets('announces itself, so a screen reader reaches the reason', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    await pumpBanner(tester, AsyncData<RegisteredDevice?>(device(DeviceStatus.pending)));

    // The banner is one semantics container, so the title and the reason are announced together
    // — which is the point: a reason nobody hears is a disabled control with no explanation.
    final String announced = tester.getSemantics(find.text(l10n.deviceStatusPendingTitle)).label;

    expect(announced, contains(l10n.deviceStatusPendingTitle));
    expect(announced, contains(l10n.deviceStatusPendingBody));

    handle.dispose();
  });

  group('S-16 · on the session screen, a line that opens the whole explanation', () {
    testWidgets('pending: one line, and the card in a sheet', (WidgetTester tester) async {
      await tester.pumpApp(
        const DeviceStatusLine(),
        overrides: <Override>[
          deviceControllerAnswering(AsyncData<RegisteredDevice?>(device(DeviceStatus.pending))),
        ],
      );

      expect(find.text(l10n.deviceStatusPendingTitle), findsOneWidget);
      expect(find.text(l10n.deviceStatusPendingBody), findsNothing);

      await tester.tap(find.text(l10n.deviceStatusPendingTitle));
      await tester.pumpAndSettle();
      expect(find.text(l10n.deviceStatusPendingBody), findsOneWidget);
    });

    testWidgets('approved: nothing', (WidgetTester tester) async {
      await tester.pumpApp(
        const DeviceStatusLine(),
        overrides: <Override>[
          deviceControllerAnswering(AsyncData<RegisteredDevice?>(device(DeviceStatus.approved))),
        ],
      );

      expect(find.byType(Text), findsNothing);
    });
  });

  // Plan 17, F3 · S-128: approved in the browser, the banner stops saying "waiting" — no restart.
  testWidgets('stops saying pending when a push says this phone was approved', (
    WidgetTester tester,
  ) async {
    final FakePushGateway gateway = FakePushGateway();
    final FakeDeviceRepository devices = FakeDeviceRepository(
      produced: device(DeviceStatus.pending),
    )..checkedAs = device(DeviceStatus.approved);
    addTearDown(gateway.dispose);

    await tester.pumpApp(
      Consumer(
        builder: (BuildContext context, WidgetRef ref, Widget? child) {
          // Alive, as the session scope keeps it in the app.
          ref.watch(pushControllerProvider);
          return const DeviceStatusBanner();
        },
      ),
      overrides: <Override>[
        deviceControllerAnswering(AsyncData<RegisteredDevice?>(device(DeviceStatus.pending))),
        pushGatewayProvider.overrideWithValue(gateway as PushGateway),
        deviceRepositoryProvider.overrideWithValue(devices as DeviceRepository),
        deviceNameProvider.overrideWithValue('android 14'),
        appLoggerProvider.overrideWithValue(
          AppLogger(
            context: const LogContext(appVersion: '0.0.1', platform: 'android'),
            writer: RecordingWriter().writer,
          ),
        ),
      ],
    );
    // The push side subscribes once the device is known and the permission is read.
    await tester.pumpAndSettle();
    expect(find.text(l10n.deviceStatusPendingTitle), findsOneWidget);

    // Approved in the browser: from now on the server answers approved, to a check and to the
    // registration the push side re-sends when the device changes.
    devices.produced = device(DeviceStatus.approved);
    gateway.approve('dev_1');
    await tester.pumpAndSettle();

    expect(find.text(l10n.deviceStatusPendingTitle), findsNothing);
    expect(find.byType(Card), findsNothing);
  });
}
