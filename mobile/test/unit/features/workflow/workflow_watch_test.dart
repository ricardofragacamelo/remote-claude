/// The one watch of the runs (plan 32, B-40, D-65): asked once the socket is ready, its events in
/// order, stale on a hole or a watch taken again, and never left behind on the server.
library;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_watch.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';

import '../../../support/fakes/fake_workflow_feed.dart';
import '../../../support/fakes/recording_writer.dart';

Future<void> _settle() => Future<void>.delayed(Duration.zero);

DefinitionChanged _event(int seq, {String watchId = 'w1'}) =>
    DefinitionChanged(watchId: watchId, seq: seq, workflowId: 'wf-1');

void main() {
  late FakeWorkflowFeed feed;
  late RecordingWriter recorder;
  late WorkflowWatch watch;
  late List<WorkflowSignal> signals;

  setUp(() {
    feed = FakeWorkflowFeed();
    recorder = RecordingWriter();
    watch = WorkflowWatch(
      feed,
      logger: AppLogger(
        context: const LogContext(appVersion: '1.0.0', platform: 'android'),
        writer: recorder.writer,
      ),
    );
    signals = <WorkflowSignal>[];
    watch.signals.listen(signals.add);
  });

  tearDown(() => watch.dispose());

  test('asks once the socket is ready, and only while held — S-208', () async {
    await _settle();
    expect(feed.watches, 0);

    final void Function() release = watch.retain();
    final void Function() second = watch.retain();
    await _settle();
    expect(feed.watches, 1);

    feed.watching('w1');
    await _settle();
    expect(watch.watchId, 'w1');

    release();
    release();
    expect(feed.unwatched, isEmpty);
    second();
    expect(feed.unwatched, <String>['w1']);
    expect(watch.watchId, isNull);
  });

  test(
    'a socket not ready yet is asked when it is; one that cannot send waits for the next',
    () async {
      feed.status = ConnectionStatus.connecting;
      watch.retain();
      await _settle();
      expect(feed.watches, 0);

      feed.nextCommandId = null;
      feed.move(ConnectionStatus.ready);
      await _settle();
      expect(feed.watches, 1);

      feed
        ..nextCommandId = 'cmd-2'
        ..move(ConnectionStatus.reconnecting)
        ..move(ConnectionStatus.ready);
      await _settle();
      expect(feed.watches, 2);
    },
  );

  test('hands the events over in order, and a hole says stale — S-208, S-209', () async {
    watch.retain();
    await _settle();
    feed
      ..watching('w1')
      ..receive(_event(1))
      ..receive(_event(2))
      ..receive(_event(4))
      ..receive(_event(5));
    await _settle();

    expect(signals.whereType<WorkflowApplied>().map((WorkflowApplied s) => s.event.seq), <int>[
      1,
      2,
      5,
    ]);
    expect(signals.whereType<WorkflowStale>(), hasLength(1));
    expect(recorder.lines.any((String line) => line.contains('"reason":"gap"')), isTrue);
  });

  test('ignores an ack it did not ask for and the events of another watch', () async {
    watch.retain();
    await _settle();
    feed
      ..watching('other', commandId: 'cmd-x')
      ..receive(_event(1))
      ..watching('w1')
      ..receive(_event(1, watchId: 'other'))
      ..receive(_event(1));
    await _settle();

    expect(watch.watchId, 'w1');
    expect(signals, hasLength(1));
    expect(signals.single, isA<WorkflowApplied>());
  });

  test(
    'the socket back, the watch is taken again and what is on screen is stale — S-209',
    () async {
      watch.retain();
      await _settle();
      feed.watching('w1');
      await _settle();
      expect(signals, isEmpty);

      feed.move(ConnectionStatus.reconnecting);
      await _settle();
      expect(watch.watchId, isNull);

      feed
        ..nextCommandId = 'cmd-2'
        ..move(ConnectionStatus.ready);
      await _settle();
      expect(feed.watches, 2);
      feed
        ..watching('w2', commandId: 'cmd-2')
        ..receive(_event(1, watchId: 'w2'));
      await _settle();

      expect(signals.first, isA<WorkflowStale>());
      expect(signals.last, isA<WorkflowApplied>());
      expect(recorder.lines.any((String line) => line.contains('"reason":"rewatched"')), isTrue);
    },
  );

  test('let go before the ack, it still lets the watch go once the ack arrives — D-65', () async {
    final void Function() release = watch.retain();
    await _settle();
    release();
    expect(feed.unwatched, isEmpty);

    feed.watching('w1');
    await _settle();
    expect(feed.unwatched, <String>['w1']);
    expect(watch.watchId, isNull);

    // Nothing is listened to any more: a later ack is nobody's.
    feed.watching('w9');
    await _settle();
    expect(feed.unwatched, <String>['w1']);
  });

  test('held again before the ack, the ack on its way is the watch', () async {
    final void Function() release = watch.retain();
    await _settle();
    release();
    watch.retain();
    feed.watching('w1');
    await _settle();

    expect(feed.unwatched, isEmpty);
    expect(watch.watchId, 'w1');
    expect(feed.watches, 1);
  });

  test('let go before the ack and the socket dropped: nothing is left to let go', () async {
    final void Function() release = watch.retain();
    await _settle();
    release();
    feed.move(ConnectionStatus.reconnecting);
    await _settle();
    feed.move(ConnectionStatus.ready);
    await _settle();

    expect(feed.unwatched, isEmpty);
    expect(feed.watches, 1);
  });

  test(
    'let go with nothing asked, it only stops listening; disposed, it lets the watch go',
    () async {
      feed.status = ConnectionStatus.connecting;
      watch.retain()();
      await _settle();
      expect(feed.unwatched, isEmpty);

      feed.status = ConnectionStatus.ready;
      watch.retain();
      await _settle();
      feed.watching('w1');
      await _settle();
      await watch.dispose();
      expect(feed.unwatched, <String>['w1']);
    },
  );

  test('the provider holds one watch for the app, and lets it go with the container', () async {
    final ProviderContainer container = ProviderContainer(
      overrides: <Override>[
        workflowWsDataSourceProvider.overrideWithValue(feed),
        appLoggerProvider.overrideWithValue(
          AppLogger(
            context: const LogContext(appVersion: '1.0.0', platform: 'android'),
            writer: RecordingWriter().writer,
          ),
        ),
      ],
    );
    final WorkflowWatch shared = container.read(workflowWatchProvider);
    expect(container.read(workflowWatchProvider), same(shared));
    shared.retain();
    await _settle();
    feed.watching('w1');
    await _settle();
    container.dispose();
    await _settle();
    expect(feed.unwatched, <String>['w1']);
  });
}
