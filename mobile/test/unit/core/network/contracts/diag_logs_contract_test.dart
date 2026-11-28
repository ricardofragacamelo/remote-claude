/// The frames of following the backend's log, as the app reads them — generated from the same
/// schema as the TypeScript guards (plan 18, B-04, S-132). A frame of `diag.logs.*` the schema
/// lost, or the Dart never regenerated, fails here before it fails on a phone.
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart';

Map<String, Object?> _entry({String cursor = 'e1.42'}) => <String, Object?>{
  'cursor': cursor,
  'time': '2026-11-28T12:00:00.000Z',
  'level': 'debug',
  'service': 'backend',
  'module': 'session',
  'op': 'ws.inbound',
  'msg': 'frame received',
  'traceId': '9f2c1e5a-0000-4000-8000-000000000000',
  'fields': <String, Object?>{'connectionId': 'c1'},
  'redacted': 1,
  'truncated': false,
  'unparsed': false,
  'extraFromALaterRelease': true,
};

void main() {
  group('the live log — plan 18, S-132', () {
    test('every frame of diag.logs.* is a frame type of the contract', () {
      expect(
        frameTypes,
        containsAll(<String>[
          diagLogsFollowType,
          diagLogsUnfollowType,
          diagLogsFollowingType,
          diagLogsAppendedType,
          diagLogsResetType,
        ]),
      );
      expect(diagLogsFollowKind, 'command');
      expect(diagLogsUnfollowKind, 'command');
      expect(diagLogsFollowingKind, 'ack');
      expect(diagLogsAppendedKind, 'event');
      expect(diagLogsResetKind, 'event');
    });

    test('a batch of lines reads, line by line, and ignores a field it never heard of', () {
      final DiagLogsAppendedPayload batch = DiagLogsAppendedPayload.fromJson(<String, Object?>{
        'followId': 'l_1',
        'entries': <Object?>[_entry(), _entry(cursor: 'e1.43')],
        'lastCursor': 'e1.43',
        'gap': 3,
      });

      expect(batch.followId, 'l_1');
      expect(batch.entries.map((LogEntry line) => line.cursor), <String>['e1.42', 'e1.43']);
      expect(batch.entries.first.redacted, 1);
      expect(batch.entries.first.fields, <String, Object?>{'connectionId': 'c1'});
      expect(batch.lastCursor, 'e1.43');
      expect(batch.gap, 3);
    });

    test('a batch with no gap round-trips without inventing one', () {
      final Map<String, Object?> json = <String, Object?>{
        'followId': 'l_1',
        'entries': <Object?>[],
        'lastCursor': 'e1.42',
      };

      expect(DiagLogsAppendedPayload.fromJson(json).toJson(), json);
    });

    test('the follow, the ack, the reset and the unfollow round-trip', () {
      final Map<String, Object?> follow = <String, Object?>{
        'filter': <String, Object?>{
          'level': 'warn',
          'levels': <String>['error'],
          'q': 'timeout !ping',
        },
        'afterCursor': 'e1.42',
      };
      final DiagLogsFollowPayload parsed = DiagLogsFollowPayload.fromJson(follow);

      expect(parsed.filter?.level, 'warn');
      expect(parsed.filter?.levels, <String>['error']);
      expect(parsed.afterCursor, 'e1.42');
      expect(DiagLogsFollowPayload.fromJson(<String, Object?>{}).filter, isNull);
      expect(
        DiagLogsFollowingPayload.fromJson(<String, Object?>{'followId': 'l_1'}).followId,
        'l_1',
      );
      expect(
        DiagLogsResetPayload.fromJson(<String, Object?>{
          'followId': 'l_1',
          'reason': 'restarted',
        }).reason,
        'restarted',
      );
      expect(
        DiagLogsUnfollowPayload.fromJson(<String, Object?>{'followId': 'l_1'}).toJson(),
        <String, Object?>{'followId': 'l_1'},
      );
    });
  });
}
