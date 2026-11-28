/// The diagnostic report, for the system's share sheet (plan 18, B-45, S-156): as markdown text or a
/// JSON file, with what the backend already filtered by role and the secrets removed by shape —
/// the backend's log lines only in an operator's.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/config/app_config_provider.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/diagnostic_report.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/round_trip_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/share_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_texts.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The two ways to share [report].
class ReportPanel extends ConsumerWidget {
  const ReportPanel({required this.report, required this.operator, super.key});

  final HealthReport report;
  final bool operator;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ShareState share = ref.watch(shareControllerProvider);

    void send({required bool asJson}) => ref
        .read(shareControllerProvider.notifier)
        .shareReport(
          report: report,
          operator: operator,
          appVersion: ref.read(appConfigProvider).appVersion,
          backendVersion: ref.read(connectionStatsProvider).serverVersion,
          words: ReportWordsOf(l10n),
          asJson: asJson,
        );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        SectionHeading(l10n.diagnosticsReportTitle),
        Text(l10n.diagnosticsReportPurpose),
        if (!operator) Text(l10n.diagnosticsReportNoLines),
        const SizedBox(height: Tokens.spaceSm),
        Wrap(
          spacing: Tokens.spaceSm,
          children: <Widget>[
            OutlinedButton.icon(
              icon: const Icon(Icons.share),
              label: Text(l10n.diagnosticsReportShareText),
              onPressed: share.busy ? null : () => send(asJson: false),
            ),
            OutlinedButton.icon(
              icon: const Icon(Icons.data_object),
              label: Text(l10n.diagnosticsReportShareJson),
              onPressed: share.busy ? null : () => send(asJson: true),
            ),
          ],
        ),
        if (share.sheetFailed) Text(l10n.diagnosticsShareFailed),
      ],
    );
  }
}

/// The words of the markdown, in the catalogue's language.
class ReportWordsOf implements ReportWords {
  const ReportWordsOf(this.l10n);

  final AppLocalizations l10n;

  @override
  String get heading => l10n.diagnosticsReportHeading;

  @override
  String generated(String at) => l10n.diagnosticsReportGenerated(at);

  @override
  String versions(String app, String backend) => l10n.diagnosticsReportVersionsApp(app, backend);

  @override
  String summary(String status, String at) => l10n.diagnosticsReportSummary(status, at);

  @override
  String get checks => l10n.diagnosticsReportChecks;

  @override
  String get lines => l10n.diagnosticsReportLines;

  @override
  String checkText(HealthItem item) => checkTextOf(l10n, item);
}
