/// The routes of `/diagnostics/*` as the app calls them, and the repositories over them (plan 18,
/// B-37, B-40, B-43, S-144, S-150).
library;

import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/diagnostics/data/datasources/diagnostics_api_data_source.dart';
import 'package:remote_claude/features/diagnostics/data/engines/share_folder.dart';
import 'package:remote_claude/features/diagnostics/data/repositories/health_repository_impl.dart';
import 'package:remote_claude/features/diagnostics/data/repositories/logs_repository_impl.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/logs_repository.dart';

import '../../../../support/builders/diagnostics.dart';
import '../../../../support/fakes/http_client.dart';

void main() {
  late ScriptedHttp http;
  late Directory temp;
  late LogsRepositoryImpl logs;
  late HealthRepositoryImpl health;

  setUp(() {
    http = ScriptedHttp();
    temp = Directory.systemTemp.createTempSync('diag-');
    final DiagnosticsApiDataSource source = HttpDiagnosticsApiDataSource(http.client);
    logs = LogsRepositoryImpl(
      source,
      ShareFolder(base: () async => temp),
      now: () => DateTime.utc(2026, 11, 28, 12, 30, 5, 7),
    );
    health = HealthRepositoryImpl(source);
  });

  tearDown(() async {
    await http.dispose();
    temp.deleteSync(recursive: true);
  });

  String path() => http.adapter.requests.last.uri.path;
  Map<String, String> query() => http.adapter.requests.last.uri.queryParameters;

  test('the capabilities: the role, the level and the buffer', () async {
    http.adapter.body = jsonEncode(<String, Object?>{
      'operator': true,
      'operatorsConfigured': true,
      'logLevel': <String, Object?>{
        'current': 'debug',
        'configured': 'info',
        'elevatedSince': '2026-11-28T11:00:00.000Z',
        'changedBy': 'op-1',
      },
      'buffer': <String, Object?>{
        'enabled': true,
        'bytes': 10,
        'oldestAt': null,
        'startedAt': '2026-11-28T10:00:00.000Z',
        'evicted': 4,
      },
    });

    final LogCapabilities caps = await logs.capabilities();

    expect(path(), '/diagnostics/capabilities');
    expect(caps.operator, isTrue);
    expect(caps.level!.isChanged, isTrue);
    expect(caps.level!.changedBy, 'op-1');
    expect(caps.buffer!.evicted, 4);
    expect(caps.buffer!.oldestAt, isNull);
  });

  test('a page carries the filter, the cursor and the limit, oldest first', () async {
    http.adapter.body = jsonEncode(<String, Object?>{
      'entries': <Object?>[lineJson('e1.1'), lineJson('e1.2', level: 'loud')],
      'nextCursor': null,
      'prevCursor': 'e1.1',
      'lastCursor': 'e1.9',
      'gap': 2,
    });

    final LogPage page = await logs.page(
      LogFilter(
        level: LogLevel.warn,
        levels: const <LogLevel>[LogLevel.error, LogLevel.fatal],
        module: 'session',
        op: 'engine.',
        traceId: 't',
        sessionId: 's',
        userId: 'u',
        q: 'boom !ping',
        from: DateTime.utc(2026, 11, 28, 11),
      ),
      before: 'e1.5',
    );

    expect(path(), '/diagnostics/logs');
    expect(query(), <String, String>{
      'level': 'warn',
      'levels': 'error,fatal',
      'module': 'session',
      'op': 'engine.',
      'traceId': 't',
      'sessionId': 's',
      'userId': 'u',
      'q': 'boom !ping',
      'from': '2026-11-28T11:00:00.000Z',
      'before': 'e1.5',
      'limit': '500',
    });
    expect(page.lines.map((LogLine l) => l.cursor), <String>['e1.1', 'e1.2']);
    expect(page.lines.last.level, LogLevel.info);
    expect(page.lastCursor, 'e1.9');
    expect(page.gap, 2);
    expect(page.disabled, isFalse);
  });

  test('the facets, the trace and the level', () async {
    http.adapter.body = jsonEncode(<String, Object?>{
      'modules': <Object?>[
        <String, Object?>{'value': 'session', 'count': 3},
      ],
      'ops': <Object?>[],
      'levels': <Object?>[
        <String, Object?>{'value': 'warn', 'count': 1},
      ],
    });
    final LogFacets facets = await logs.facets(const LogFilter(q: 'x'));
    expect(path(), '/diagnostics/logs/facets');
    expect(query(), <String, String>{'q': 'x'});
    expect(facets.modules.single, const LogFacet('session', 3));

    http.adapter.body = jsonEncode(<String, Object?>{
      'traceId': 'a/b',
      'entries': <Object?>[lineJson('e1.1', traceId: 'a/b')],
      'pairs': <Object?>[
        <String, Object?>{
          'op': 'http.request',
          'startCursor': 'e1.1',
          'endCursor': null,
          'pending': true,
        },
      ],
    });
    final LogTrace trace = await logs.trace('a/b');
    expect(http.adapter.requests.last.uri.toString(), endsWith('/diagnostics/logs/traces/a%2Fb'));
    expect(trace.pairs.single.pending, isTrue);

    http.adapter.body = jsonEncode(<String, Object?>{
      'current': 'debug',
      'configured': 'info',
      'elevatedSince': null,
      'changedBy': null,
    });
    expect((await logs.level()).current, LogLevel.debug);
    expect((await logs.setLevel(LogLevel.debug)).configured, LogLevel.info);
    expect(http.adapter.requests.last.method, 'PUT');
    expect((await logs.revertLevel()).elevatedSince, isNull);
    expect(http.adapter.requests.last.method, 'DELETE');
  });

  test('S-144 · the export is written to the share folder, named by the app', () async {
    http.adapter
      ..contentType = 'application/x-ndjson'
      ..body = '{"cursor":"e1.1"}\n';

    final ExportedLog file = await logs.export(const LogFilter(level: LogLevel.warn));

    expect(path(), '/diagnostics/logs/export');
    expect(query(), <String, String>{'level': 'warn'});
    expect(file.name, 'backend-log-2026-11-28T12-30-05-007Z.jsonl');
    expect(File(file.path).readAsStringSync(), '{"cursor":"e1.1"}\n');
    expect(file.path, contains('${Platform.pathSeparator}share${Platform.pathSeparator}'));
  });

  test('the health: read, run everything, and run one', () async {
    http.adapter.body = jsonEncode(reportJson());

    final HealthReport report = await health.read();
    expect(path(), '/diagnostics/health');
    expect(report.status, HealthStatus.fail);
    expect(report.traceId, 'trace-run');
    expect(report.items.first.params, <String, String>{'port': '5432'});
    expect(report.items.last.engine!.displayName, 'Claude Code');

    await health.run();
    expect(path(), '/diagnostics/health/run');
    expect(http.adapter.requests.last.data, <String, Object?>{});

    await health.run(checks: <String>['database']);
    expect(http.adapter.requests.last.data, <String, Object?>{
      'checks': <String>['database'],
    });
  });

  test('an answer of the wrong shape is the unexpected failure, never a crash', () async {
    http.adapter.body = '{"status":"ok"}';

    await expectLater(health.read(), throwsA(isA<UnexpectedFailure>()));
    await expectLater(logs.capabilities(), throwsA(isA<UnexpectedFailure>()));
  });

  test('S-150 · a backend that does not answer is a network failure', () async {
    http.adapter.unreachable.add('/diagnostics/health');

    await expectLater(health.read(), throwsA(isA<NetworkFailure>()));
  });
}
