/// "Logs and diagnostics" — the health of the installation, for whoever is signed in (plan 18, B-44,
/// D-08, D-19).
///
/// The summary on top, the items by group with the problems first, the round trip, "This phone" and
/// the report. The report arrives already filtered by role (D-09): the screen shows what came and
/// nothing more (S-149). It reads again every minute only while it is on top and the app in front,
/// and at once when the app comes back (S-151). Logs is beside it, one tap away.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/navigation/page_observer.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/empty_view.dart';
import 'package:remote_claude/core/widgets/error_view.dart';
import 'package:remote_claude/core/widgets/loading_view.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/engine_health.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/health_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/log_capabilities_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/diagnostics_help.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_item_tile.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_summary.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_texts.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/report_panel.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/round_trip_panel.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/this_device_panel.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The health screen.
class HealthPage extends ConsumerStatefulWidget {
  const HealthPage({super.key});

  @override
  ConsumerState<HealthPage> createState() => _HealthPageState();
}

class _HealthPageState extends ConsumerState<HealthPage> with RouteAware, PageAware<HealthPage> {
  late final AppLifecycleListener _lifecycle;

  HealthController get _health => ref.read(healthControllerProvider.notifier);

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onStateChange: (AppLifecycleState lifecycle) => _health.lifecycleChanged(lifecycle),
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  // A page stacked over this one covers it: nothing is read on its own until it is on top again.
  @override
  void didPushNext() => _health.setVisible(visible: false);

  @override
  void didPopNext() => _health.setVisible(visible: true);

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final HealthBoard board = ref.watch(healthControllerProvider);
    final bool operator = ref.watch(logCapabilitiesControllerProvider).value?.operator ?? false;
    final HealthReport? report = board.report;

    return AppScreen(
      title: l10n.diagnosticsHealthTitle,
      subtitle: l10n.diagnosticsNavLabel,
      actions: <Widget>[
        IconButton(
          tooltip: l10n.diagnosticsNavLogs,
          icon: const Icon(Icons.article_outlined),
          onPressed: () => unawaited(context.push(logsRoute)),
        ),
        DiagnosticsHelp(tooltip: l10n.diagnosticsHealthHelpOpen, sections: _help),
      ],
      body: RefreshIndicator(
        onRefresh: _health.read,
        child: ListView(
          padding: const EdgeInsets.all(Tokens.spaceMd),
          children: <Widget>[
            Text(l10n.diagnosticsHealthPurpose),
            const SizedBox(height: Tokens.spaceSm),
            HealthSummary(board: board),
            ..._items(l10n, board, operator),
            const SizedBox(height: Tokens.spaceLg),
            const RoundTripPanel(),
            const SizedBox(height: Tokens.spaceLg),
            const ThisDevicePanel(),
            if (report != null) ...<Widget>[
              const SizedBox(height: Tokens.spaceLg),
              ReportPanel(report: report, operator: operator),
            ],
          ],
        ),
      ),
    );
  }

  /// The items, in whichever of the four states the reading is.
  List<Widget> _items(AppLocalizations l10n, HealthBoard board, bool operator) {
    final HealthReport? report = board.report;
    final Failure? failure = board.failure;

    if (report == null) {
      return <Widget>[
        if (failure == null) LoadingView(label: l10n.diagnosticsHealthLoading),
        if (failure != null && !board.unreachable)
          ErrorView(failure: failure, onRetry: _health.read),
      ];
    }

    if (report.items.isEmpty) {
      return <Widget>[
        EmptyView(title: l10n.diagnosticsHealthNotYet, description: l10n.diagnosticsHealthPurpose),
      ];
    }

    return <Widget>[
      for (final HealthGroup group in groupsOf(report.items)) ...<Widget>[
        SectionHeading(groupTitle(l10n, group)),
        if (operator) ?_actionOf(group),
        for (final HealthItem item in group.items)
          HealthItemTile(
            item: item,
            checking: board.checkingOne.contains(item.id),
            traceId: operator ? report.traceId : null,
            onCheckOne: () => unawaited(_health.checkOne(item.id)),
          ),
      ],
    ];
  }

  /// What the engine's extension offers in its group — the probe, for an operator (D-55).
  Widget? _actionOf(HealthGroup group) {
    final WidgetBuilder? action = engineHealthExtensions[group.engine?.id]?.action;
    return action == null ? null : Builder(builder: action);
  }

  List<(String, String)> _help(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return <(String, String)>[
      (l10n.diagnosticsHealthTitle, l10n.diagnosticsHelpWhat),
      (l10n.diagnosticsHelpStatesHeading, l10n.diagnosticsHelpStates),
      (l10n.diagnosticsHelpNotRecordedHeading, l10n.diagnosticsHelpNotRecorded),
      for (final (String Function(AppLocalizations), String Function(AppLocalizations)) check
          in coreChecks.values)
        (check.$1(l10n), check.$2(l10n)),
      (l10n.diagnosticsHelpPublicHeading, l10n.diagnosticsHelpPublicBody),
      (l10n.diagnosticsHelpOperatorHeading, l10n.diagnosticsHelpOperatorBody),
      (l10n.diagnosticsHelpReportHeading, l10n.diagnosticsHelpReportBodyApp),
      (l10n.diagnosticsHelpDeviceHeading, l10n.diagnosticsHelpDeviceBody),
      (l10n.diagnosticsHelpDoctorHeading, l10n.diagnosticsHelpDoctorBody),
      for (final EngineHealthExtension extension in engineHealthExtensions.values)
        if (extension.help != null) extension.help!(l10n),
    ];
  }
}
