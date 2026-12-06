/// The box, live on the phone (plan 31, B-16): read from the route, kept by the follow, read again
/// when a frame was lost or the socket came back.
library;

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_feed.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/decision/decision_providers.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/presentation/providers/decision_box_controller.dart';

import '../../../support/fakes/diagnostics_overrides.dart';
import '../../../support/fakes/fake_decision_feed.dart';
import '../../../support/fakes/fake_decision_repository.dart';

DecisionItem _item(String id, {String? blocks}) => DecisionItem(
  id: id,
  source: 'explicit',
  title: id,
  status: DecisionStatus.open,
  createdAt: DateTime.utc(2026, 12, 6),
  blocks: blocks,
);

Future<void> _settle() => Future<void>.delayed(Duration.zero);

void main() {
  late FakeDecisionRepository repo;
  late FakeDecisionFeed feed;
  late StubAuth auth;
  late ProviderContainer container;

  setUp(() {
    repo = FakeDecisionRepository()
      ..box = DecisionBox(
        items: <DecisionItem>[
          _item('run', blocks: 'run'),
          _item('rest'),
        ],
        open: 2,
      );
    feed = FakeDecisionFeed();
    auth = StubAuth(signedInAs('user-1'));
    container = ProviderContainer(
      overrides: <Override>[
        decisionRepositoryProvider.overrideWithValue(repo),
        decisionWsDataSourceProvider.overrideWithValue(feed),
        authControllerProvider.overrideWith(() => auth),
      ],
    );
    // Watched, as the menu's counter watches it: Riverpod pauses a provider nobody listens to.
    container.listen(decisionBoxControllerProvider, (_, _) {});
  });

  tearDown(() => container.dispose());

  Future<DecisionBox> box() => container.read(decisionBoxControllerProvider.future);

  test('signed out, the box is empty and follows nothing; the sign-in reads it — D-34', () async {
    auth = StubAuth(null);
    container.dispose();
    container = ProviderContainer(
      overrides: <Override>[
        decisionRepositoryProvider.overrideWithValue(repo),
        decisionWsDataSourceProvider.overrideWithValue(feed),
        authControllerProvider.overrideWith(() => auth),
      ],
    );
    container.listen(decisionBoxControllerProvider, (_, _) {});

    expect((await box()).items, isEmpty);
    await _settle();
    expect(feed.follows, 0);

    auth.become(signedInAs('user-1'));
    await _settle();
    expect((await box()).items.map((DecisionItem item) => item.id), <String>['run', 'rest']);
    await _settle();
    expect(feed.follows, 1);
  });

  test('reads the box and follows it once the socket is ready — S-81', () async {
    expect((await box()).items.map((DecisionItem item) => item.id), <String>['run', 'rest']);
    await _settle();
    expect(feed.follows, 1);
    expect(container.read(decisionCount), 2);
  });

  test('puts what opens at the end of its group, and takes out what closed', () async {
    await box();
    await _settle();
    feed.receive(const DecisionFollowing(followId: 'f1', commandId: 'cmd-1'));
    feed.receive(
      DecisionChanged(
        followId: 'f1',
        seq: 1,
        change: 'opened',
        decision: _item('item', blocks: 'item'),
      ),
    );
    feed.receive(
      DecisionChanged(followId: 'f1', seq: 2, change: 'answered', decision: _item('run')),
    );
    await _settle();

    final DecisionBox now = await box();
    expect(now.items.map((DecisionItem item) => item.id), <String>['item', 'rest']);
    expect(now.open, 2);
  });

  test(
    'ignores another follow and an ack it did not ask for; reads again after a hole — S-69',
    () async {
      await box();
      await _settle();
      feed.receive(const DecisionFollowing(followId: 'other', commandId: 'cmd-9'));
      feed.receive(const DecisionFollowing(followId: 'f1', commandId: 'cmd-1'));
      feed.receive(
        DecisionChanged(followId: 'other', seq: 1, change: 'opened', decision: _item('x')),
      );
      repo.box = DecisionBox(items: <DecisionItem>[_item('fresh')], open: 1);
      feed.receive(DecisionChanged(followId: 'f1', seq: 3, change: 'opened', decision: _item('y')));
      await _settle();
      await _settle();

      expect((await box()).items.map((DecisionItem item) => item.id), <String>['fresh']);
    },
  );

  test('follows again after a reconnect and reads the box anew', () async {
    await box();
    await _settle();
    feed.receive(const DecisionFollowing(followId: 'f1', commandId: 'cmd-1'));
    feed.move(ConnectionStatus.reconnecting);
    feed.nextCommandId = 'cmd-2';
    repo.box = DecisionBox(items: <DecisionItem>[_item('after')], open: 1);
    feed.move(ConnectionStatus.ready);
    await _settle();
    feed.receive(const DecisionFollowing(followId: 'f2', commandId: 'cmd-2'));
    await _settle();
    await _settle();

    expect(feed.follows, 2);
    expect((await box()).items.map((DecisionItem item) => item.id), <String>['after']);
  });

  test(
    'takes out what this phone answered at once, and lets go of its follow when disposed',
    () async {
      await box();
      await _settle();
      feed.receive(const DecisionFollowing(followId: 'f1', commandId: 'cmd-1'));
      await _settle();
      container.read(decisionBoxControllerProvider.notifier).answered(_item('rest'));

      expect((await box()).items.map((DecisionItem item) => item.id), <String>['run']);
      container.dispose();
      expect(feed.unfollowed, <String>['f1']);
      container = ProviderContainer();
    },
  );

  test('a failed read is the error state, and refresh recovers', () async {
    repo.failure = StateError('down');
    await expectLater(box(), throwsA(isA<StateError>()));
    repo.failure = null;
    await container.read(decisionBoxControllerProvider.notifier).refresh();

    expect(container.read(decisionBoxControllerProvider).value?.open, 2);
  });

  test('the groups keep the server order inside each', () {
    expect(
      placed(<DecisionItem>[
        _item('a', blocks: 'run'),
        _item('b'),
      ], _item('c', blocks: 'session')).map((DecisionItem item) => item.id),
      <String>['a', 'c', 'b'],
    );
    expect(groupRank(_item('x', blocks: 'galaxy')), decisionGroups.length - 1);
    unawaited(Future<void>.value());
  });
}
