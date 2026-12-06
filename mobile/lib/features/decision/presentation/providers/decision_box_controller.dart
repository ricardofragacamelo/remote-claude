/// The decision box, live (plan 31, B-16): what waits, read from the route, kept up to date by the
/// follow of the box, and read again when the socket comes back or a frame was lost (D-03).
library;

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/features/decision/decision_providers.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_feed.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'decision_box_controller.g.dart';

/// The groups of the box, in its order (D-15, D-25).
const List<String?> decisionGroups = <String?>['run', 'session', 'item', null];

/// The rank of the group a decision falls in.
int groupRank(DecisionItem decision) {
  final int rank = decisionGroups.indexOf(decision.blocks);
  return rank == -1 ? decisionGroups.length - 1 : rank;
}

/// [decision] at the end of its group in [items] — where the server's order puts a newer one.
List<DecisionItem> placed(List<DecisionItem> items, DecisionItem decision) {
  final int rank = groupRank(decision);
  final int after = items.indexWhere((DecisionItem item) => groupRank(item) > rank);

  return after == -1
      ? <DecisionItem>[...items, decision]
      : <DecisionItem>[...items.sublist(0, after), decision, ...items.sublist(after)];
}

/// Never read again on its own: the screen offers to read the box again, and the next follow does.
/// Riverpod retries a failed provider by default.
Duration? _neverRetry(int retryCount, Object error) => null;

/// The box, kept alive so the menu's counter and the screen read the same list.
@Riverpod(keepAlive: true, retry: _neverRetry)
class DecisionBoxController extends _$DecisionBoxController {
  String? _asked;
  String? _followId;
  int _lastSeq = 0;
  bool _followedBefore = false;

  @override
  Future<DecisionBox> build() async {
    // Another person, another box — and none signed out: the box lives the app's whole life and is
    // first built before the sign-in, when a read could only fail.
    final String? who = ref.watch(
      authControllerProvider.select((AsyncValue<AuthSession?> auth) => auth.value?.userId),
    );
    if (who == null) {
      return const DecisionBox(items: <DecisionItem>[], open: 0);
    }
    final DecisionFeed feed = ref.watch(decisionWsDataSourceProvider);
    final StreamSubscription<DecisionFeedUpdate> updates = feed.updates.listen(_onUpdate);
    final StreamSubscription<bool> readiness = feed.readiness.listen(
      (bool ready) => _onReadiness(feed, ready),
    );

    ref.onDispose(() {
      unawaited(updates.cancel());
      unawaited(readiness.cancel());
      final String? followId = _followId;
      if (followId != null) {
        feed.unfollow(followId);
      }
      _followId = null;
      _asked = null;
    });

    return ref.watch(decisionRepositoryProvider).open();
  }

  /// Reads the box again, keeping the follow — the recovery the error state offers.
  Future<void> refresh() async {
    state = await AsyncValue.guard(() => ref.read(decisionRepositoryProvider).open());
  }

  /// A decision this screen answered: out of the box at once, before the event says so.
  void answered(DecisionItem decision) => _apply('answered', decision);

  void _onReadiness(DecisionFeed feed, bool ready) {
    if (ready && _asked == null && _followId == null) {
      _lastSeq = 0;
      _asked = feed.follow();
    } else if (!ready) {
      _asked = null;
      _followId = null;
    }
  }

  void _onUpdate(DecisionFeedUpdate update) {
    switch (update) {
      case DecisionFollowing(:final String followId, :final String? commandId):
        if (commandId != _asked) {
          return;
        }
        _asked = null;
        _followId = followId;
        if (_followedBefore) {
          unawaited(refresh());
        }
        _followedBefore = true;
      case DecisionChanged(:final String followId, :final int seq):
        if (followId != _followId) {
          return;
        }
        if (seq != _lastSeq + 1) {
          _lastSeq = seq;
          unawaited(refresh());
          return;
        }
        _lastSeq = seq;
        _apply(update.change, update.decision);
    }
  }

  void _apply(String change, DecisionItem decision) {
    final DecisionBox? box = state.value;
    if (box == null) {
      return;
    }
    final List<DecisionItem> rest = <DecisionItem>[
      for (final DecisionItem item in box.items)
        if (item.id != decision.id) item,
    ];
    final List<DecisionItem> items = change == 'opened' ? placed(rest, decision) : rest;

    state = AsyncValue<DecisionBox>.data(DecisionBox(items: items, open: items.length));
  }
}

/// How many decisions wait — the counter of the menu (D-19); `0` while unknown. A selection of the box
/// read by the widget itself: a provider in between, rebuilt by the sign-in while a widget first
/// watches it, would mark the scope dirty in the middle of a build.
final ProviderListenable<int> decisionCount = decisionBoxControllerProvider.select(
  (AsyncValue<DecisionBox> box) => box.value?.open ?? 0,
);
