/// The bookkeeping of one subscription over the socket (plan 18, B-37, S-140, S-146).
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/network/follow_handle.dart';

void main() {
  late List<String> unfollowed;
  late FollowHandle handle;

  setUp(() {
    unfollowed = <String>[];
    handle = FollowHandle((String id) {
      unfollowed.add(id);
      return true;
    });
  });

  test('the ack of its own follow names the subscription; another\'s is ignored', () {
    handle.asking = 'c-1';
    expect(handle.idle, isFalse);

    expect(handle.accepts('c-9', 'l_9'), isFalse);
    expect(handle.accepts('c-1', 'l_1'), isTrue);
    expect((handle.followId, handle.asking), ('l_1', null));
  });

  test('a follow let go before its ack is let go when the ack comes', () {
    handle
      ..asking = 'c-1'
      ..release();

    expect(handle.idle, isTrue);
    expect(handle.accepts('c-1', 'l_late'), isFalse);
    expect(unfollowed, <String>['l_late']);
  });

  test('releasing a named subscription unfollows it; a lost socket unfollows nothing', () {
    handle
      ..asking = 'c-1'
      ..accepts('c-1', 'l_1')
      ..release();
    expect(unfollowed, <String>['l_1']);

    handle
      ..asking = 'c-2'
      ..release()
      ..lost();
    expect(handle.accepts('c-2', 'l_2'), isFalse);
    expect(unfollowed, <String>['l_1']);
  });

  test('a refusal is its own only for the command on its way', () {
    handle.asking = 'c-1';
    expect(handle.refuses('c-9'), isFalse);
    expect(handle.refuses('c-1'), isTrue);
    expect(handle.asking, isNull);

    handle
      ..asking = 'c-2'
      ..release();
    expect(handle.refuses('c-2'), isFalse);
  });
}
