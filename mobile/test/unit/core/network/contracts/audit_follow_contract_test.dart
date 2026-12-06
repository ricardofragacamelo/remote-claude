/// The frames of the live trail, as the app reads them — generated from the same schema as the
/// TypeScript guards (plan 14, B-24, S-162). The app has no trail screen: what this proves is that a
/// frame of `audit.*` reaching a phone decodes, and never breaks the socket.
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart';

void main() {
  group('the live trail — plan 14, S-162', () {
    test('every frame of audit.* is a frame type of the contract', () {
      expect(
        frameTypes,
        containsAll(<String>[
          auditFollowType,
          auditUnfollowType,
          auditFollowingType,
          auditAppendedType,
          auditResetType,
        ]),
      );
      expect(auditFollowKind, 'command');
      expect(auditUnfollowKind, 'command');
      expect(auditFollowingKind, 'ack');
      expect(auditAppendedKind, 'event');
      expect(auditResetKind, 'event');
    });

    test('a batch of notices reads, and ignores a field it never heard of', () {
      final AuditAppendedPayload batch = AuditAppendedPayload.fromJson(<String, Object?>{
        'followId': 'f_1',
        'notices': <Object?>[
          <String, Object?>{'source': 'entries', 'seq': 41, 'change': 'new'},
          <String, Object?>{'source': 'events', 'seq': 7, 'change': 'updated', 'later': true},
        ],
        'head': 'a.41.7',
      });

      expect(batch.followId, 'f_1');
      expect(batch.notices.map((AuditAppendedPayloadNoticesItem n) => n.seq), <int>[41, 7]);
      expect(batch.head, 'a.41.7');
    });

    test('the follow, the ack, the reset and the unfollow round-trip', () {
      final Map<String, Object?> follow = <String, Object?>{'after': 'a.1.2'};
      final Map<String, Object?> following = <String, Object?>{'followId': 'f_1', 'head': 'a.1.2'};
      final Map<String, Object?> reset = <String, Object?>{'followId': 'f_1', 'reason': 'gap'};
      final Map<String, Object?> unfollow = <String, Object?>{'followId': 'f_1'};

      expect(AuditFollowPayload.fromJson(follow).toJson(), follow);
      expect(AuditFollowingPayload.fromJson(following).toJson(), following);
      expect(AuditResetPayload.fromJson(reset).toJson(), reset);
      expect(AuditUnfollowPayload.fromJson(unfollow).toJson(), unfollow);
    });
  });
}
