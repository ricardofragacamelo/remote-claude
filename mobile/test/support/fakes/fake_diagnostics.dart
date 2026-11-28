/// The diagnostics' doors to the outside world, driven by a test (plan 18, F4).
library;

import 'dart:async';

import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/health_repository.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/logs_repository.dart';

/// The log routes, answering what the test set and keeping what they were asked.
class FakeLogsRepository implements LogsRepository {
  LogCapabilities capabilitiesAnswer = const LogCapabilities(
    operator: true,
    operatorsConfigured: true,
  );

  /// What a page answers, by the filter asked — the default otherwise.
  final Map<LogFilter, Future<LogPage> Function()> pages =
      <LogFilter, Future<LogPage> Function()>{};
  Future<LogPage> Function() page0 = () async => const LogPage(lines: <LogLine>[]);
  Future<LogPage> Function()? olderAnswer;
  Future<LogFacets> Function() facetsAnswer = () async => const LogFacets();
  Future<LogTrace> Function() traceAnswer = () async =>
      const LogTrace(traceId: 't', lines: <LogLine>[], pairs: <TracePair>[]);
  BackendLevel levelAnswer = const BackendLevel(current: LogLevel.info, configured: LogLevel.info);
  Object? failure;
  Object? capabilitiesFailure;

  final List<(LogFilter, String?, String?)> pageReads = <(LogFilter, String?, String?)>[];
  final List<LogFilter> facetReads = <LogFilter>[];
  final List<LogFilter> exports = <LogFilter>[];
  final List<LogLevel?> levelChanges = <LogLevel?>[];
  int capabilityReads = 0;

  @override
  Future<LogCapabilities> capabilities() async {
    capabilityReads += 1;
    final Object? refused = capabilitiesFailure;
    if (refused != null) {
      throw refused;
    }
    return capabilitiesAnswer;
  }

  @override
  Future<LogPage> page(LogFilter filter, {String? before, String? after}) {
    pageReads.add((filter, before, after));
    if (before != null && olderAnswer != null) {
      return olderAnswer!();
    }
    return (pages[filter] ?? page0)();
  }

  @override
  Future<LogFacets> facets(LogFilter filter) {
    facetReads.add(filter);
    return facetsAnswer();
  }

  @override
  Future<LogTrace> trace(String traceId) => traceAnswer();

  @override
  Future<BackendLevel> level() async => levelAnswer;

  @override
  Future<BackendLevel> setLevel(LogLevel level) async {
    _refuse();
    levelChanges.add(level);
    return levelAnswer = BackendLevel(
      current: level,
      configured: levelAnswer.configured,
      elevatedSince: DateTime.utc(2026, 11, 28, 11),
      changedBy: 'op-1',
    );
  }

  @override
  Future<BackendLevel> revertLevel() async {
    _refuse();
    levelChanges.add(null);
    return levelAnswer = BackendLevel(
      current: levelAnswer.configured,
      configured: levelAnswer.configured,
    );
  }

  @override
  Future<ExportedLog> export(LogFilter filter) async {
    _refuse();
    exports.add(filter);
    return const ExportedLog(path: '/cache/share/backend-log.jsonl', name: 'backend-log.jsonl');
  }

  void _refuse() {
    final Object? refused = failure;
    if (refused != null) {
      throw refused;
    }
  }
}

/// The follow, recording what was sent and emitting what the test pushes.
class FakeLogFollowRepository implements LogFollowRepository {
  final StreamController<LogFollowUpdate> _updates = StreamController<LogFollowUpdate>.broadcast();

  /// Every follow sent, as `(commandId, filter, afterCursor)`.
  final List<(String, LogFilter, String?)> follows = <(String, LogFilter, String?)>[];
  final List<String> unfollows = <String>[];
  bool accepts = true;

  @override
  Stream<LogFollowUpdate> get updates => _updates.stream;

  String get lastCommand => follows.last.$1;

  @override
  String? follow(LogFilter filter, {String? afterCursor}) {
    if (!accepts) {
      return null;
    }
    final String id = 'follow-${follows.length + 1}';
    follows.add((id, filter, afterCursor));
    return id;
  }

  @override
  bool unfollow(String followId) {
    unfollows.add(followId);
    return true;
  }

  void emit(LogFollowUpdate update) => _updates.add(update);

  /// Answers the last follow, naming the subscription [followId].
  void ack(String followId) => emit(LogFollowStarted(commandId: lastCommand, followId: followId));

  Future<void> dispose() => _updates.close();
}

/// The health routes, answering in order what the test queued.
class FakeHealthRepository implements HealthRepository {
  final List<Future<HealthReport> Function()> reads = <Future<HealthReport> Function()>[];
  final List<Future<HealthReport> Function()> runs = <Future<HealthReport> Function()>[];
  int readCount = 0;
  final List<List<String>?> runCalls = <List<String>?>[];

  /// What every call answers once the queue is empty.
  Future<HealthReport> Function() fallback = () async => HealthReport(
    status: HealthStatus.ok,
    checkedAt: DateTime.utc(2026, 11, 28, 12),
    cached: false,
    items: const <HealthItem>[],
  );

  @override
  Future<HealthReport> read() {
    readCount += 1;
    return (reads.isEmpty ? fallback : reads.removeAt(0))();
  }

  @override
  Future<HealthReport> run({List<String>? checks}) {
    runCalls.add(checks);
    return (runs.isEmpty ? fallback : runs.removeAt(0))();
  }
}

/// The share sheet, keeping what it was handed.
class FakeSharer implements Sharer {
  ShareOutcome outcome = const Shared();
  final List<(String, String)> texts = <(String, String)>[];
  final List<(String, String, String)> files = <(String, String, String)>[];
  final List<(String, String, String)> contents = <(String, String, String)>[];

  @override
  Future<ShareOutcome> shareText({required String text, required String subject}) async {
    texts.add((text, subject));
    return outcome;
  }

  @override
  Future<ShareOutcome> shareFile({
    required String path,
    required String name,
    required String mimeType,
  }) async {
    files.add((path, name, mimeType));
    return outcome;
  }

  @override
  Future<ShareOutcome> shareContent({
    required String content,
    required String name,
    required String mimeType,
  }) async {
    contents.add((content, name, mimeType));
    return outcome;
  }
}
