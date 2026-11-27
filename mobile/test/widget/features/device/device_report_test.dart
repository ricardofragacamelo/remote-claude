/// The app tells the backend what the devices screen shows (plan 17, B-15) — the real controllers
/// and the real repository, over a scripted backend, the platform channel and a push gateway the
/// test drives. What reaches the wire is what is asserted.
library;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/core/device/install_id.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/navigation/deep_link_controller.dart';
import 'package:remote_claude/core/network/trace.dart';
import 'package:remote_claude/core/notifications/push_gateway.dart';
import 'package:remote_claude/core/notifications/push_providers.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/features/auth/auth_providers.dart';
import 'package:remote_claude/features/auth/domain/repositories/auth_repository.dart';
import 'package:remote_claude/features/device/data/datasources/device_api_data_source.dart';
import 'package:remote_claude/features/device/data/datasources/device_report_data_source.dart';
import 'package:remote_claude/features/device/data/repositories/device_repository_impl.dart';
import 'package:remote_claude/features/device/device.dart';
import 'package:remote_claude/features/device/device_providers.dart';
import 'package:remote_claude/features/device/domain/repositories/device_repository.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_auth_repository.dart';
import '../../../support/fakes/fake_credential_store.dart';
import '../../../support/fakes/fake_credentials.dart';
import '../../../support/fakes/fake_push_gateway.dart';
import '../../../support/fakes/recording_writer.dart';
import '../../../support/pump_app.dart';

const AppConfig _config = AppConfig(
  apiBaseUrl: 'http://localhost:3000',
  wsUrl: 'ws://localhost:3000/ws',
  oidcIssuer: 'http://localhost:8080/realms/rc',
  oidcClientId: 'remote-claude-mobile',
  oidcScopes: 'openid profile email offline_access',
  oidcRedirectUrl: 'rc://callback',
  appVersion: '0.0.2+2',
);

const MethodChannel _channel = MethodChannel('test/device/report');

/// The backend's `POST /devices` and `GET /devices`, keeping every body it was sent.
class _Backend implements DeviceApiDataSource {
  _Backend({this.code});

  /// The verification code the registration answers with, or none — a backend from before it.
  final String? code;

  final List<Map<String, Object?>> bodies = <Map<String, Object?>>[];

  Map<String, Object?> get _device => <String, Object?>{
    'id': 'dev_1',
    'name': 'android 15',
    'status': 'pending',
    'pushEnabled': false,
    'verificationCode': ?code,
  };

  @override
  Future<Object?> register(Map<String, Object?> body) async {
    bodies.add(body);
    return _device;
  }

  // The list as a backend that sends the code on the registration only would answer it.
  @override
  Future<Object?> list() async => <String, Object?>{
    'devices': <Object?>[
      <String, Object?>{..._device}..remove('verificationCode'),
    ],
  };
}

void main() {
  late AppLocalizations l10n;
  late FakePushGateway gateway;
  late _Backend backend;
  late RecordingWriter written;

  setUpAll(() async {
    l10n = await englishCatalogue();
  });

  setUp(() {
    gateway = FakePushGateway();
    written = RecordingWriter();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      _channel,
      (MethodCall call) async => <String, Object?>{'model': 'Pixel 8', 'osVersion': 'Android 15'},
    );
  });

  tearDown(() async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      _channel,
      null,
    );
    await gateway.dispose();
  });

  final DateTime issuedAt = DateTime.now().toUtc();

  List<Override> graph({String? code}) {
    backend = _Backend(code: code);
    final AppLogger logger = AppLogger(
      context: const LogContext(appVersion: '0.0.2+2', platform: 'android'),
      writer: written.writer,
    );
    addTearDown(logger.dispose);

    return <Override>[
      authRepositoryProvider.overrideWithValue(
        FakeAuthRepository(
              stored: AuthSession(
                accessToken: 'token',
                refreshToken: 'refresh',
                userId: 'user-1',
                issuedAt: issuedAt,
                expiresAt: issuedAt.add(const Duration(hours: 1)),
              ),
            )
            as AuthRepository,
      ),
      appLoggerProvider.overrideWithValue(logger),
      pushGatewayProvider.overrideWithValue(gateway as PushGateway),
      deviceNameProvider.overrideWithValue('android 15'),
      deviceRepositoryProvider.overrideWithValue(
        DeviceRepositoryImpl(
              api: backend,
              report: PlatformDeviceReportDataSource(push: gateway, channel: _channel),
              identity: DeviceIdentity(FakeCredentialStore()),
              config: _config,
              credentials: FakeCredentials(),
              logger: logger,
              traceIds: TraceIds(),
              platform: 'android',
            )
            as DeviceRepository,
      ),
    ];
  }

  /// The banner, with the push side alive as the session scope keeps it in the app.
  Future<ProviderContainer> pumpApp(WidgetTester tester, List<Override> overrides) async {
    await tester.pumpApp(
      Consumer(
        builder: (BuildContext context, WidgetRef ref, Widget? child) {
          ref.watch(pushControllerProvider);
          return const DeviceStatusBanner();
        },
      ),
      overrides: overrides,
    );
    await tester.pumpAndSettle();

    return ProviderScope.containerOf(tester.element(find.byType(DeviceStatusBanner)));
  }

  List<Object?> permissionsSent() =>
      backend.bodies.map((Map<String, Object?> body) => body['notificationPermission']).toList();

  group(
    'S-72 · the registration and every renewal carry the model, the system and the permission',
    () {
      testWidgets('the opening, the answer to the prompt and the token rotation', (
        WidgetTester tester,
      ) async {
        gateway
          ..current = PushPermission.notAsked
          ..answersRequest = PushPermission.granted;

        await pumpApp(tester, graph());

        gateway.rotate('rotated-token-QQQQQQ');
        await tester.pumpAndSettle();

        expect(backend.bodies, hasLength(3));
        for (final Map<String, Object?> body in backend.bodies) {
          expect(body['model'], 'Pixel 8');
          expect(body['osVersion'], 'Android 15');
          expect(body['appVersion'], '0.0.2+2');
        }
        // Opened before the prompt, answered at it, then the provider's rotation.
        expect(permissionsSent(), <Object?>['notAsked', 'granted', 'granted']);
        expect(backend.bodies[1]['pushToken'], 'token-abcdef');
        expect(backend.bodies[2]['pushToken'], 'rotated-token-QQQQQQ');
      });

      testWidgets('a refusal at the prompt is re-sent as denied', (WidgetTester tester) async {
        gateway
          ..current = PushPermission.notAsked
          ..answersRequest = PushPermission.denied;

        await pumpApp(tester, graph());

        expect(permissionsSent(), <Object?>['notAsked', 'denied']);
        expect(backend.bodies.last.containsKey('pushToken'), isFalse);
      });
    },
  );

  group('S-73 · the pending state shows the code the backend answered', () {
    testWidgets('the code of the registration, and still after asking again', (
      WidgetTester tester,
    ) async {
      gateway.current = PushPermission.granted;

      final ProviderContainer container = await pumpApp(tester, graph(code: 'K7Q-4MZ'));

      expect(find.text(l10n.deviceStatusPendingTitle), findsOneWidget);
      expect(find.textContaining('K7Q-4MZ'), findsOneWidget);

      // Back in the foreground, still pending: the check's answer has no code, the banner keeps it.
      await container.read(deviceControllerProvider.notifier).recheckIfPending();
      await tester.pumpAndSettle();

      expect(find.textContaining('K7Q-4MZ'), findsOneWidget);
    });

    testWidgets('a backend without the code: the reason alone, no code', (
      WidgetTester tester,
    ) async {
      gateway.current = PushPermission.granted;

      await pumpApp(tester, graph());

      // The body is the reason, exactly — nothing appended.
      expect(find.text(l10n.deviceStatusPendingBody), findsOneWidget);
    });
  });

  group('S-75 · switched off in the settings, the next opening reports denied', () {
    testWidgets('coming back to the foreground', (WidgetTester tester) async {
      gateway.current = PushPermission.granted;
      final ProviderContainer container = await pumpApp(tester, graph());
      expect(permissionsSent(), <Object?>['granted', 'granted']);

      gateway.current = PushPermission.denied;
      await container.read(pushControllerProvider.notifier).recheckIfChanged();
      await tester.pumpAndSettle();

      expect(permissionsSent().last, 'denied');
      expect(backend.bodies.last.containsKey('pushToken'), isFalse);
    });

    testWidgets('starting the app again', (WidgetTester tester) async {
      gateway.current = PushPermission.denied;

      await pumpApp(tester, graph());

      // Nothing to ask and nothing changed since the opening said it: one registration, denied.
      expect(permissionsSent(), <Object?>['denied']);
      expect(gateway.requests, 0);
    });
  });

  // S-74 · the test notification: the platform shows it; tapped, the app opens on no card.
  testWidgets('S-74 · a test notification asks nothing and opens no card', (
    WidgetTester tester,
  ) async {
    gateway.current = PushPermission.granted;
    final ProviderContainer container = await pumpApp(tester, graph());
    final int sent = backend.bodies.length;

    gateway.test('dev_1');
    await tester.pumpAndSettle();

    expect(backend.bodies, hasLength(sent));
    expect(container.read(deepLinkControllerProvider), isNull);
    expect(written.withOp('push.received').single['kind'], 'test');
  });
}
