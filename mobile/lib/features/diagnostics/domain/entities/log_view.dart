/// The view of the backend's log — the pages read, the lines followed live and the dividers between
/// them — as one value, so a page and a batch of the follow never step on each other (plan 18,
/// B-37, B-39). The same reducer as the web's `log-view.ts`, in Dart.
///
/// Every change names the view it is for, by its [LogView.key]: an answer that arrives after the
/// filter changed is for a view no longer on screen, and changes nothing (S-139).
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';

/// The most lines a view holds on a phone (D-56): past it the oldest leave, counted, and "older
/// lines" reads them back from the first one kept.
const int viewCap = 5000;

/// Why a follow could not go on from where it was.
enum LogResetReason {
  /// The backend started again: the follow goes on from the oldest line kept now.
  restarted,

  /// The buffer is switched off: the follow has ended.
  disabled,
}

/// One row of the list.
sealed class LogRow extends Equatable {
  const LogRow(this.key);

  /// Unique in the view: the cursor of a line, or the serial of a divider.
  final String key;

  @override
  List<Object?> get props => <Object?>[key];
}

/// A line.
final class LineRow extends LogRow {
  LineRow(this.line) : super(line.cursor);

  final LogLine line;
}

/// Lines that left the buffer before they could be sent — never invented, only counted.
final class GapRow extends LogRow {
  const GapRow(super.key, {required this.count, required this.at});

  final int count;
  final DateTime at;
}

/// The follow could not go on from where it was.
final class ResetRow extends LogRow {
  const ResetRow(super.key, {required this.reason, required this.at});

  final LogResetReason reason;
  final DateTime at;
}

/// Where the reading of a view stands.
enum LogViewStatus { loading, ready, failed }

/// What [LogView.copyWith] leaves as it was.
const Object _same = Object();

/// The view of one filter.
class LogView extends Equatable {
  const LogView({
    required this.key,
    this.status = LogViewStatus.loading,
    this.failure,
    this.rows = const <LogRow>[],
    this.seen = const <String>{},
    this.prevCursor,
    this.nextCursor,
    this.lastCursor,
    this.trimmed = 0,
    this.disabled = false,
    this.serial = 0,
    this.received = 0,
  });

  /// Which view this is — a new filter is a new key.
  final String key;
  final LogViewStatus status;

  /// Why the first page failed — the transport's own error, already a `Failure`.
  final Object? failure;
  final List<LogRow> rows;

  /// The cursors on screen: a line that arrives twice is drawn once.
  final Set<String> seen;
  final String? prevCursor;
  final String? nextCursor;

  /// The newest line of the buffer at the last answer — where a follow starts after.
  final String? lastCursor;

  /// Lines that left the view for its ceiling.
  final int trimmed;
  final bool disabled;

  /// Numbers the dividers, so each has a key of its own.
  final int serial;

  /// Lines the follow brought, ever — what "N new lines" counts from, past the ceiling too.
  final int received;

  /// The lines on screen, oldest first.
  List<LogLine> get lines => <LogLine>[
    for (final LogRow row in rows)
      if (row is LineRow) row.line,
  ];

  LogView copyWith({
    List<LogRow>? rows,
    Set<String>? seen,
    Object? prevCursor = _same,
    Object? nextCursor = _same,
    Object? lastCursor = _same,
    int? trimmed,
    int? serial,
    int? received,
  }) => LogView(
    key: key,
    status: status,
    failure: failure,
    rows: rows ?? this.rows,
    seen: seen ?? this.seen,
    prevCursor: identical(prevCursor, _same) ? this.prevCursor : prevCursor as String?,
    nextCursor: identical(nextCursor, _same) ? this.nextCursor : nextCursor as String?,
    lastCursor: identical(lastCursor, _same) ? this.lastCursor : lastCursor as String?,
    trimmed: trimmed ?? this.trimmed,
    disabled: disabled,
    serial: serial ?? this.serial,
    received: received ?? this.received,
  );

  /// The first page: the view starts over from it.
  LogView withPage(LogPage page, {int cap = viewCap}) {
    final ({List<LogRow> rows, Set<String> seen}) fresh = _fresh(const <String>{}, page.lines);

    return LogView(
      key: key,
      status: LogViewStatus.ready,
      rows: fresh.rows,
      seen: fresh.seen,
      prevCursor: page.prevCursor,
      nextCursor: page.nextCursor,
      lastCursor: page.lastCursor,
      disabled: page.disabled,
    )._capped(cap);
  }

  /// The first page failed.
  LogView withFailure(Object failure) =>
      LogView(key: key, status: LogViewStatus.failed, failure: failure);

  /// The page before the first row, put in front.
  LogView withOlder(LogPage page, {int cap = viewCap}) {
    final ({List<LogRow> rows, Set<String> seen}) fresh = _fresh(seen, page.lines);

    return copyWith(
      rows: <LogRow>[...fresh.rows, ...rows],
      seen: fresh.seen,
      prevCursor: page.prevCursor,
    )._capped(cap);
  }

  /// A batch of the follow, after what is on screen — with a divider first when lines were lost.
  LogView withBatch(
    List<LogLine> batch, {
    required String lastCursor,
    required int gap,
    required DateTime at,
    int cap = viewCap,
  }) {
    final LogView divided = gap > 0
        ? _withDivider((String key) => GapRow(key, count: gap, at: at))
        : this;
    final ({List<LogRow> rows, Set<String> seen}) fresh = _fresh(divided.seen, batch);

    return divided
        .copyWith(
          rows: <LogRow>[...divided.rows, ...fresh.rows],
          seen: fresh.seen,
          lastCursor: lastCursor,
          nextCursor: null,
          received: divided.received + fresh.rows.length,
        )
        ._capped(cap);
  }

  /// The follow said it cannot go on from where it was.
  LogView withReset(LogResetReason reason, DateTime at, {int cap = viewCap}) =>
      _withDivider((String key) => ResetRow(key, reason: reason, at: at))._capped(cap);

  LogView _withDivider(LogRow Function(String key) divider) {
    final int next = serial + 1;
    return copyWith(serial: next, rows: <LogRow>[...rows, divider('divider-$next')]);
  }

  /// The view within [cap]: the oldest rows leave, counted, and "older" starts again from the first
  /// line kept.
  LogView _capped(int cap) {
    final int excess = rows.length - cap;

    if (excess <= 0) {
      return this;
    }

    final List<LogRow> gone = rows.sublist(0, excess);
    final List<LogRow> kept = rows.sublist(excess);
    final Set<String> stillSeen = <String>{...seen};
    final Iterable<LineRow> goneLines = gone.whereType<LineRow>();

    for (final LineRow row in goneLines) {
      stillSeen.remove(row.key);
    }

    final LineRow? first = kept.whereType<LineRow>().firstOrNull;

    return copyWith(
      rows: kept,
      seen: stillSeen,
      trimmed: trimmed + goneLines.length,
      prevCursor: first == null ? prevCursor : first.key,
    );
  }

  @override
  List<Object?> get props => <Object?>[
    key,
    status,
    failure,
    rows,
    prevCursor,
    nextCursor,
    lastCursor,
    trimmed,
    disabled,
    received,
  ];
}

/// The lines not on screen yet, as rows — each once, even when two answers carry it.
({List<LogRow> rows, Set<String> seen}) _fresh(Set<String> seen, List<LogLine> lines) {
  final Set<String> next = <String>{...seen};
  final List<LogRow> rows = <LogRow>[];

  for (final LogLine line in lines) {
    if (next.add(line.cursor)) {
      rows.add(LineRow(line));
    }
  }

  return (rows: rows, seen: next);
}
