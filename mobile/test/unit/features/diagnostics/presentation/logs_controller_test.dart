/// The logs screen's state: pages, the follow and its edges (plan 18, B-37, B-39, S-138…S-141,
/// S-146).
library;

import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/logs_controller.dart';

import '../../../../support/builders/diagnostics.dart';
import '../../../../support/fakes/diagnostics_overrides.dart';

const Failure followLimit = ServerFailure(
  code: 'DIAG_LOG_FOLLOW_LIMIT',
  messageKey: 'diagnostics.error.followLimit',
  traceId: 't',
  params: <String, String>{'limit': '2'},
);

void main() {
  late DiagnosticsWorld world;
  late ProviderContainer container;
  const LogFilter filter = LogFilter(level: LogLevel.warn);

  setUp(() {
    world = DiagnosticsWorld();
    world.logs.page0 = () async => aPage(<String>['e1.1', 'e1.2'], prevCursor: 'e1.1');
    container = ProviderContainer(overrides: world.overrides());
    addTearDown(container.dispose);
    addTearDown(world.dispose);
  });

  LogsControllerProvider provider([LogFilter f = filter]) => logsControllerProvider(f);
  LogsController logs([LogFilter f = filter]) => container.read(provider(f).notifier);
  LogsBoard board([LogFilter f = filter]) => container.read(provider(f));
  Future<void> settle() => Future<void>.delayed(Duration.zero);

  Future<void> open([LogFilter f = filter]) async {
    final ProviderSubscription<LogsBoard> held = container.listen(provider(f), (_, _) {});
    addTearDown(held.close);
    await settle();
    await settle();
  }

  Future<void> live() async {
    logs().setFollowing(on: true);
    world.follows.ack('l_1');
    await settle();
  }

  LogBatchArrived batch(int seq, List<String> cursors, {int gap = 0, String followId = 'l_1'}) =>
      LogBatchArrived(
        followId: followId,
        seq: seq,
        lines: <LogLine>[for (final String c in cursors) aLine(c)],
        lastCursor: cursors.isEmpty ? 'e1.x' : cursors.last,
        gap: gap,
      );

  List<String> cursors() => board().view.lines.map((LogLine l) => l.cursor).toList();

  test('S-138 · reads the first page of the filter, and nothing is followed until asked', () async {
    await open();

    expect(board().view.status, LogViewStatus.ready);
    expect(cursors(), <String>['e1.1', 'e1.2']);
    expect(world.logs.pageReads.single.$1, filter);
    expect(world.follows.follows, isEmpty);
    expect(board().tail, TailStatus.off);
  });

  test('S-139 · an answer for the filter before the change is dropped', () async {
    final Completer<LogPage> slow = Completer<LogPage>();
    world.logs.pages[filter] = () => slow.future;
    const LogFilter other = LogFilter(module: 'session');
    world.logs.pages[other] = () async => aPage(<String>['m1']);
    await open();

    logs().setFilter(other);
    logs().setFilter(other);
    await settle();
    slow.complete(aPage(<String>['stale']));
    await settle();

    expect(board().filter, other);
    expect(cursors(), <String>['m1']);
    expect(world.logs.pageReads.map((r) => r.$1), <LogFilter>[filter, other]);
  });

  test('follows from the page\'s last cursor, and lines join at the end once', () async {
    await open();
    logs().setFollowing(on: true);

    expect(world.follows.follows.single.$3, 'e1.2');
    expect(board().tail, TailStatus.starting);

    world.follows
      ..ack('l_1')
      ..emit(batch(1, <String>['e1.2', 'e1.3']))
      ..emit(batch(1, <String>['e1.3']))
      ..emit(batch(2, <String>['e1.4'], gap: 5))
      ..emit(batch(3, <String>['e9'], followId: 'other'));
    await settle();

    expect(board().tail, TailStatus.live);
    expect(cursors(), <String>['e1.1', 'e1.2', 'e1.3', 'e1.4']);
    expect(board().view.rows.whereType<GapRow>().single.count, 5);
    expect(board().view.received, 2);
  });

  test('a hole in the seq reads the page again and follows anew — never a patch', () async {
    await open();
    await live();

    world.follows.emit(batch(2, <String>['e1.9']));
    await settle();
    await settle();

    expect(world.follows.unfollows, contains('l_1'));
    expect(world.logs.pageReads, hasLength(2));
    expect(cursors(), isNot(contains('e1.9')));
    expect(world.follows.follows, hasLength(2));
  });

  test(
    'S-146 · the socket goes: the bar says so, and the follow is sent again from the last cursor',
    () async {
      await open();
      await live();
      world.follows.emit(batch(1, <String>['e1.3']));
      await settle();

      world.move(ConnectionStatus.reconnecting);
      await settle();
      expect(board().tail, TailStatus.interrupted);

      world.move(ConnectionStatus.ready);
      await settle();
      expect(world.follows.follows.last.$3, 'e1.3');
      expect(board().tail, TailStatus.starting);
      expect(world.follows.unfollows, isEmpty);
    },
  );

  test(
    'S-140 · the background lets go, and the foreground follows again without duplicates',
    () async {
      await open();
      await live();
      world.follows.emit(batch(1, <String>['e1.3']));
      await settle();

      logs().lifecycleChanged(AppLifecycleState.paused);
      expect(world.follows.unfollows, <String>['l_1']);
      expect(board().tail, TailStatus.off);

      logs().lifecycleChanged(AppLifecycleState.inactive);
      logs().lifecycleChanged(AppLifecycleState.resumed);
      expect(world.follows.follows.last.$3, 'e1.3');
      world.follows
        ..ack('l_2')
        ..emit(batch(1, <String>['e1.3', 'e1.4'], followId: 'l_2'));
      await settle();

      expect(cursors(), <String>['e1.1', 'e1.2', 'e1.3', 'e1.4']);
    },
  );

  test('S-141 · a refusal is said and never retried on its own; "try again" sends it', () async {
    await open();
    logs().setFollowing(on: true);
    world.follows.emit(
      LogFollowRefused(commandId: world.follows.lastCommand, failure: followLimit),
    );
    await settle();

    expect(board().tail, TailStatus.refused);
    expect(board().tailFailure, followLimit);

    world.move(ConnectionStatus.reconnecting);
    world.move(ConnectionStatus.ready);
    await settle();
    expect(world.follows.follows, hasLength(1));
    expect(board().tail, TailStatus.refused);

    logs().retryFollow();
    expect(world.follows.follows, hasLength(2));
    expect(board().tailFailure, isNull);
  });

  test('the backend restarting is a divider; the buffer switched off ends the follow', () async {
    await open();
    await live();

    world.follows
      ..emit(const LogFollowReset(followId: 'l_1', seq: 1, reason: LogResetReason.restarted))
      ..emit(const LogFollowReset(followId: 'l_1', seq: 2, reason: LogResetReason.disabled));
    await settle();

    expect(board().view.rows.whereType<ResetRow>(), hasLength(2));
    expect(board().tail, TailStatus.ended);
  });

  test('switching off before the ack lets the subscription go when the ack comes', () async {
    await open();
    logs().setFollowing(on: true);
    final String asked = world.follows.lastCommand;
    logs().setFollowing(on: false);

    world.follows
      ..emit(LogFollowStarted(commandId: asked, followId: 'l_late'))
      ..emit(const LogFollowRefused(commandId: 'nobody', failure: followLimit));
    await settle();

    expect(world.follows.unfollows, <String>['l_late']);
    expect(board().tail, TailStatus.off);
  });

  test('a follow that did not leave says the socket is down', () async {
    await open();
    world.follows.accepts = false;

    logs().setFollowing(on: true);

    expect(board().tail, TailStatus.interrupted);
  });

  test('older lines go in front; a failure stays beside them', () async {
    world.logs.olderAnswer = () async => aPage(<String>['e0.9']);
    await open();

    await logs().loadOlder();
    expect(cursors().first, 'e0.9');
    expect(world.logs.pageReads.last.$2, 'e1.1');

    world.logs.olderAnswer = () async => throw const NetworkFailure(traceId: 't');
    await logs().loadOlder();
    expect(
      board().olderFailure,
      isNull,
      reason: 'the oldest held was reached: nothing more to ask',
    );
  });

  test('older lines that fail say why', () async {
    world.logs.olderAnswer = () async => throw const NetworkFailure(traceId: 't');
    await open();

    await logs().loadOlder();

    expect(board().olderFailure, isA<NetworkFailure>());
    expect(board().loadingOlder, isFalse);
  });

  test('S-138 · a first page that fails is the error state, and reload reads again', () async {
    world.logs.page0 = () async => throw const NetworkFailure(traceId: 't');
    await open();
    expect(board().view.status, LogViewStatus.failed);

    world.logs.page0 = () async => aPage(<String>['e1.1']);
    logs().reload();
    await settle();
    expect(cursors(), <String>['e1.1']);
  });

  test('a buffer switched off is never followed', () async {
    world.logs.page0 = () async => aPage(<String>[], disabled: true);
    await open();

    logs().setFollowing(on: true);

    expect(world.follows.follows, isEmpty);
    expect(board().view.disabled, isTrue);
  });

  test('leaving the screen lets the subscription go', () async {
    await open();
    await live();

    container.dispose();

    expect(world.follows.unfollows, <String>['l_1']);
  });
}
