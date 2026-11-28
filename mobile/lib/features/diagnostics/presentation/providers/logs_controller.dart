/// The logs screen's state: the view of one filter, read by pages and followed live (plan 18, B-37,
/// B-39).
///
/// After the first page it follows — when the person switched following on — from the page's
/// `lastCursor`, so there is no hole between the two. It lets go in the background and when the
/// screen goes, and follows again when the app comes back and when the socket does, always from the
/// last cursor the view has: nothing is missed and nothing is drawn twice (S-140, S-146). A hole in the
/// `seq` reads the page again and follows anew, never patching (05 §Acompanhar o log); a refusal is
/// said and waits for "try again" (D-36).
library;

import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/network/follow_handle.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';
import 'package:remote_claude/features/diagnostics/domain/usecases/follow_logs.dart';
import 'package:remote_claude/features/diagnostics/domain/usecases/read_logs.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'logs_controller.g.dart';

/// Where following stands, as the bar of the list says it.
enum TailStatus {
  /// Not asked for, or the app is in the background.
  off,

  /// Sent, not answered yet.
  starting,
  live,

  /// The socket went; it follows again by itself once it is back.
  interrupted,

  /// Refused — a ceiling, above all — and never retried on its own.
  refused,

  /// The buffer was switched off.
  ended,
}

/// What [LogsBoard.copyWith] leaves as it was.
const Object _same = Object();

/// The screen's state.
class LogsBoard extends Equatable {
  const LogsBoard({
    required this.filter,
    required this.view,
    this.following = false,
    this.tail = TailStatus.off,
    this.tailFailure,
    this.loadingOlder = false,
    this.olderFailure,
  });

  final LogFilter filter;
  final LogView view;

  /// The person asked to follow live.
  final bool following;
  final TailStatus tail;

  /// Why following was refused — `DIAG_LOG_FOLLOW_LIMIT` with its ceiling, above all.
  final Failure? tailFailure;
  final bool loadingOlder;
  final Failure? olderFailure;

  LogsBoard copyWith({
    LogFilter? filter,
    LogView? view,
    bool? following,
    TailStatus? tail,
    Object? tailFailure = _same,
    bool? loadingOlder,
    Object? olderFailure = _same,
  }) => LogsBoard(
    filter: filter ?? this.filter,
    view: view ?? this.view,
    following: following ?? this.following,
    tail: tail ?? this.tail,
    tailFailure: identical(tailFailure, _same) ? this.tailFailure : tailFailure as Failure?,
    loadingOlder: loadingOlder ?? this.loadingOlder,
    olderFailure: identical(olderFailure, _same) ? this.olderFailure : olderFailure as Failure?,
  );

  @override
  List<Object?> get props => <Object?>[
    filter,
    view,
    following,
    tail,
    tailFailure,
    loadingOlder,
    olderFailure,
  ];
}

/// The view of the backend's log, starting at [initial] — the filter the address carried.
@riverpod
class LogsController extends _$LogsController {
  late ReadLogs _read;
  late FollowLogs _follow;

  /// Numbers the views: a new filter is a new key, and an answer for an old one is dropped.
  int _generation = 0;

  /// The subscription: the one asked for, the one named, and the ones let go before their ack.
  late FollowHandle _handle;

  /// The last `seq` of the subscription applied.
  int _seq = 0;
  bool _foreground = true;
  bool _connected = false;

  /// The first state exists: nothing reads it before.
  bool _built = false;

  @override
  LogsBoard build(LogFilter initial) {
    _built = false;
    _read = ref.watch(readLogsProvider);
    _follow = ref.watch(followLogsProvider);
    _handle = FollowHandle(_follow.unfollow);

    ref
      ..onDispose(_follow.updates.listen(_onUpdate).cancel)
      ..onDispose(_release)
      ..listen<bool>(
        connectionStatusProvider.select(
          (AsyncValue<ConnectionStatus> status) => status.value == ConnectionStatus.ready,
        ),
        (bool? before, bool ready) => _onConnection(ready: ready),
        fireImmediately: true,
      );

    final String key = _nextKey();
    unawaited(_load(key, initial));
    _built = true;
    return LogsBoard(
      filter: initial,
      view: LogView(key: key),
    );
  }

  /// Another filter: a new view, read from its first page — what was followed is let go first.
  void setFilter(LogFilter filter) {
    if (filter == state.filter) {
      return;
    }
    _release();
    final String key = _nextKey();
    state = state.copyWith(
      filter: filter,
      view: LogView(key: key),
    );
    unawaited(_load(key, filter));
  }

  /// Reads the first page again — the recovery the error state offers, and what a lost frame asks.
  void reload() {
    _release();
    final String key = _nextKey();
    state = state.copyWith(view: LogView(key: key));
    unawaited(_load(key, state.filter));
  }

  /// Switches following on or off.
  void setFollowing({required bool on}) {
    state = state.copyWith(
      following: on,
      tail: on ? state.tail : TailStatus.off,
      tailFailure: on ? state.tailFailure : null,
    );
    if (on) {
      _sync();
    } else {
      _release();
    }
  }

  /// Tries following again after a refusal — never done on its own (D-36).
  void retryFollow() {
    state = state.copyWith(tail: TailStatus.off, tailFailure: null);
    _sync();
  }

  /// The app moved in its lifecycle: `paused` lets the subscription go — the battery and the socket
  /// do not pay for a list nobody sees —, and `resumed` follows again from the last cursor (S-140).
  void lifecycleChanged(AppLifecycleState lifecycle) {
    if (lifecycle == AppLifecycleState.paused) {
      _foreground = false;
      _release();
      _settle((LogsBoard board) => board.copyWith(tail: _quiet(board)));
    } else if (lifecycle == AppLifecycleState.resumed) {
      _foreground = true;
      _sync();
    }
  }

  /// Reads the lines before the first one on screen, and puts them in front.
  Future<void> loadOlder() async {
    final String? cursor = state.view.prevCursor;
    final String key = state.view.key;

    if (cursor == null || state.loadingOlder) {
      return;
    }

    state = state.copyWith(loadingOlder: true, olderFailure: null);

    try {
      final LogPage page = await _read.page(state.filter, before: cursor);
      _settleView(key, (LogsBoard board) {
        return board.copyWith(view: board.view.withOlder(page), loadingOlder: false);
      });
    } on Object catch (error) {
      _settleView(key, (LogsBoard board) {
        return board.copyWith(loadingOlder: false, olderFailure: asFailure(error));
      });
    }
  }

  String _nextKey() => '${_generation += 1}';

  Future<void> _load(String key, LogFilter filter) async {
    try {
      final LogPage page = await _read.page(filter);
      _settleView(key, (LogsBoard board) => board.copyWith(view: board.view.withPage(page)));
      _sync();
    } on Object catch (error) {
      _settleView(key, (LogsBoard board) => board.copyWith(view: board.view.withFailure(error)));
    }
  }

  /// Applies an answer to the view it was asked for — and to nothing, when the filter changed
  /// meanwhile: the answer is for a view no longer on screen (S-139).
  void _settleView(String key, LogsBoard Function(LogsBoard board) change) {
    if (ref.mounted && state.view.key == key) {
      state = change(state);
    }
  }

  void _settle(LogsBoard Function(LogsBoard board) change) {
    if (ref.mounted) {
      state = change(state);
    }
  }

  /// Follows — when asked for, the app is in front, the socket is ready, the view has its first page
  /// and the buffer is on, and nothing is followed or being followed already. One follow, however
  /// many of those change at once.
  void _sync() {
    if (!_built || !ref.mounted || !_wanted() || !_handle.idle) {
      return;
    }

    _seq = 0;
    final String? asking = _follow.follow(state.filter, afterCursor: state.view.lastCursor);
    _handle.asking = asking;
    state = state.copyWith(tail: asking == null ? TailStatus.interrupted : TailStatus.starting);
  }

  bool _wanted() =>
      state.following &&
      _foreground &&
      _connected &&
      state.view.status == LogViewStatus.ready &&
      !state.view.disabled &&
      state.tail != TailStatus.refused &&
      state.tail != TailStatus.ended;

  /// Lets the subscription go — the one there is, or the one on its way, once its ack names it.
  void _release() => _handle.release();

  /// What the bar says once nothing is followed: a refusal or an end stays said.
  TailStatus _quiet(LogsBoard board) =>
      board.tail == TailStatus.refused || board.tail == TailStatus.ended
      ? board.tail
      : TailStatus.off;

  void _onConnection({required bool ready}) {
    if (ready == _connected) {
      return;
    }
    _connected = ready;

    if (ready) {
      _sync();
      return;
    }

    // The socket went, and every subscription of it went with it on the server.
    _handle.lost();
    _settle(
      (LogsBoard board) => board.following && board.tail != TailStatus.refused
          ? board.copyWith(tail: TailStatus.interrupted)
          : board,
    );
  }

  void _onUpdate(LogFollowUpdate update) {
    switch (update) {
      case LogFollowStarted():
        _started(update);
      case LogFollowRefused():
        _refused(update);
      case LogBatchArrived():
        _batch(update);
      case LogFollowReset():
        _reset(update);
    }
  }

  void _started(LogFollowStarted ack) {
    if (!_handle.accepts(ack.commandId, ack.followId)) {
      return;
    }
    _seq = 0;
    _settle((LogsBoard board) => board.copyWith(tail: TailStatus.live, tailFailure: null));
  }

  void _refused(LogFollowRefused refusal) {
    if (!_handle.refuses(refusal.commandId)) {
      return;
    }
    _settle(
      (LogsBoard board) => board.copyWith(tail: TailStatus.refused, tailFailure: refusal.failure),
    );
  }

  /// Whether [seq] of [followId] is the next frame of this screen's follow — a hole reads again.
  bool _inOrder(String followId, int seq) {
    if (followId != _handle.followId || seq <= _seq) {
      return false;
    }
    if (seq != _seq + 1) {
      reload();
      return false;
    }
    _seq = seq;
    return true;
  }

  void _batch(LogBatchArrived batch) {
    if (!_inOrder(batch.followId, batch.seq)) {
      return;
    }
    _settle(
      (LogsBoard board) => board.copyWith(
        view: board.view.withBatch(
          batch.lines,
          lastCursor: batch.lastCursor,
          gap: batch.gap,
          at: DateTime.now(),
        ),
      ),
    );
  }

  void _reset(LogFollowReset reset) {
    if (!_inOrder(reset.followId, reset.seq)) {
      return;
    }
    final bool ended = reset.reason == LogResetReason.disabled;
    if (ended) {
      _handle.followId = null;
    }
    _settle(
      (LogsBoard board) => board.copyWith(
        view: board.view.withReset(reset.reason, DateTime.now()),
        tail: ended ? TailStatus.ended : board.tail,
      ),
    );
  }
}

/// The modules, operations and levels a selector offers for [filter], each with a count.
/// Never asked again on its own: the screen says what failed and offers "try again" — Riverpod would
/// otherwise retry a failed provider by default, behind the person's back.
Duration? _neverRetry(int retryCount, Object error) => null;

@Riverpod(retry: _neverRetry)
Future<LogFacets> logFacets(Ref ref, LogFilter filter) =>
    ref.watch(readLogsProvider).facets(filter);
