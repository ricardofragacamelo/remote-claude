/// Reads the answers of `/diagnostics/*` and the frames of `diag.logs.*` as the feature's own model
/// (plan 18, B-37, B-43).
///
/// The only file that knows both the generated DTOs of the contract (`protocol.g.dart`) and the
/// entities. The generated readers assert their required fields, which is right for what this app
/// built and wrong for what arrived from the network: an answer of the wrong shape becomes the
/// unexpected failure here — never a crash in a screen that trusted it.
library;

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/core/network/failure_mapper.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';

/// [body] read by [parse], or the unexpected failure when it is not the shape the contract says.
T readAnswer<T>(Object? body, T Function(Map<String, Object?> json) parse) {
  try {
    return parse(body! as Map<String, Object?>);
    // A generated reader throws a TypeError on a wrong shape — it is the answer that is wrong.
    // ignore: avoid_catching_errors
  } on TypeError {
    throw const UnexpectedFailure(traceId: unknownTraceId);
  }
}

/// The query of [filter] — the same for the page, the facets and the export (B-16).
Map<String, Object?> filterQuery(LogFilter filter) => <String, Object?>{
  'level': ?filter.level?.name,
  if (filter.levels.isNotEmpty)
    'levels': filter.levels.map((LogLevel level) => level.name).join(','),
  'module': ?filter.module,
  'op': ?filter.op,
  'traceId': ?filter.traceId,
  'sessionId': ?filter.sessionId,
  'userId': ?filter.userId,
  'q': ?filter.q,
  'from': ?filter.from?.toUtc().toIso8601String(),
};

/// [filter] in the generated shape of the follow command.
Map<String, Object?> followFilter(LogFilter filter) => wire.LogFilter(
  level: filter.level?.name,
  levels: filter.levels.isEmpty
      ? null
      : filter.levels.map((LogLevel level) => level.name).toList(growable: false),
  module: filter.module,
  op: filter.op,
  traceId: filter.traceId,
  sessionId: filter.sessionId,
  userId: filter.userId,
  q: filter.q,
  from: filter.from?.toUtc().toIso8601String(),
).toJson();

/// One line of the contract as the app's.
LogLine lineFrom(wire.LogEntry entry) => LogLine(
  cursor: entry.cursor,
  time: DateTime.tryParse(entry.time),
  level: LogLevel.fromWire(entry.level) ?? LogLevel.info,
  msg: entry.msg,
  module: entry.module,
  op: entry.op,
  traceId: entry.traceId,
  sessionId: entry.sessionId,
  userId: entry.userId,
  durationMs: entry.durationMs,
  fields: entry.fields,
  redacted: entry.redacted,
  truncated: entry.truncated,
  unparsed: entry.unparsed,
);

/// The backend's level, from the contract.
BackendLevel levelFrom(wire.LogLevelState state) => BackendLevel(
  current: LogLevel.fromWire(state.current) ?? LogLevel.info,
  configured: LogLevel.fromWire(state.configured) ?? LogLevel.info,
  elevatedSince: DateTime.tryParse(state.elevatedSince ?? ''),
  changedBy: state.changedBy,
);

/// `GET /diagnostics/capabilities`.
LogCapabilities capabilitiesFrom(Object? body) =>
    readAnswer(body, wire.DiagnosticsCapabilitiesPayload.fromJson).toEntity();

/// `GET /diagnostics/logs`.
LogPage pageFrom(Object? body) {
  final wire.DiagnosticsLogPagePayload page = readAnswer(
    body,
    wire.DiagnosticsLogPagePayload.fromJson,
  );

  return LogPage(
    lines: page.entries.map(lineFrom).toList(growable: false),
    prevCursor: page.prevCursor,
    nextCursor: page.nextCursor,
    lastCursor: page.lastCursor,
    gap: page.gap ?? 0,
    reset: page.reset ?? false,
    disabled: page.disabled ?? false,
  );
}

/// `GET /diagnostics/logs/facets`.
LogFacets facetsFrom(Object? body) {
  final wire.DiagnosticsLogFacetsPayload facets = readAnswer(
    body,
    wire.DiagnosticsLogFacetsPayload.fromJson,
  );
  List<LogFacet> read(List<wire.LogFacet> each) =>
      each.map((wire.LogFacet facet) => LogFacet(facet.value, facet.count)).toList(growable: false);

  return LogFacets(
    modules: read(facets.modules),
    ops: read(facets.ops),
    levels: read(facets.levels),
  );
}

/// `GET /diagnostics/logs/traces/:traceId`.
LogTrace traceFrom(Object? body) {
  final wire.DiagnosticsLogTracePayload trace = readAnswer(
    body,
    wire.DiagnosticsLogTracePayload.fromJson,
  );

  return LogTrace(
    traceId: trace.traceId,
    lines: trace.entries.map(lineFrom).toList(growable: false),
    pairs: trace.pairs
        .map(
          (wire.DiagnosticsLogTracePayloadPairsItem pair) => TracePair(
            op: pair.op,
            startCursor: pair.startCursor,
            endCursor: pair.endCursor,
            durationMs: pair.durationMs,
            pending: pair.pending,
          ),
        )
        .toList(growable: false),
  );
}

/// `GET`, `PUT` and `DELETE /diagnostics/log-level`.
BackendLevel backendLevelFrom(Object? body) =>
    levelFrom(readAnswer(body, wire.LogLevelState.fromJson));

/// `GET /diagnostics/health` and `POST /diagnostics/health/run`.
HealthReport healthFrom(Object? body) {
  final wire.DiagnosticsHealthReportPayload report = readAnswer(
    body,
    wire.DiagnosticsHealthReportPayload.fromJson,
  );

  return HealthReport(
    status: HealthStatus.fromWire(report.status),
    checkedAt: DateTime.tryParse(report.checkedAt) ?? DateTime.fromMillisecondsSinceEpoch(0),
    cached: report.cached,
    traceId: report.traceId,
    items: report.items.map(_itemFrom).toList(growable: false),
  );
}

HealthItem _itemFrom(wire.DiagnosticsHealthReportPayloadItemsItem item) => HealthItem(
  id: item.id,
  category: HealthCategory.fromWire(item.category),
  engine: item.engine == null
      ? null
      : HealthEngine(id: item.engine!.id, displayName: item.engine!.displayName),
  status: HealthStatus.fromWire(item.status),
  reason: item.reason,
  messageKey: item.messageKey,
  params: <String, String>{
    for (final MapEntry<String, Object?> entry in item.params.entries) entry.key: '${entry.value}',
  },
  fixKey: item.fixKey,
  durationMs: item.durationMs,
  details: item.details,
);

extension on wire.DiagnosticsCapabilitiesPayload {
  LogCapabilities toEntity() {
    final wire.DiagnosticsCapabilitiesPayloadBuffer? held = buffer;
    final wire.LogLevelState? state = logLevel;

    return LogCapabilities(
      operator: operator,
      operatorsConfigured: operatorsConfigured,
      level: state == null ? null : levelFrom(state),
      buffer: held == null
          ? null
          : LogBuffer(
              enabled: held.enabled,
              startedAt: DateTime.tryParse(held.startedAt),
              evicted: held.evicted,
              oldestAt: DateTime.tryParse(held.oldestAt ?? ''),
            ),
    );
  }
}

/// The follow update [frame] carries, or `null` when it carries none this build can read.
///
/// An `error` that answers a command becomes a [LogFollowRefused] whatever command it answers: the
/// screen that followed keeps only the one that names its own `diag.logs.follow`.
LogFollowUpdate? logFollowUpdateFrom(wire.Envelope frame) {
  final int? seq = frame.seq;
  final String? commandId = frame.correlationId;
  final Map<String, Object?> payload = frame.payload ?? const <String, Object?>{};

  try {
    return switch (frame.type) {
      wire.diagLogsFollowingType when commandId != null => LogFollowStarted(
        commandId: commandId,
        followId: wire.DiagLogsFollowingPayload.fromJson(payload).followId,
      ),
      wire.diagLogsAppendedType when seq != null => _batch(payload, seq),
      wire.diagLogsResetType when seq != null => _reset(payload, seq),
      wire.errorType when commandId != null => LogFollowRefused(
        commandId: commandId,
        failure: failureFromEnvelope(<String, Object?>{
          'error': payload,
        }, frame.traceId ?? frame.id),
      ),
      _ => null,
    };
    // A frame of the wrong shape is one this build cannot read — never a crash of the socket.
    // ignore: avoid_catching_errors
  } on TypeError {
    return null;
  }
}

LogFollowUpdate _batch(Map<String, Object?> payload, int seq) {
  final wire.DiagLogsAppendedPayload batch = wire.DiagLogsAppendedPayload.fromJson(payload);

  return LogBatchArrived(
    followId: batch.followId,
    seq: seq,
    lines: batch.entries.map(lineFrom).toList(growable: false),
    lastCursor: batch.lastCursor,
    gap: batch.gap ?? 0,
  );
}

LogFollowUpdate _reset(Map<String, Object?> payload, int seq) {
  final wire.DiagLogsResetPayload reset = wire.DiagLogsResetPayload.fromJson(payload);

  return LogFollowReset(
    followId: reset.followId,
    seq: seq,
    // A reason added after this build shipped still ends nothing it does not know: go on.
    reason: reset.reason == 'disabled' ? LogResetReason.disabled : LogResetReason.restarted,
  );
}

/// What a log may say about [update]: ids, counts and states — never what a line says (R-02).
Map<String, Object?> followLogFieldsOf(LogFollowUpdate update) => switch (update) {
  LogFollowStarted() => <String, Object?>{
    'type': wire.diagLogsFollowingType,
    'followId': update.followId,
  },
  LogBatchArrived() => <String, Object?>{
    'type': wire.diagLogsAppendedType,
    'followId': update.followId,
    'seq': update.seq,
    'lines': update.lines.length,
    'gap': update.gap,
  },
  LogFollowReset() => <String, Object?>{
    'type': wire.diagLogsResetType,
    'followId': update.followId,
    'seq': update.seq,
    'reason': update.reason.name,
  },
  LogFollowRefused() => <String, Object?>{
    'type': wire.errorType,
    'commandId': update.commandId,
    'code': update.failure.code,
  },
};
