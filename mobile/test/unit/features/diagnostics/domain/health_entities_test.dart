/// The health as the app models it: states, groups and their order, the merge of one check, the
/// trace chain, and the report shared (plan 18, B-40, B-44, B-45, S-148, S-156).
library;

import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/diagnostic_report.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/trace_chain.dart';

import '../../../../support/builders/diagnostics.dart';

class _Words implements ReportWords {
  @override
  String get heading => 'Report';
  @override
  String generated(String at) => 'at $at';
  @override
  String versions(String app, String backend) => 'app $app backend $backend';
  @override
  String summary(String status, String at) => '$status $at';
  @override
  String get checks => 'Checks';
  @override
  String get lines => 'Lines';
  @override
  String checkText(HealthItem item) => 'says ${item.id}';
}

void main() {
  group('states and categories', () {
    test('an unknown word is unknown, or the server', () {
      expect(HealthStatus.fromWire('fail'), HealthStatus.fail);
      expect(HealthStatus.fromWire('sideways'), HealthStatus.unknown);
      expect(HealthCategory.fromWire('engine'), HealthCategory.engine);
      expect(HealthCategory.fromWire('elsewhere'), HealthCategory.server);
    });

    test('a problem is fail, timeout or warn — the worst first', () {
      expect(HealthStatus.values.where((HealthStatus s) => s.isProblem), hasLength(3));
      expect(
        (HealthStatus.values.toList()
          ..sort((HealthStatus a, HealthStatus b) => a.severity - b.severity)),
        <HealthStatus>[
          HealthStatus.fail,
          HealthStatus.timeout,
          HealthStatus.warn,
          HealthStatus.unknown,
          HealthStatus.skipped,
          HealthStatus.ok,
        ],
      );
    });
  });

  test('S-148 · groups with a problem first, an engine by its name, problems first inside', () {
    const HealthEngine claude = HealthEngine(id: 'claude', displayName: 'Claude Code');
    final List<HealthGroup> groups = groupsOf(<HealthItem>[
      anItem('process'),
      anItem('database', category: HealthCategory.database),
      anItem('engine:claude', category: HealthCategory.engine, engine: claude),
      anItem(
        'claude.installation',
        category: HealthCategory.engine,
        engine: claude,
        status: HealthStatus.warn,
      ),
      anItem('push', category: HealthCategory.mobile, status: HealthStatus.fail),
    ]);

    expect(groups.map((HealthGroup g) => g.id), <String>[
      'engine:claude',
      'mobile',
      'server',
      'database',
    ]);
    expect(groups.first.items.first.id, 'claude.installation');
    expect(groups.first.engine, claude);
    expect(groups.first.hasProblem, isTrue);
  });

  test('one check run alone takes its place, and a new one joins at the end', () {
    final HealthReport report = aReport(<HealthItem>[anItem('database'), anItem('push')]);
    final HealthReport merged = report.merged(
      aReport(<HealthItem>[
        anItem('push', status: HealthStatus.fail),
        anItem('disk', status: HealthStatus.warn),
      ], traceId: null),
    );

    expect(merged.items.map((HealthItem i) => i.id), <String>['database', 'push', 'disk']);
    expect(merged.status, HealthStatus.fail);
    expect(merged.problems, 2);
    expect(merged.traceId, 'trace-run');
    expect(worstOf(<HealthItem>[anItem('a', status: HealthStatus.warn)]), HealthStatus.warn);
    expect(worstOf(const <HealthItem>[]), HealthStatus.ok);
  });

  group('the trace chain — S-142', () {
    test('each op is a layer', () {
      expect(layerOf('http.request'), TraceLayer.edge);
      expect(layerOf('ws.inbound'), TraceLayer.edge);
      expect(layerOf('db.query'), TraceLayer.database);
      expect(layerOf('engine.output'), TraceLayer.engine);
      expect(layerOf('session.start'), TraceLayer.application);
      expect(layerOf(null), TraceLayer.application);
    });

    test('lines by layer, pairs with their duration, errors and the one hanging counted', () {
      final TraceChain chain = TraceChain.of(
        LogTrace(
          traceId: 't',
          lines: <LogLine>[
            aLine('1', op: 'http.request', time: DateTime.utc(2026, 1, 1, 0, 0, 0)),
            aLine(
              '2',
              op: 'engine.input',
              level: LogLevel.error,
              time: DateTime.utc(2026, 1, 1, 0, 0, 2),
            ),
          ],
          pairs: const <TracePair>[
            TracePair(op: 'http.request', startCursor: '1', pending: true),
            TracePair(
              op: 'engine.input',
              startCursor: '2',
              endCursor: '3',
              durationMs: 5,
              pending: false,
            ),
          ],
        ),
      );

      expect(chain.groups.map((TraceGroup g) => g.layer), <TraceLayer>[
        TraceLayer.edge,
        TraceLayer.engine,
      ]);
      expect(chain.errors, 1);
      expect(chain.pending, 1);
      expect(chain.spanMs, 2000);
      expect(chain.bars.last.durationMs, 5);
      expect(chain.bars.last.props, contains(5));
      expect(chain.groups.first.props, isNotEmpty);
      expect(chain.props, isNotEmpty);
      expect(chain.isEmpty, isFalse);
      expect(
        TraceChain.of(
          const LogTrace(traceId: 't', lines: <LogLine>[], pairs: <TracePair>[]),
        ).isEmpty,
        isTrue,
      );
    });
  });

  group('the diagnostic report — S-156', () {
    final HealthReport report = aReport(<HealthItem>[
      anItem(
        'identity',
        status: HealthStatus.fail,
        reason: 'HEALTH_IDENTITY_UNREACHABLE',
        details: <String, Object?>{'issuer': 'https://id?token=abc123&x=1'},
      ),
    ]);

    test('the shapes of a secret are redacted, whatever field they slipped into', () {
      expect(redactText('Bearer abc.def'), 'Bearer [REDACTED]');
      expect(redactText('jwt eyJa.eyJb.sig'), 'jwt [REDACTED]');
      expect(redactText('password: "hunter2"'), 'password: "[REDACTED]"');
      expect(redactText('nothing here'), 'nothing here');
    });

    test('only an operator carries log lines — whatever is passed in', () {
      final DiagnosticReport user = DiagnosticReport(
        report: report,
        operator: false,
        appVersion: '0.0.2',
        backendVersion: '1.0.0',
        generatedAt: DateTime.utc(2026, 11, 28),
        lines: <LogLine>[aLine('x')],
      );
      final Map<String, Object?> json = jsonDecode(user.toJson()) as Map<String, Object?>;

      expect(user.lines, isNull);
      expect(json.containsKey('lines'), isFalse);
      expect(user.toJson(), isNot(contains('abc123')));
      expect(user.toMarkdown(_Words()), isNot(contains('Lines')));
    });

    test('an operator\'s carries the lines, in the JSON and in the markdown', () {
      final DiagnosticReport operator = DiagnosticReport(
        report: report,
        operator: true,
        appVersion: '0.0.2',
        backendVersion: null,
        generatedAt: DateTime.utc(2026, 11, 28),
        lines: <LogLine>[aLine('x', msg: 'token=s3cret leaked', op: 'db.query')],
      );
      final String markdown = operator.toMarkdown(_Words());

      expect((jsonDecode(operator.toJson()) as Map<String, Object?>)['lines'], hasLength(1));
      expect(markdown, contains('# Report'));
      expect(markdown, contains('app 0.0.2 backend —'));
      expect(
        markdown,
        contains('- **fail** `identity` (HEALTH_IDENTITY_UNREACHABLE) — says identity'),
      );
      expect(markdown, contains('## Lines'));
      expect(markdown, contains('token=[REDACTED]'));
      expect(markdown, isNot(contains('s3cret')));
    });
  });
}
