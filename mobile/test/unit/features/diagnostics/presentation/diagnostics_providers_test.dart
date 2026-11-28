/// The capabilities, the level, the trace, the shares and the round trip (plan 18, B-37, B-40,
/// B-45, S-137, S-143, S-144, S-154, S-155, S-156).
library;

import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/network/connection_stats.dart';
import 'package:remote_claude/core/network/trace.dart';
import 'package:remote_claude/core/network/trace_provider.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/diagnostic_report.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/trace_chain.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/backend_level_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/log_capabilities_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/round_trip_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/share_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/trace_controller.dart';
import 'package:remote_claude/features/session/session_providers.dart';
import 'package:remote_claude/features/auth/auth.dart';

import '../../../../support/builders/diagnostics.dart';
import '../../../../support/builders/frames.dart';
import '../../../../support/fakes/diagnostics_overrides.dart';
import '../../../../support/fakes/fake_credentials.dart';
import '../../../../support/fakes/fake_frame_socket.dart';
import '../../../../support/fakes/fake_session_repository.dart';

class _Words implements ReportWords {
  @override
  String get heading => 'Report';
  @override
  String generated(String at) => at;
  @override
  String versions(String app, String backend) => '$app $backend';
  @override
  String summary(String status, String at) => status;
  @override
  String get checks => 'Checks';
  @override
  String get lines => 'Lines';
  @override
  String checkText(HealthItem item) => item.id;
}

void main() {
  late DiagnosticsWorld world;
  late FakeSessionRepository sessions;
  late ProviderContainer container;

  setUp(() {
    world = DiagnosticsWorld();
    sessions = FakeSessionRepository();
    container = ProviderContainer(
      overrides: <Object>[
        ...world.overrides(),
        sessionRepositoryProvider.overrideWithValue(sessions),
        traceIdsProvider.overrideWithValue(TraceIds()),
        wsClientProvider.overrideWithValue(
          WsClient(
            url: Uri.parse('ws://localhost/ws'),
            credentials: FakeCredentials(),
            logger: world.logger,
            appVersion: '0.0.1',
            connect: (Uri _) => FakeFrameSocket(),
          ),
        ),
      ].cast(),
    );
    addTearDown(container.dispose);
    addTearDown(world.dispose);
    addTearDown(sessions.dispose);
  });

  Future<void> settle() => Future<void>.delayed(Duration.zero);

  test('S-137 · the capabilities are asked again when somebody else signs in', () async {
    final ProviderSubscription<AsyncValue<LogCapabilities>> held = container.listen(
      logCapabilitiesControllerProvider,
      (_, _) {},
    );
    addTearDown(held.close);
    expect((await container.read(logCapabilitiesControllerProvider.future)).operator, isTrue);
    await settle();
    final int before = world.logs.capabilityReads;

    (container.read(authControllerProvider.notifier) as StubAuth).become(signedInAs('someone'));
    await settle();
    await container.read(logCapabilitiesControllerProvider.future);

    expect(world.logs.capabilityReads, before + 1);
  });

  test('S-143 · raising and putting back the level, and a refusal said', () async {
    final ProviderSubscription<AsyncValue<BackendLevel>> held = container.listen(
      backendLevelControllerProvider,
      (_, _) {},
    );
    addTearDown(held.close);
    await container.read(backendLevelControllerProvider.future);
    final BackendLevelController level = container.read(backendLevelControllerProvider.notifier);

    expect(await level.raise(LogLevel.debug), isNull);
    expect(container.read(backendLevelControllerProvider).value!.isChanged, isTrue);
    expect(await level.revert(), isNull);
    expect(container.read(backendLevelControllerProvider).value!.isChanged, isFalse);

    world.logs.failure = const ServerFailure(
      code: 'FORBIDDEN',
      messageKey: 'common.error.forbidden',
      traceId: 't',
    );
    expect((await level.raise(LogLevel.trace))!.code, 'FORBIDDEN');
    expect(world.logs.levelChanges, <LogLevel?>[LogLevel.debug, null]);
  });

  test('S-142 · the chain of a trace, by layer', () async {
    world.logs.traceAnswer = () async => LogTrace(
      traceId: 't',
      lines: <LogLine>[aLine('1', op: 'db.query')],
      pairs: const <TracePair>[],
    );

    final TraceChain chain = await container.read(logTraceProvider('t').future);

    expect(chain.groups.single.layer, TraceLayer.database);

    world.logs.traceAnswer = () async => throw const NetworkFailure(traceId: 't');
    await expectLater(container.read(logTraceProvider('u').future), throwsA(isA<NetworkFailure>()));
  });

  group('shares', () {
    ShareController share() => container.read(shareControllerProvider.notifier);
    ShareState state() => container.read(shareControllerProvider);

    setUp(() {
      final ProviderSubscription<ShareState> held = container.listen(
        shareControllerProvider,
        (_, _) {},
      );
      addTearDown(held.close);
    });

    test('S-144 · the export goes to the sheet as a .jsonl of the same filter', () async {
      await share().exportLogs(const LogFilter(traceId: 't'));

      expect(world.logs.exports.single, const LogFilter(traceId: 't'));
      expect(world.sharer.files.single, (
        '/cache/share/backend-log.jsonl',
        'backend-log.jsonl',
        'application/x-ndjson',
      ));
      expect(state(), const ShareState());
    });

    test('an export refused is said; a sheet that did not open is said', () async {
      world.logs.failure = const ServerFailure(
        code: 'SERVICE_UNAVAILABLE',
        messageKey: 'diagnostics.error.trailUnavailable',
        traceId: 't',
      );
      await share().exportLogs(const LogFilter());
      expect(state().failure!.code, 'SERVICE_UNAVAILABLE');

      world.logs.failure = null;
      world.sharer.outcome = const ShareFailed('no');
      await share().exportLogs(const LogFilter());
      expect(state().sheetFailed, isTrue);
    });

    test(
      'S-156 · an operator\'s report carries the last warnings; anybody else\'s asks for none',
      () async {
        world.logs.page0 = () async => LogPage(
          lines: <LogLine>[
            for (int i = 0; i < 60; i += 1) aLine('e$i', level: LogLevel.warn, msg: 'line $i'),
          ],
        );
        final HealthReport report = aReport(<HealthItem>[anItem('database')]);

        await share().shareReport(
          report: report,
          operator: false,
          appVersion: '0.0.2',
          backendVersion: '1.0',
          words: _Words(),
          asJson: true,
        );
        expect(world.logs.pageReads, isEmpty);
        expect(jsonDecode(world.sharer.contents.single.$1), isNot(contains('lines')));

        await share().shareReport(
          report: report,
          operator: true,
          appVersion: '0.0.2',
          backendVersion: null,
          words: _Words(),
          asJson: false,
        );
        expect(world.logs.pageReads.single.$1, const LogFilter(level: LogLevel.warn));
        expect(world.sharer.texts.single.$2, 'Report');
        expect(world.sharer.texts.single.$1, contains('line 59'));
        expect(world.sharer.texts.single.$1, isNot(contains('line 9\n')));
      },
    );

    test('a second share while one is on its way does nothing', () async {
      final Future<void> first = share().exportLogs(const LogFilter());
      await share().exportLogs(const LogFilter());
      await first;

      expect(world.logs.exports, hasLength(1));
    });
  });

  test(
    'S-154 · a round trip is timed by its own nonce, and the history keeps the last ones',
    () async {
      final ProviderSubscription<RoundTripBoard> held = container.listen(
        roundTripControllerProvider,
        (_, _) {},
      );
      addTearDown(held.close);
      await settle();
      final RoundTripController trips = container.read(roundTripControllerProvider.notifier);

      trips.ping();
      trips.ping();
      expect(sessions.pings, hasLength(1));
      expect(container.read(roundTripControllerProvider).sending, isTrue);

      sessions.emit(
        arrivalOf(diagPong(sessionId: 'ses-1', seq: 1, nonce: sessions.pings.single, pingCount: 3)),
      );
      await settle();

      final RoundTrip trip = container.read(roundTripControllerProvider).trips.single;
      expect(trip.took, isNotNull);
      expect(trip.pingCount, 3);

      sessions.accepts = false;
      trips.ping();
      expect(container.read(roundTripControllerProvider).notSent, isTrue);
    },
  );

  test('S-155 · the facts of the socket, read again at each change of the connection', () async {
    final ProviderSubscription<ConnectionStats> held = container.listen(
      connectionStatsProvider,
      (_, _) {},
    );
    addTearDown(held.close);

    expect(container.read(connectionStatsProvider), isA<ConnectionStats>());
    final ProviderSubscription<bool> ready = container.listen(socketReadyProvider, (_, _) {});
    addTearDown(ready.close);
    await settle();
    expect(container.read(socketReadyProvider), isTrue);

    world.move(ConnectionStatus.reconnecting);
    await settle();
    expect(container.read(socketReadyProvider), isFalse);
  });
}
