/// The socket's edge of following the log (plan 18, B-37, S-131, S-146): the commands it sends, the
/// frames it reads, and the frames it never touches.
library;

import 'dart:convert';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/network/trace.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/diagnostics/data/datasources/log_follow_ws_data_source.dart';
import 'package:remote_claude/features/diagnostics/data/repositories/logs_repository_impl.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';

import '../../../../support/builders/diagnostics.dart';
import '../../../../support/builders/frames.dart';
import '../../../../support/fakes/fake_credentials.dart';
import '../../../../support/fakes/fake_frame_socket.dart';
import '../../../../support/fakes/recording_writer.dart';

class _Session implements SessionSubscriber {
  final List<String> events = <String>[];
  @override
  int lastSeq = 0;
  @override
  void onEvent(dynamic frame) => events.add('${frame.type}');
  @override
  void onGap(dynamic conversation) {}
}

void main() {
  late FakeFrameSocket socket;
  late WsClient client;
  late RecordingWriter recorder;
  late AppLogger logger;
  late LogFollowWsDataSource source;
  late LogFollowRepositoryImpl follows;
  late List<LogFollowUpdate> updates;

  setUp(() async {
    recorder = RecordingWriter();
    logger = AppLogger(
      context: const LogContext(appVersion: '0.0.1', platform: 'android'),
      writer: recorder.writer,
    );
    client = WsClient(
      url: Uri.parse('ws://localhost/ws'),
      credentials: FakeCredentials(),
      logger: logger,
      appVersion: '0.0.1',
      connect: (Uri _) => socket = FakeFrameSocket(),
      schedule: (void Function() body, Duration delay) => () {},
      random: Random(1),
      traceIds: TraceIds(random: Random(1)),
    );
    source = LogFollowWsDataSource(client, logger: logger);
    follows = LogFollowRepositoryImpl(source);
    updates = <LogFollowUpdate>[];
    follows.updates.listen(updates.add);
    client.connect();
    await Future<void>.delayed(Duration.zero);
    socket.deliver(connectionReady());
    await Future<void>.delayed(Duration.zero);
  });

  tearDown(() async {
    await source.dispose();
    await client.dispose();
    await logger.dispose();
  });

  Map<String, Object?> lastSent() => jsonDecode(socket.sent.last) as Map<String, Object?>;

  test('follows with the filter and the cursor, and unfollows by id', () {
    final String? id = follows.follow(const LogFilter(level: LogLevel.warn), afterCursor: 'e1.9');

    expect(id, isNotNull);
    expect(lastSent()['type'], 'diag.logs.follow');
    expect(lastSent()['payload'], <String, Object?>{
      'filter': <String, Object?>{'level': 'warn'},
      'afterCursor': 'e1.9',
    });

    expect(follows.unfollow('l_1'), isTrue);
    expect(lastSent()['type'], 'diag.logs.unfollow');
    expect(recorder.withOp('diag.logs.follow'), hasLength(2));
  });

  test('reads the ack, the batch, the reset and a refusal of its own command', () async {
    final String id = follows.follow(const LogFilter())!;

    socket
      ..deliver(
        frame(
          kind: 'ack',
          type: 'diag.logs.following',
          correlationId: id,
          payload: <String, Object?>{'followId': 'l_1'},
        ),
      )
      ..deliver(
        frame(
          kind: 'event',
          type: 'diag.logs.appended',
          seq: 1,
          payload: <String, Object?>{
            'followId': 'l_1',
            'entries': <Object?>[lineJson('e1.10', redacted: 1)],
            'lastCursor': 'e1.10',
            'gap': 4,
          },
        ),
      )
      ..deliver(
        frame(
          kind: 'event',
          type: 'diag.logs.reset',
          seq: 2,
          payload: <String, Object?>{'followId': 'l_1', 'reason': 'disabled'},
        ),
      )
      ..deliver(
        frame(
          kind: 'error',
          type: 'error',
          correlationId: 'other',
          payload: <String, Object?>{
            'code': 'DIAG_LOG_FOLLOW_LIMIT',
            'messageKey': 'diagnostics.error.followLimit',
            'params': <String, Object?>{'limit': 2},
          },
        ),
      );
    await Future<void>.delayed(Duration.zero);

    expect(updates[0], LogFollowStarted(commandId: id, followId: 'l_1'));
    final LogBatchArrived batch = updates[1] as LogBatchArrived;
    expect((batch.seq, batch.gap, batch.lastCursor), (1, 4, 'e1.10'));
    expect(batch.lines.single.redacted, 1);
    expect((updates[2] as LogFollowReset).reason, LogResetReason.disabled);
    expect((updates[3] as LogFollowRefused).failure.code, 'DIAG_LOG_FOLLOW_LIMIT');
    // What a line says never reaches the app's own log (R-02).
    expect(recorder.lines.join(), isNot(contains('slow answer')));
  });

  test('S-131 · a log frame never touches a session, and one it cannot read is dropped', () async {
    final _Session session = _Session()..lastSeq = 3;
    client.attach('s-1', session);

    socket
      ..deliver(
        frame(
          kind: 'event',
          type: 'diag.logs.appended',
          seq: 9,
          payload: <String, Object?>{'followId': 'l_9'},
        ),
      )
      ..deliver(
        frame(
          kind: 'event',
          type: 'diag.logs.reset',
          seq: 10,
          payload: <String, Object?>{'followId': 'l_9', 'reason': 'restarted'},
        ),
      )
      ..deliver(frame(kind: 'event', type: 'workspace.changed', payload: <String, Object?>{}))
      ..deliver(frame(kind: 'error', type: 'error', payload: <String, Object?>{'code': 'X'}));
    await Future<void>.delayed(Duration.zero);

    expect(updates.single, isA<LogFollowReset>());
    expect(session.events, isEmpty);
    expect(session.lastSeq, 3);
  });

  test('nothing leaves while the socket is not ready', () async {
    await client.close();

    expect(follows.follow(const LogFilter()), isNull);
    expect(follows.unfollow('l_1'), isFalse);
  });

  test('a closed source drops what still arrives', () async {
    await source.dispose();
    socket.deliver(
      frame(
        kind: 'ack',
        type: 'diag.logs.following',
        correlationId: 'x',
        payload: <String, Object?>{'followId': 'l'},
      ),
    );
    await Future<void>.delayed(Duration.zero);

    expect(updates, isEmpty);
  });
}
