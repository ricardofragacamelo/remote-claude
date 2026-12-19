/// When a workflow with a schedule fires (plan 37, B-17): the next time, the last one, and the
/// times it missed — read by the list and by the sheet of one workflow. Pure Dart.
library;

import 'package:equatable/equatable.dart';

/// A time that did not fire — skipped, never caught up (D-05). One record stands for a stretch of
/// missed times: the most recent one, with how many earlier ones it [skipped].
class ScheduleMiss extends Equatable {
  const ScheduleMiss({required this.at, required this.reason, this.skipped = 0});

  /// The time that did not fire, in UTC.
  final DateTime at;

  /// Why, as the wire says it — an open set: one this build does not know is drawn generically.
  final String reason;

  /// How many earlier times of the same stretch went with it.
  final int skipped;

  /// How many times this record stands for.
  int get count => 1 + skipped;

  @override
  List<Object?> get props => <Object?>[at, reason, skipped];
}

/// The schedule of the active version.
class WorkflowSchedule extends Equatable {
  const WorkflowSchedule({
    required this.cron,
    required this.timezone,
    this.nextFireAt,
    this.lastFiredAt,
    this.missed = const <ScheduleMiss>[],
  });

  /// The five fields, as written.
  final String cron;

  /// The IANA zone the times are counted in.
  final String timezone;

  /// The next time, in UTC — `null` while every workflow of the owner is paused.
  final DateTime? nextFireAt;

  /// The last time it fired, or `null` before the first.
  final DateTime? lastFiredAt;

  /// The most recent misses, the newest first.
  final List<ScheduleMiss> missed;

  /// How many times did not run — each record counting the ones it skipped.
  int get missedCount => missed.fold(0, (int sum, ScheduleMiss miss) => sum + miss.count);

  /// The newest miss, or `null` with none.
  ScheduleMiss? get lastMiss => missed.isEmpty ? null : missed.first;

  @override
  List<Object?> get props => <Object?>[cron, timezone, nextFireAt, lastFiredAt, missed];
}
