/// The routes and the socket of the decision box, as the app reaches them (plan 31, B-16).
library;

import 'dart:convert';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_feed.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/network/trace.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/decision/data/datasources/decision_api_data_source.dart';
import 'package:remote_claude/features/decision/data/datasources/decision_ws_data_source.dart';
import 'package:remote_claude/features/decision/data/repositories/decision_repository_impl.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';

import '../../../../support/builders/frames.dart';
import '../../../../support/fakes/fake_credentials.dart';
import '../../../../support/fakes/fake_frame_socket.dart';
import '../../../../support/fakes/http_client.dart';
import '../../../../support/fakes/recording_writer.dart';

const String _decision =
    '{"id":"d 1","source":"explicit","sourceRef":null,"title":"Pick","context":null,'
    '"questions":[],"evidence":[],"blocks":null,"deadline":null,"onDeadline":null,'
    '"status":"open","answer":[],"answeredBy":null,"answeredFrom":null,"answeredByDeviceId":null,'
    '"answeredAt":null,"closedReason":null,"seenAt":null,"createdAt":"2026-12-06T12:00:00.000Z",'
    '"session":null,"permissionRequestId":null,"request":null}';

Map<String, Object?> _decisionMap() => jsonDecode(_decision) as Map<String, Object?>;

void main() {
  group('the routes', () {
    late ScriptedHttp http;

    setUp(() => http = ScriptedHttp());
    tearDown(() => http.dispose());

    DecisionRepositoryImpl repository() =>
        DecisionRepositoryImpl(HttpDecisionApiDataSource(http.client));

    test('reads the box, one decision, answers and marks seen', () async {
      http.adapter.body = '{"items":[$_decision],"open":1,"nextCursor":null}';
      expect((await repository().open()).open, 1);
      expect(http.adapter.requests.last.uri.queryParameters, <String, String>{'status': 'open'});

      http.adapter.body = _decision;
      expect((await repository().one('d 1')).id, 'd 1');
      expect(http.adapter.requests.last.uri.path, '/decisions/d%201');

      expect(
        (await repository().answer('d 1', const <DecisionAnswerItem>[
          DecisionAnswerItem(questionId: 'q1', selected: <String>['a']),
        ])).title,
        'Pick',
      );
      expect(http.adapter.requests.last.method, 'POST');

      http.adapter
        ..status = 204
        ..body = '';
      await repository().seen('d 1');
      expect(http.adapter.requests.last.uri.path, '/decisions/d%201/seen');
    });

    test('a body it cannot read is an unexpected failure, a refusal its own', () async {
      http.adapter.body = '{"items":"nope"}';
      await expectLater(repository().open(), throwsA(isA<UnexpectedFailure>()));
      http.adapter.body = '{"id":1}';
      await expectLater(repository().one('x'), throwsA(isA<UnexpectedFailure>()));
      await expectLater(
        repository().answer('x', const <DecisionAnswerItem>[]),
        throwsA(isA<UnexpectedFailure>()),
      );
      http.adapter
        ..status = 409
        ..body =
            '{"error":{"code":"DECISION_ALREADY_ANSWERED","messageKey":"decision.error.alreadyAnswered","traceId":"t"}}';
      await expectLater(
        repository().answer('x', const <DecisionAnswerItem>[]),
        throwsA(isA<Failure>().having((Failure f) => f.code, 'code', 'DECISION_ALREADY_ANSWERED')),
      );
    });
  });

  group('the socket', () {
    late FakeFrameSocket socket;
    late WsClient client;
    late AppLogger logger;
    late DecisionWsDataSource source;
    late List<DecisionFeedUpdate> updates;

    setUp(() async {
      logger = AppLogger(
        context: const LogContext(appVersion: '0.0.1', platform: 'android'),
        writer: RecordingWriter().writer,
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
      source = DecisionWsDataSource(client, logger: logger);
      updates = <DecisionFeedUpdate>[];
      source.updates.listen(updates.add);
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

    test(
      'follows, reads the ack and the three events, and ignores what is not of the box',
      () async {
        final String? id = source.follow();
        expect(lastSent()['type'], 'decision.follow');
        expect(await source.readiness.first, isTrue);

        socket
          ..deliver(
            frame(
              kind: 'ack',
              type: 'decision.following',
              correlationId: id,
              payload: <String, Object?>{'followId': 'f1'},
            ),
          )
          ..deliver(
            frame(
              kind: 'event',
              type: 'decision.opened',
              seq: 1,
              payload: <String, Object?>{'followId': 'f1', 'decision': _decisionMap()},
            ),
          )
          ..deliver(
            frame(
              kind: 'event',
              type: 'decision.answered',
              seq: 2,
              payload: <String, Object?>{'followId': 'f1', 'decision': _decisionMap()},
            ),
          )
          ..deliver(
            frame(
              kind: 'event',
              type: 'decision.superseded',
              seq: 3,
              payload: <String, Object?>{'followId': 'f1', 'decision': _decisionMap()},
            ),
          )
          ..deliver(
            frame(
              kind: 'event',
              type: 'decision.opened',
              seq: 4,
              payload: <String, Object?>{'followId': 'f1', 'decision': 'nope'},
            ),
          )
          ..deliver(
            frame(
              kind: 'event',
              type: 'audit.appended',
              seq: 1,
              payload: <String, Object?>{'followId': 'f1'},
            ),
          )
          ..deliver(
            frame(kind: 'event', type: 'decision.opened', seq: 5, payload: <String, Object?>{}),
          );
        await Future<void>.delayed(Duration.zero);

        expect(updates.first, isA<DecisionFollowing>());
        expect(
          updates.whereType<DecisionChanged>().map((DecisionChanged update) => update.change),
          <String>['opened', 'answered', 'superseded'],
        );
        expect(source.unfollow('f1'), isTrue);
        expect(lastSent()['type'], 'decision.unfollow');
      },
    );
  });
}
