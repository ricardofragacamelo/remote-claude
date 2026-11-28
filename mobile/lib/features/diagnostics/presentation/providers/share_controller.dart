/// Handing the log's export and the diagnostic report to the system's share sheet (plan 18, B-40,
/// B-45, S-144, S-156).
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/diagnostic_report.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/logs_repository.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'share_controller.g.dart';

/// How many of the backend's last warnings go in an operator's report (D-49).
const int reportLines = 50;

/// Where a share stands.
class ShareState extends Equatable {
  const ShareState({this.busy = false, this.failure, this.sheetFailed = false});

  /// Something is on its way: a second tap does nothing.
  final bool busy;

  /// Why the export did not come — the trail down (`SERVICE_UNAVAILABLE`), say.
  final Failure? failure;

  /// The system's sheet did not open.
  final bool sheetFailed;

  @override
  List<Object?> get props => <Object?>[busy, failure, sheetFailed];
}

/// One share at a time.
@riverpod
class ShareController extends _$ShareController {
  @override
  ShareState build() => const ShareState();

  /// Exports [filter]'s lines — the same route, redaction and trail as the web — and opens the sheet.
  Future<void> exportLogs(LogFilter filter) => _run(() async {
    final ExportedLog file = await ref.read(readLogsProvider).export(filter);
    return ref
        .read(sharerProvider)
        .shareFile(path: file.path, name: file.name, mimeType: 'application/x-ndjson');
  });

  /// Shares the diagnostic report of [report] (S-156): as markdown text in [words], or as a JSON
  /// file. The backend's last `warn+` lines go in only for an [operator] (D-49) — nobody else ever
  /// asks for them.
  Future<void> shareReport({
    required HealthReport report,
    required bool operator,
    required String appVersion,
    required String? backendVersion,
    required ReportWords words,
    required bool asJson,
  }) => _run(() async {
    final List<LogLine>? lines = operator ? await _lastWarnings() : null;
    final DiagnosticReport document = DiagnosticReport(
      report: report,
      operator: operator,
      appVersion: appVersion,
      backendVersion: backendVersion,
      generatedAt: DateTime.now(),
      lines: lines,
    );

    return asJson
        ? ref
              .read(sharerProvider)
              .shareContent(
                content: document.toJson(),
                name: 'diagnostic-report.json',
                mimeType: 'application/json',
              )
        : ref
              .read(sharerProvider)
              .shareText(text: document.toMarkdown(words), subject: words.heading);
  });

  /// The 50 last lines at `warn` or above — already redacted by the backend.
  Future<List<LogLine>> _lastWarnings() async {
    final LogPage page = await ref
        .read(readLogsProvider)
        .page(const LogFilter(level: LogLevel.warn));
    final List<LogLine> lines = page.lines;
    return lines.length <= reportLines ? lines : lines.sublist(lines.length - reportLines);
  }

  Future<void> _run(Future<ShareOutcome> Function() share) async {
    if (state.busy) {
      return;
    }
    state = const ShareState(busy: true);

    try {
      final ShareOutcome outcome = await share();
      _settle(ShareState(sheetFailed: outcome is ShareFailed));
    } on Object catch (error) {
      _settle(ShareState(failure: asFailure(error)));
    }
  }

  void _settle(ShareState next) {
    if (ref.mounted) {
      state = next;
    }
  }
}
