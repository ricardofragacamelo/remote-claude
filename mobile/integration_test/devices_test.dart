/// Plan 17, F4 — the devices screen, from the phone's side: B-27 (S-116) and B-32 (S-132).
///
/// The app against the running stack, with the browser as the second client, as in the plan-02
/// suite (`permission_flow_test.dart`): what the phone tells the backend about itself, the code its
/// pending state shows beside the one the devices screen lists, a revocation made the way that
/// screen makes it, and an approval the phone finds out about without being restarted.
///
/// Two things this hermetic run cannot have, and where they are proved instead:
///
/// * **a notification that really arrives** — the stack points push at `push.invalid`. The test
///   notification reaching the tray and its tap opening the app, and the approval reaching the
///   phone by a real `deviceApproved` push, are the real-push run's
///   (`patrol_test/push_delivery_test.dart`, `pnpm test:e2e:mobile:push`). Here the approval's
///   push is **scripted**: the arrival is handed to the app on the push channel exactly as the
///   Android side hands it over (`PushEvents.emit` of `PushPayload.event`), so everything from the
///   channel to the banner is the shipped code.
/// * **the app really leaving the screen** — the lifecycle is driven through the binding, and what
///   answers it is the entry point's own [recheckOnForeground].
///
/// The plan-02 half of the regression — a pending phone still cannot decide — is the
/// `mobile-device-pending` test of `permission_flow_test.dart`, in this same run.
library;

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/app/lifecycle.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/core/notifications/platform_push_gateway.dart';
import 'package:remote_claude/core/notifications/push_gateway.dart';
import 'package:remote_claude/features/device/data/datasources/device_report_data_source.dart';
import 'package:remote_claude/features/device/device.dart';

import 'support/e2e_environment.dart';
import 'support/signed_in_app.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final BuildConfig config = e2eConfig();
  final E2eScenario report = E2eScenario.named('mobile-device-report');
  final E2eScenario approval = E2eScenario.named('mobile-device-approved');

  /// The banner that says this phone waits, on the screen the app opens on.
  Finder pendingBanner(SignedInApp app) => find.text(app.l10n.deviceStatusPendingTitle);

  /// Approved from the browser, and — for [quiet] — the app still says pending: nothing but what
  /// the test does next tells it otherwise. Without this window, a test whose push or foreground
  /// did nothing would pass on whatever else happened to ask.
  Future<SignedInApp> approvedWhileItWaits(WidgetTester tester) async {
    final SignedInApp app = await signedInApp(tester, config, approval);
    await pumpUntil(tester, () => pendingBanner(app).evaluate().isNotEmpty);

    await app.browser.approve(app.device.id);
    // A fixed window on purpose: what is asserted is that nothing happens during it.
    await tester.pump(Duration(milliseconds: approval.integer('quietMs')));

    expect(app.device.status, DeviceStatus.pending);
    expect(pendingBanner(app), findsOneWidget);

    return app;
  }

  /// The banner is gone and the phone may decide — in this same app, never restarted.
  Future<void> nowApproved(WidgetTester tester, SignedInApp app) async {
    await pumpUntil(
      tester,
      () => app.device.canDecide && pendingBanner(app).evaluate().isEmpty,
      what: () => 'the banner turning approved (the device is ${app.device.status.name})',
    );
  }

  testWidgets('${report.id} — what the phone says about itself, and the code it shows', (
    WidgetTester tester,
  ) async {
    // What this phone is, asked of the platform before anybody signs in — so the permission is
    // the one the first registration carried, before the push side asks the system for it.
    final PushPermission permission = await PlatformPushGateway().permission();
    final Map<Object?, Object?> description =
        await deviceChannel.invokeMapMethod<Object?, Object?>('describe') ??
        const <Object?, Object?>{};

    final SignedInApp app = await signedInApp(tester, config, report);
    final Map<String, Object?> row = await app.browser.listedDevice(app.device.id);

    // The model and the version are the platform's, not a fallback: the channel answered.
    expect(description['model'], isA<String>().having((String m) => m, 'model', isNotEmpty));
    expect(row['model'], description['model']);
    expect(row['osVersion'], description['osVersion']);
    expect(row['osVersion'], startsWith(report.text('osVersionPrefix')));
    expect((row['push']! as Map<String, Object?>)['osPermission'], permission.name);

    // The code is the backend's, shown as it came, and the very one the devices screen lists.
    final String? code = app.device.verificationCode;
    expect(code, matches(RegExp(report.text('codePattern'))));
    expect(row['verificationCode'], code);
    await pumpUntil(tester, () => pendingBanner(app).evaluate().isNotEmpty);
    expect(find.textContaining(code!), findsOneWidget);
    expect(app.device.canDecide, isFalse);
  });

  testWidgets('${report.id} — revoked from the devices screen, the app drops at once', (
    WidgetTester tester,
  ) async {
    final SignedInApp app = await anApprovedApp(tester, config, report);

    final Map<String, String> outcomes = await app.browser.revokeFromTheScreen(<String>[
      app.device.id,
    ]);
    expect(outcomes, <String, String>{app.device.id: report.text('revokedOutcome')});

    await toldItWasRevoked(
      tester,
      app,
      timeout: Duration(milliseconds: report.integer('dropsWithinMs')),
    );
  });

  testWidgets('${approval.id} — by the push', (WidgetTester tester) async {
    final SignedInApp app = await approvedWhileItWaits(tester);

    // What the Android side hands Dart when the backend's `deviceApproved` reaches the phone.
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
      pushEventChannel.name,
      const StandardMethodCodec().encodeSuccessEnvelope(<String, Object?>{
        'kind': PushEventKind.arrival,
        'data': <String, String>{'kind': approval.text('pushKind'), 'deviceId': app.device.id},
      }),
      (ByteData? _) {},
    );

    await nowApproved(tester, app);
  });

  testWidgets('${approval.id} — without the push, by coming back to the foreground', (
    WidgetTester tester,
  ) async {
    final SignedInApp app = await approvedWhileItWaits(tester);
    final ForegroundRecheck foreground = ForegroundRecheck(
      recheck: () => recheckOnForeground(app.container),
    );
    addTearDown(foreground.dispose);

    // The phone goes to the pocket and comes back, step by step, as the platform reports it. No
    // frame is pumped on the way: a paused app draws none, and a pump would wait for it for ever.
    for (final AppLifecycleState step in <AppLifecycleState>[
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(step);
    }

    await nowApproved(tester, app);
  });
}
