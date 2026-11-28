/// What happens to a follow of the backend's log over the socket (plan 18, B-37, D-04).
///
/// Pure Dart, in the mould of the follow of a conversation (`transcript.*`): the ack names the
/// subscription, its frames carry a `seq` of their own, and a refusal answers the command by id.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';

/// Something that happened to a follow. Sealed so a `switch` over it is exhaustive.
sealed class LogFollowUpdate extends Equatable {
  const LogFollowUpdate();
}

/// The server took a `diag.logs.follow`: the subscription is [followId].
final class LogFollowStarted extends LogFollowUpdate {
  const LogFollowStarted({required this.commandId, required this.followId});

  /// The id the command left with — what tells this screen's follow from another's.
  final String commandId;
  final String followId;

  @override
  List<Object?> get props => <Object?>[commandId, followId];
}

/// A batch of new lines.
final class LogBatchArrived extends LogFollowUpdate {
  const LogBatchArrived({
    required this.followId,
    required this.seq,
    required this.lines,
    required this.lastCursor,
    this.gap = 0,
  });

  final String followId;

  /// The subscription's own numbering, from one. A hole in it is a frame lost.
  final int seq;
  final List<LogLine> lines;

  /// Where the subscription is now — what a reconnection follows again from.
  final String lastCursor;

  /// Matching lines that were never sent before these.
  final int gap;

  @override
  List<Object?> get props => <Object?>[followId, seq, lines, lastCursor, gap];
}

/// The follow cannot go on from the cursor it had.
final class LogFollowReset extends LogFollowUpdate {
  const LogFollowReset({required this.followId, required this.seq, required this.reason});

  final String followId;
  final int seq;
  final LogResetReason reason;

  @override
  List<Object?> get props => <Object?>[followId, seq, reason];
}

/// The server refused a command — [commandId] says which.
final class LogFollowRefused extends LogFollowUpdate {
  const LogFollowRefused({required this.commandId, required this.failure});

  final String commandId;

  /// `DIAG_LOG_FOLLOW_LIMIT`, `FORBIDDEN`, `INVALID_INPUT`.
  final Failure failure;

  @override
  List<Object?> get props => <Object?>[commandId, failure];
}
