/// The diagnostic report the app shares (plan 18, B-45, S-156): the web's `health-report.ts`, in Dart.
///
/// Built from what the backend already filtered by role — a root that is not this person's never
/// reached the phone —, with the backend's log lines **only** for an operator, whatever is passed in;
/// and the whole text goes through the same redaction by shape the backend applies when a line is
/// read, once more, before it leaves the app (D-49).
library;

import 'dart:convert';

import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';

/// What is put in the place of a secret the report would otherwise carry.
const String redactedMark = '[REDACTED]';

/// Text shapes of a secret: a JWT, a bearer credential, and `token=`-like pairs.
final List<(RegExp, String Function(Match))> _secretShapes = <(RegExp, String Function(Match))>[
  (RegExp(r'\beyJ[\w-]+\.[\w-]+\.[\w-]+'), (Match _) => redactedMark),
  (
    RegExp(r'\b(Bearer)\s+[\w.~+/=-]+', caseSensitive: false),
    (Match match) => '${match[1]} $redactedMark',
  ),
  (
    RegExp(
      r'''\b(access_token|refresh_token|id_token|token|secret|password|api[_-]?key)(["']?\s*[=:]\s*["']?)[^\s"'&,}]+''',
      caseSensitive: false,
    ),
    (Match match) => '${match[1]}${match[2]}$redactedMark',
  ),
];

/// [text] with every shape of a secret replaced.
String redactText(String text) => _secretShapes.fold(
  text,
  (String current, (RegExp, String Function(Match)) shape) =>
      current.replaceAllMapped(shape.$1, shape.$2),
);

/// The words of the markdown, in the person's language — the screen's to give.
abstract interface class ReportWords {
  String get heading;
  String generated(String at);
  String versions(String app, String backend);
  String summary(String status, String at);
  String get checks;
  String get lines;

  /// What a check says, translated.
  String checkText(HealthItem item);
}

/// The report, as a document.
class DiagnosticReport {
  /// The report of [report] for this person: [lines] go in only when [operator] holds.
  DiagnosticReport({
    required this.report,
    required this.operator,
    required this.appVersion,
    required this.backendVersion,
    required this.generatedAt,
    List<LogLine>? lines,
  }) : lines = operator ? lines : null;

  final HealthReport report;
  final bool operator;
  final String appVersion;
  final String? backendVersion;
  final DateTime generatedAt;

  /// The last `warn+` lines of the backend — an operator's only.
  final List<LogLine>? lines;

  /// The report as JSON, redacted.
  String toJson() => redactText(
    const JsonEncoder.withIndent('  ').convert(<String, Object?>{
      'generatedAt': generatedAt.toUtc().toIso8601String(),
      'versions': <String, Object?>{'app': appVersion, 'backend': backendVersion},
      'status': report.status.name,
      'checkedAt': report.checkedAt.toUtc().toIso8601String(),
      'operator': operator,
      'checks': <Object?>[for (final HealthItem item in report.items) _check(item)],
      if (lines != null) 'lines': <Object?>[for (final LogLine line in lines!) line.toJson()],
    }),
  );

  /// The report as markdown, in the person's language, redacted.
  String toMarkdown(ReportWords words) {
    final List<String> text = <String>[
      '# ${words.heading}',
      '',
      words.generated(generatedAt.toUtc().toIso8601String()),
      words.versions(appVersion, backendVersion ?? '—'),
      words.summary(report.status.name, report.checkedAt.toUtc().toIso8601String()),
      '',
      '## ${words.checks}',
      for (final HealthItem item in report.items)
        '- **${item.status.name}** `${item.id}`'
            '${item.reason == null ? '' : ' (${item.reason})'} — ${words.checkText(item)}',
    ];
    final List<LogLine>? kept = lines;

    if (kept != null) {
      text
        ..addAll(<String>['', '## ${words.lines}', '', '```'])
        ..addAll(<String>[
          for (final LogLine line in kept)
            '${line.time?.toUtc().toIso8601String() ?? ''} ${line.level.name} '
                '${line.op ?? ''} ${line.msg}',
        ])
        ..add('```');
    }

    return redactText(text.join('\n'));
  }

  Map<String, Object?> _check(HealthItem item) => <String, Object?>{
    'id': item.id,
    'category': item.category.name,
    'status': item.status.name,
    'reason': ?item.reason,
    'messageKey': item.messageKey,
    'params': item.params,
    'details': ?item.details,
  };
}
