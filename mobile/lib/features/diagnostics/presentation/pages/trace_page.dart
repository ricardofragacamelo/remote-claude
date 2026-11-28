/// The chain of one `traceId`, full screen (plan 18, B-40, S-142): the layers it crossed, each pair of
/// I/O with its duration, the one left hanging and the errors marked — and the list filtered by it.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/agent_names.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/trace_chain.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/trace_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/log_row_tile.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The chain of [traceId].
class TracePage extends ConsumerWidget {
  const TracePage({required this.traceId, super.key});

  final String traceId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return AppScreen(
      title: l10n.diagnosticsTraceTitle,
      subtitle: traceId,
      actions: <Widget>[
        IconButton(
          tooltip: l10n.diagnosticsTraceFilter,
          icon: const Icon(Icons.filter_list),
          onPressed: () => context.go(logsRouteForTrace(traceId)),
        ),
      ],
      body: LoadedView<TraceChain>(
        value: ref.watch(logTraceProvider(traceId)),
        labels: LoadedLabels(
          loading: l10n.diagnosticsTraceLoading,
          emptyTitle: l10n.diagnosticsTraceTitle,
          emptyDescription: l10n.diagnosticsTraceEmpty,
        ),
        isEmpty: (TraceChain chain) => chain.isEmpty,
        onRetry: () => ref.invalidate(logTraceProvider(traceId)),
        builder: (TraceChain chain) => _Chain(chain: chain),
      ),
    );
  }
}

class _Chain extends StatelessWidget {
  const _Chain({required this.chain});

  final TraceChain chain;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Color hanging = Theme.of(context).colorScheme.error;

    return ListView(
      padding: const EdgeInsets.all(Tokens.spaceMd),
      children: <Widget>[
        Text(
          l10n.diagnosticsTraceSummary('${chain.spanMs}', '${chain.errors}', '${chain.pending}'),
        ),
        SectionHeading(l10n.diagnosticsTraceBars),
        for (final TraceBar bar in chain.bars)
          ListTile(
            dense: true,
            leading: Icon(
              bar.pending ? Icons.hourglass_top : Icons.swap_horiz,
              color: bar.pending ? hanging : null,
            ),
            title: Text(bar.op),
            subtitle: Text(
              bar.pending
                  ? l10n.diagnosticsTracePending
                  : l10n.diagnosticsLogsDuration('${bar.durationMs ?? 0}'),
            ),
          ),
        for (final TraceGroup group in chain.groups) ...<Widget>[
          SectionHeading(_layer(context, l10n, group.layer)),
          for (final LogLine line in group.lines) LogLineTile(line: line),
        ],
      ],
    );
  }

  String _layer(BuildContext context, AppLocalizations l10n, TraceLayer layer) => switch (layer) {
    TraceLayer.edge => l10n.diagnosticsTraceLayerEdge,
    TraceLayer.application => l10n.diagnosticsTraceLayerApplication,
    TraceLayer.database => l10n.diagnosticsTraceLayerDatabase,
    TraceLayer.engine => l10n.diagnosticsTraceLayerEngine(agentNameIn(context)),
  };
}
