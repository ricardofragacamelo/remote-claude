/// The log as the app models it: levels, lines, the filter and the view's reducer (plan 18, B-37,
/// B-39, S-138, S-139, S-141).
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';

import '../../../../support/builders/diagnostics.dart';

void main() {
  group('levels', () {
    test('a known word is its level, an unknown one is none', () {
      expect(LogLevel.fromWire('warn'), LogLevel.warn);
      expect(LogLevel.fromWire('loud'), isNull);
      expect(LogLevel.fromWire(null), isNull);
    });

    test('only error and fatal are failures', () {
      expect(LogLevel.values.where((LogLevel l) => l.isFailure), <LogLevel>[
        LogLevel.error,
        LogLevel.fatal,
      ]);
    });
  });

  test('a line as one object leaves out what it does not say', () {
    final Map<String, Object?> json = aLine('e1.1', traceId: 't-1', redacted: 2).toJson();

    expect(json['cursor'], 'e1.1');
    expect(json['traceId'], 't-1');
    expect(json['redacted'], 2);
    expect(json.containsKey('sessionId'), isFalse);
    expect(json['time'], '2026-11-28T12:00:00.000Z');
  });

  group('the filter', () {
    test('an empty text takes a field out, and an absent one leaves it', () {
      const LogFilter filter = LogFilter(module: 'session', q: 'x');

      expect(filter.copyWith(module: '  '), const LogFilter(q: 'x'));
      expect(filter.copyWith(op: 'ws.'), const LogFilter(module: 'session', op: 'ws.', q: 'x'));
      expect(filter.copyWith(level: LogLevel.warn).level, LogLevel.warn);
      expect(filter.copyWith(level: null).level, isNull);
      expect(filter.copyWith(from: DateTime.utc(2026)).from, DateTime.utc(2026));
    });

    test('the facets are asked without the module and the operation (D-35)', () {
      const LogFilter filter = LogFilter(module: 'session', op: 'ws.', traceId: 't', q: 'boom');

      expect(filter.forFacets, const LogFilter(traceId: 't', q: 'boom'));
      expect(const LogFilter().isEmpty, isTrue);
      expect(filter.isEmpty, isFalse);
    });
  });

  group('the view', () {
    const LogView loading = LogView(key: '1');

    test('S-138 · the first page is the view, and a failure is its own state', () {
      final LogView view = loading.withPage(aPage(<String>['a', 'b'], prevCursor: 'p'));

      expect(view.status, LogViewStatus.ready);
      expect(view.lines.map((LogLine l) => l.cursor), <String>['a', 'b']);
      expect(view.prevCursor, 'p');
      expect(view.lastCursor, 'b');

      final LogView failed = view.withFailure(const NetworkFailure(traceId: 't'));
      expect(failed.status, LogViewStatus.failed);
      expect(failed.failure, isA<NetworkFailure>());
    });

    test('older lines go in front, each line drawn once', () {
      final LogView view = loading
          .withPage(aPage(<String>['b', 'c'], prevCursor: 'b'))
          .withOlder(aPage(<String>['a', 'b']));

      expect(view.lines.map((LogLine l) => l.cursor), <String>['a', 'b', 'c']);
      expect(view.prevCursor, isNull);
    });

    test('S-141 · a batch with a gap draws a divider first, and counts what arrived', () {
      final DateTime at = DateTime.utc(2026, 11, 28, 13);
      final LogView view = loading
          .withPage(aPage(<String>['a']))
          .withBatch(<LogLine>[aLine('a'), aLine('b')], lastCursor: 'b', gap: 3, at: at);

      expect(view.rows.map((LogRow r) => r.runtimeType), <Type>[LineRow, GapRow, LineRow]);
      expect((view.rows[1] as GapRow).count, 3);
      expect(view.received, 1);
      expect(view.lastCursor, 'b');
      expect(view.nextCursor, isNull);
    });

    test('S-141 · a reset is a divider with its reason', () {
      final LogView view = loading
          .withPage(aPage(<String>['a']))
          .withReset(LogResetReason.restarted, DateTime.utc(2026));

      expect((view.rows.last as ResetRow).reason, LogResetReason.restarted);
      expect(view.serial, 1);
    });

    test(
      'S-141 · past the ceiling the oldest leave, counted, and older starts at the first kept',
      () {
        final LogView view = loading
            .withPage(aPage(<String>['a', 'b']), cap: 3)
            .withBatch(
              <LogLine>[aLine('c'), aLine('d'), aLine('e')],
              lastCursor: 'e',
              gap: 0,
              at: DateTime.utc(2026),
              cap: 3,
            );

        expect(view.lines.map((LogLine l) => l.cursor), <String>['c', 'd', 'e']);
        expect(view.trimmed, 2);
        expect(view.prevCursor, 'c');
        expect(view.seen, isNot(contains('a')));
      },
    );

    test('a ceiling that only drops dividers keeps the cursor it had', () {
      final LogView view = loading
          .withPage(aPage(<String>[]), cap: 1)
          .withReset(LogResetReason.restarted, DateTime.utc(2026), cap: 1)
          .withReset(LogResetReason.disabled, DateTime.utc(2026), cap: 1);

      expect(view.rows.single, isA<ResetRow>());
      expect(view.trimmed, 0);
    });
  });

  test('the updates of a follow compare by what they carry', () {
    expect(
      const LogFollowStarted(commandId: 'c', followId: 'f'),
      const LogFollowStarted(commandId: 'c', followId: 'f'),
    );
    expect(
      const LogBatchArrived(followId: 'f', seq: 1, lines: <LogLine>[], lastCursor: 'x').props,
      hasLength(5),
    );
    expect(
      const LogFollowReset(followId: 'f', seq: 2, reason: LogResetReason.disabled).props,
      contains(LogResetReason.disabled),
    );
    expect(
      const LogFollowRefused(
        commandId: 'c',
        failure: NetworkFailure(traceId: 't'),
      ).props,
      hasLength(2),
    );
  });

  test('every value of the log compares by what it carries', () {
    final List<Object> values = <Object>[
      aLine('a'),
      aPage(<String>['a']),
      const LogFacet('a', 1),
      const LogFacets(),
      const TracePair(op: 'o', startCursor: 's', pending: false),
      const LogTrace(traceId: 't', lines: <LogLine>[], pairs: <TracePair>[]),
      const BackendLevel(current: LogLevel.info, configured: LogLevel.info),
      LogBuffer(enabled: true, startedAt: DateTime.utc(2026), evicted: 0),
      const LogCapabilities(operator: false, operatorsConfigured: false),
    ];

    for (final Object value in values) {
      expect((value as dynamic).props, isNotEmpty, reason: '$value');
    }
  });
}
