/// The health screen's state and rhythm (plan 18, B-43, B-44, D-16, D-58).
///
/// - It reads the report on opening, and again every [healthRefreshEvery] — only with the app in the
///   foreground and the screen on top; back from the background it reads at once (S-151).
/// - "Check again" is the `POST`, once at a time: a second tap while one is on its way does nothing,
///   and a `429` keeps the button off until its `Retry-After`, with the reason (S-152).
/// - A backend that does not answer keeps the last good report on screen, and is asked again with a
///   backoff that doubles from 2 s to 60 s (S-150).
library;

import 'dart:async';
import 'dart:math';

import 'package:equatable/equatable.dart';
import 'package:flutter/widgets.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'health_controller.g.dart';

/// How often the screen reads the report on its own, while it is seen (D-16).
const Duration healthRefreshEvery = Duration(seconds: 60);

/// The first wait before asking a backend that did not answer again, and the longest (D-48).
const Duration healthRetryMin = Duration(seconds: 2);
const Duration healthRetryMax = Duration(seconds: 60);

/// The wait after [failures] failed attempts: doubling, up to the ceiling.
Duration healthRetryDelay(int failures) => Duration(
  milliseconds: min(
    healthRetryMax.inMilliseconds,
    healthRetryMin.inMilliseconds * (1 << max(0, min(failures - 1, 10))),
  ),
);

/// A failure that means the backend did not answer — as opposed to one it answered with.
bool isUnreachable(Failure failure) =>
    failure.code == 'NETWORK_UNREACHABLE' ||
    failure.code == 'SERVICE_UNAVAILABLE' ||
    failure.code == 'INTERNAL_ERROR';

/// The last report that came, for the length of the app's life — what an unreachable backend
/// leaves on screen (B-43).
@Riverpod(keepAlive: true)
class LastHealthReport extends _$LastHealthReport {
  @override
  HealthReport? build() => null;

  /// Keeps [report].
  void keep(HealthReport report) => state = report;
}

/// What [HealthBoard.copyWith] leaves as it was.
const Object _same = Object();

/// The screen's state.
class HealthBoard extends Equatable {
  const HealthBoard({
    this.report,
    this.failure,
    this.unreachable = false,
    this.checking = false,
    this.checkingOne = const <String>{},
    this.rateLimitedUntil,
    this.retryAfterSeconds,
  });

  /// The report on screen — the last good one while the backend does not answer.
  final HealthReport? report;

  /// Why the last reading failed.
  final Failure? failure;

  /// The backend does not answer: it is being asked again, with a backoff.
  final bool unreachable;

  /// "Check again" is on its way.
  final bool checking;

  /// The items being checked on their own.
  final Set<String> checkingOne;

  /// Until when "check again" is off, from a `429`.
  final DateTime? rateLimitedUntil;

  /// What the `429` said, for the sentence.
  final int? retryAfterSeconds;

  /// Whether "check again" may be pressed now.
  bool canCheckAgainAt(DateTime now) {
    final DateTime? until = rateLimitedUntil;
    return !checking && (until == null || !now.isBefore(until));
  }

  HealthBoard copyWith({
    Object? report = _same,
    Object? failure = _same,
    bool? unreachable,
    bool? checking,
    Set<String>? checkingOne,
    Object? rateLimitedUntil = _same,
    Object? retryAfterSeconds = _same,
  }) => HealthBoard(
    report: identical(report, _same) ? this.report : report as HealthReport?,
    failure: identical(failure, _same) ? this.failure : failure as Failure?,
    unreachable: unreachable ?? this.unreachable,
    checking: checking ?? this.checking,
    checkingOne: checkingOne ?? this.checkingOne,
    rateLimitedUntil: identical(rateLimitedUntil, _same)
        ? this.rateLimitedUntil
        : rateLimitedUntil as DateTime?,
    retryAfterSeconds: identical(retryAfterSeconds, _same)
        ? this.retryAfterSeconds
        : retryAfterSeconds as int?,
  );

  @override
  List<Object?> get props => <Object?>[
    report,
    failure,
    unreachable,
    checking,
    checkingOne,
    rateLimitedUntil,
    retryAfterSeconds,
  ];
}

/// The health of the installation, as the screen shows it.
@riverpod
class HealthController extends _$HealthController {
  Timer? _refresh;
  Timer? _retry;
  Timer? _unlock;
  int _failures = 0;
  bool _visible = true;
  bool _foreground = true;
  late AppLogger _logger;

  @override
  HealthBoard build() {
    _logger = ref.watch(appLoggerProvider);
    ref.onDispose(() {
      _refresh?.cancel();
      _retry?.cancel();
      _unlock?.cancel();
    });

    unawaited(Future<void>.microtask(read));
    _schedule();
    return HealthBoard(report: ref.read(lastHealthReportProvider));
  }

  /// Reads the report — the backend's cached one when it has one (D-48).
  Future<void> read() => _fetch(() => ref.read(checkHealthProvider).read());

  /// Checks every item again — one call however many taps, never above the backend's pace.
  Future<void> checkAgain() async {
    if (!ref.mounted || !state.canCheckAgainAt(DateTime.now())) {
      return;
    }
    state = state.copyWith(checking: true);
    await _fetch(() => ref.read(checkHealthProvider).run());
    _settle((HealthBoard board) => board.copyWith(checking: false));
  }

  /// Checks [id] alone, and puts its new state in the report on screen.
  Future<void> checkOne(String id) async {
    if (state.checkingOne.contains(id)) {
      return;
    }
    state = state.copyWith(checkingOne: <String>{...state.checkingOne, id});

    try {
      final HealthReport fresh = await ref.read(checkHealthProvider).run(checks: <String>[id]);
      _settle((HealthBoard board) {
        final HealthReport merged = board.report?.merged(fresh) ?? fresh;
        ref.read(lastHealthReportProvider.notifier).keep(merged);
        return board.copyWith(report: merged, failure: null);
      });
    } on Object catch (error) {
      _failed(asFailure(error));
    }
    _settle(
      (HealthBoard board) =>
          board.copyWith(checkingOne: <String>{...board.checkingOne}..remove(id)),
    );
  }

  /// The screen is on top, or covered by another page.
  void setVisible({required bool visible}) {
    if (visible == _visible) {
      return;
    }
    _visible = visible;
    _schedule();
  }

  /// The app moved in its lifecycle: in the background nothing is read; back, it reads at once.
  void lifecycleChanged(AppLifecycleState lifecycle) {
    if (lifecycle == AppLifecycleState.paused) {
      _foreground = false;
      _schedule();
    } else if (lifecycle == AppLifecycleState.resumed && !_foreground) {
      _foreground = true;
      _schedule();
      unawaited(read());
    }
  }

  /// The rhythm: a reading every minute while seen, none otherwise.
  void _schedule() {
    _refresh?.cancel();
    _refresh = _visible && _foreground
        ? Timer.periodic(healthRefreshEvery, (Timer _) => unawaited(read()))
        : null;
  }

  Future<void> _fetch(Future<HealthReport> Function() fetch) async {
    try {
      final HealthReport report = await fetch();
      _failures = 0;
      _retry?.cancel();
      _logger.debug(
        'health read',
        op: LogOp.diagnosticsHealth,
        fields: <String, Object?>{
          'status': report.status.name,
          'problems': report.problems,
          'cached': report.cached,
        },
      );
      _settle((HealthBoard board) {
        ref.read(lastHealthReportProvider.notifier).keep(report);
        return board.copyWith(report: report, failure: null, unreachable: false);
      });
    } on Object catch (error) {
      _failed(asFailure(error));
    }
  }

  void _failed(Failure failure) {
    if (!ref.mounted) {
      return;
    }
    _logger.debug(
      'health not read',
      op: LogOp.diagnosticsHealth,
      fields: <String, Object?>{'code': failure.code},
    );

    if (failure.code == 'RATE_LIMITED') {
      _limited(failure);
      return;
    }

    final bool unreachable = isUnreachable(failure);
    state = state.copyWith(failure: failure, unreachable: unreachable);

    if (unreachable) {
      _failures += 1;
      _retry?.cancel();
      _retry = Timer(healthRetryDelay(_failures), () => unawaited(read()));
    }
  }

  /// A `429`: "check again" stays off until its `Retry-After`, and says why.
  void _limited(Failure failure) {
    final int seconds = int.tryParse(failure.params['retryAfterSeconds'] ?? '') ?? 10;
    state = state.copyWith(
      rateLimitedUntil: DateTime.now().add(Duration(seconds: seconds)),
      retryAfterSeconds: seconds,
    );
    _unlock?.cancel();
    _unlock = Timer(Duration(seconds: seconds), () {
      _settle(
        (HealthBoard board) => board.copyWith(rateLimitedUntil: null, retryAfterSeconds: null),
      );
    });
  }

  void _settle(HealthBoard Function(HealthBoard board) change) {
    if (ref.mounted) {
      state = change(state);
    }
  }
}
