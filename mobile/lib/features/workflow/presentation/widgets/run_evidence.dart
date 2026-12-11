/// A log or a diff of a run, on a small screen (plan 34, B-35, S-205).
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_run_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// Opens the log [log] of run [runId], or — with no log — the diff of batch [item].
Future<void> openRunEvidence(
  BuildContext context, {
  required String runId,
  required String title,
  String? log,
  int? item,
}) => Navigator.of(context).push<void>(
  MaterialPageRoute<void>(
    builder: (BuildContext _) =>
        RunEvidencePage(ask: (runId: runId, log: log, item: item), title: title),
  ),
);

/// The text the run kept, as text — never markup —, the lines wrapped or scrolled sideways, as
/// the file viewer does; said so when only its start and end were kept.
class RunEvidencePage extends ConsumerStatefulWidget {
  const RunEvidencePage({required this.ask, required this.title, super.key});

  final RunEvidenceAsk ask;
  final String title;

  @override
  ConsumerState<RunEvidencePage> createState() => _RunEvidencePageState();
}

class _RunEvidencePageState extends ConsumerState<RunEvidencePage> {
  bool _wrap = true;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return AppScreen(
      title: widget.title,
      actions: <Widget>[
        IconButton(
          tooltip: _wrap ? l10n.workflowEvidenceNoWrap : l10n.workflowEvidenceWrap,
          icon: Icon(_wrap ? Icons.wrap_text : Icons.notes),
          onPressed: () => setState(() => _wrap = !_wrap),
        ),
      ],
      body: LoadedView<RunEvidenceText>(
        value: ref.watch(runEvidenceProvider(widget.ask)),
        labels: LoadedLabels(
          loading: l10n.workflowEvidenceLoading,
          emptyTitle: l10n.workflowEvidenceEmpty,
          emptyDescription: '',
        ),
        onRetry: () => ref.invalidate(runEvidenceProvider(widget.ask)),
        builder: (RunEvidenceText evidence) => _Text(evidence: evidence, wrap: _wrap),
      ),
    );
  }
}

class _Text extends StatelessWidget {
  const _Text({required this.evidence, required this.wrap});

  final RunEvidenceText evidence;
  final bool wrap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Widget text = SelectableText(
      evidence.text.isEmpty ? l10n.workflowEvidenceEmpty : evidence.text,
      style: const TextStyle(fontFamily: 'monospace'),
    );
    return ListView(
      padding: const EdgeInsets.all(Tokens.spaceMd),
      children: <Widget>[
        if (evidence.truncated) NoteLine(l10n.workflowEvidenceTruncated),
        if (wrap) text else SingleChildScrollView(scrollDirection: Axis.horizontal, child: text),
      ],
    );
  }
}
