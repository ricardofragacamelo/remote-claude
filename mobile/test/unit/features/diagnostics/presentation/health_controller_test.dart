/// The health screen's state and rhythm (plan 18, B-43, B-44, S-150…S-152).
library;

import 'package:fake_async/fake_async.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/health_controller.dart';

import '../../../../support/builders/diagnostics.dart';
import '../../../../support/fakes/diagnostics_overrides.dart';

const Failure limited = ServerFailure(
  code: 'RATE_LIMITED',
  messageKey: 'common.error.rateLimited',
  traceId: 't',
  params: <String, String>{'scope': 'health', 'retryAfterSeconds': '20'},
);

void main() {
  late DiagnosticsWorld world;

  setUp(() => world = DiagnosticsWorld());
  tearDown(() => world.dispose());

  /// Runs [body] in fake time, with the controller held as a screen holds it.
  void inTime(void Function(FakeAsync async, ProviderContainer container) body) =>
      fakeAsync((FakeAsync async) {
        final ProviderContainer container = ProviderContainer(overrides: world.overrides());
        final ProviderSubscription<HealthBoard> held = container.listen(
          healthControllerProvider,
          (_, _) {},
        );
        async.flushMicrotasks();
        body(async, container);
        held.close();
        container.dispose();
        async.flushMicrotasks();
      });

  HealthReport report(HealthStatus status) =>
      aReport(<HealthItem>[anItem('database', status: status)]);

  test('reads on opening, and keeps the report as the last good one', () {
    world.health.reads.add(() async => report(HealthStatus.ok));

    inTime((FakeAsync async, ProviderContainer container) {
      expect(container.read(healthControllerProvider).report!.status, HealthStatus.ok);
      expect(container.read(lastHealthReportProvider), isNotNull);
      expect(world.health.readCount, 1);
      expect(world.recorder.withOp('diagnostics.health'), isNotEmpty);
    });
  });

  test('S-152 · two taps are one call; a 429 keeps the button off until its Retry-After', () {
    world.health.runs.add(() async => throw limited);

    inTime((FakeAsync async, ProviderContainer container) {
      final HealthController health = container.read(healthControllerProvider.notifier);
      health.checkAgain();
      health.checkAgain();
      async.flushMicrotasks();

      expect(world.health.runCalls, hasLength(1));
      final HealthBoard board = container.read(healthControllerProvider);
      expect(board.retryAfterSeconds, 20);
      expect(board.canCheckAgainAt(DateTime.now()), isFalse);

      health.checkAgain();
      async.flushMicrotasks();
      expect(world.health.runCalls, hasLength(1));

      async.elapse(const Duration(seconds: 21));
      expect(container.read(healthControllerProvider).retryAfterSeconds, isNull);
    });
  });

  test(
    'S-150 · a backend that does not answer leaves the last report, and is asked with a backoff',
    () {
      world.health.reads
        ..add(() async => report(HealthStatus.ok))
        ..add(() async => throw const NetworkFailure(traceId: 't'))
        ..add(() async => throw const NetworkFailure(traceId: 't'));

      inTime((FakeAsync async, ProviderContainer container) {
        final HealthController health = container.read(healthControllerProvider.notifier);
        health.read();
        async.flushMicrotasks();

        HealthBoard board = container.read(healthControllerProvider);
        expect(board.unreachable, isTrue);
        expect(board.report!.status, HealthStatus.ok);
        expect(world.health.readCount, 2);

        async.elapse(healthRetryMin);
        expect(world.health.readCount, 3);
        async.elapse(const Duration(seconds: 3));
        expect(world.health.readCount, 3, reason: 'the second wait is twice the first');
        async.elapse(const Duration(seconds: 1));
        expect(world.health.readCount, 4);
        board = container.read(healthControllerProvider);
        expect(board.unreachable, isFalse);
      });
    },
  );

  test('a refusal that is an answer is the error, with no retry', () {
    world.health.reads.add(
      () async => throw const ServerFailure(
        code: 'FORBIDDEN',
        messageKey: 'common.error.forbidden',
        traceId: 't',
      ),
    );

    inTime((FakeAsync async, ProviderContainer container) {
      async.elapse(const Duration(seconds: 10));

      expect(container.read(healthControllerProvider).failure!.code, 'FORBIDDEN');
      expect(container.read(healthControllerProvider).unreachable, isFalse);
      expect(world.health.readCount, 1);
    });
  });

  test('S-151 · every minute while seen; none covered or in the background; at once on return', () {
    inTime((FakeAsync async, ProviderContainer container) {
      final HealthController health = container.read(healthControllerProvider.notifier);
      async.elapse(healthRefreshEvery);
      expect(world.health.readCount, 2);

      health.setVisible(visible: false);
      health.setVisible(visible: false);
      async.elapse(healthRefreshEvery * 2);
      expect(world.health.readCount, 2);
      health.setVisible(visible: true);

      health.lifecycleChanged(AppLifecycleState.paused);
      async.elapse(healthRefreshEvery * 2);
      expect(world.health.readCount, 2);

      health.lifecycleChanged(AppLifecycleState.resumed);
      async.flushMicrotasks();
      expect(world.health.readCount, 3);
      health.lifecycleChanged(AppLifecycleState.resumed);
      async.flushMicrotasks();
      expect(world.health.readCount, 3, reason: 'resumed while in front is not a return');

      async.elapse(healthRefreshEvery);
      expect(world.health.readCount, 4);
    });
  });

  test('one check run alone is merged in place; twice at once is one call', () {
    world.health.reads.add(() async => aReport(<HealthItem>[anItem('database'), anItem('push')]));
    world.health.runs.add(
      () async => aReport(<HealthItem>[anItem('push', status: HealthStatus.fail)]),
    );

    inTime((FakeAsync async, ProviderContainer container) {
      final HealthController health = container.read(healthControllerProvider.notifier);
      health.checkOne('push');
      health.checkOne('push');
      expect(container.read(healthControllerProvider).checkingOne, contains('push'));
      async.flushMicrotasks();

      final HealthBoard board = container.read(healthControllerProvider);
      expect(world.health.runCalls, <List<String>?>[
        <String>['push'],
      ]);
      expect(board.report!.items.map((HealthItem i) => i.status), <HealthStatus>[
        HealthStatus.ok,
        HealthStatus.fail,
      ]);
      expect(board.checkingOne, isEmpty);
    });
  });

  test('one check that fails says why', () {
    world.health.runs.add(() async => throw const NetworkFailure(traceId: 't'));

    inTime((FakeAsync async, ProviderContainer container) {
      container.read(healthControllerProvider.notifier).checkOne('push');
      async.flushMicrotasks();

      expect(container.read(healthControllerProvider).unreachable, isTrue);
      expect(container.read(healthControllerProvider).checkingOne, isEmpty);
    });
  });

  test('the backoff doubles up to its ceiling', () {
    expect(healthRetryDelay(1), const Duration(seconds: 2));
    expect(healthRetryDelay(3), const Duration(seconds: 8));
    expect(healthRetryDelay(40), healthRetryMax);
    expect(
      isUnreachable(
        const ServerFailure(code: 'SERVICE_UNAVAILABLE', messageKey: 'k', traceId: 't'),
      ),
      isTrue,
    );
  });
}
