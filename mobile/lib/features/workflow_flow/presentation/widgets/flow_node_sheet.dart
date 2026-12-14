/// The node tapped (plan 36, B-29): its executions as the run's record has them — the same entries
/// the web lists (S-142) — and, on a node whose error waits, the remediations the server offers, as
/// large buttons. The destructive ones ask first (S-143); "edit and resume" is the web's (S-144); a
/// remediation another screen applied first says what, from where and when (S-145).
library;

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/confirm_dialog.dart';
import 'package:remote_claude/core/widgets/failure_line.dart';
import 'package:remote_claude/core/widgets/loading_view.dart';
import 'package:remote_claude/core/widgets/message_strip.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_words.dart';
import 'package:remote_claude/features/workflow_flow/presentation/providers/run_graph_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The remediations that end something for good, asked first (S-143).
const Set<String> destructiveRemediations = <String>{'stop', 'skipItem'};

/// The remediations that need a text written before they apply.
const Set<String> _writtenRemediations = <String>{'retryWithGuidance', 'grantRuleAndRetry'};

/// The code of a remediation another screen applied first.
const String remediationStaleCode = 'WORKFLOW_REMEDIATION_STALE';

/// What a `409` of a remediation applied elsewhere says (S-145): what, from where and how long ago —
/// `null` for any other failure, or one that does not say when.
String? staleText(AppLocalizations l10n, Failure? failure, DateTime now) {
  if (failure == null || failure.code != remediationStaleCode) {
    return null;
  }
  final DateTime? at = DateTime.tryParse(failure.params['at'] ?? '');
  if (at == null) {
    return null;
  }
  final String from = switch (failure.params['from']) {
    'web' => l10n.workflowFlowStaleFromWeb,
    'mobile' => l10n.workflowFlowStaleFromMobile,
    'profile' => l10n.workflowFlowStaleFromProfile,
    _ => l10n.workflowFlowStaleFromElsewhere,
  };
  return l10n.workflowFlowStaleApplied(
    remediationText(l10n, failure.params['action'] ?? ''),
    from,
    durationText(l10n, math.max(0, now.difference(at).inMilliseconds)),
  );
}

/// The entries of [run] node [node] ran — of batch [item], when one is drawn and the entry belongs
/// to a batch: a step outside the loops ran for none.
List<RunStep> executionsOf(WorkflowRun run, String node, int? item) => <RunStep>[
  for (final RunStep step in run.steps)
    if (step.step == node && _ofBatch(step.itemIndex, item)) step,
];

bool _ofBatch(int? entry, int? drawn) => drawn == null || entry == null || entry == drawn;

/// Opens the sheet of node [node] of run [runId].
Future<void> openFlowNode(BuildContext context, {required String runId, required FlowNode node}) =>
    showSheet<void>(context, (BuildContext _) => FlowNodeSheet(runId: runId, node: node));

/// The sheet.
class FlowNodeSheet extends ConsumerStatefulWidget {
  const FlowNodeSheet({required this.runId, required this.node, super.key});

  final String runId;
  final FlowNode node;

  @override
  ConsumerState<FlowNodeSheet> createState() => _FlowNodeSheetState();
}

class _FlowNodeSheetState extends ConsumerState<FlowNodeSheet> {
  /// A remediation on its way: every button waits for it.
  bool _busy = false;

  /// The last one the server refused.
  Failure? _failure;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final RunFlow? flow = ref.watch(runGraphControllerProvider(widget.runId)).value?.flow;
    final AsyncValue<WorkflowRun> run = ref.watch(workflowRunControllerProvider(widget.runId));
    final NodeRun? state = flow?.stateOf(widget.node.id);

    return ListView(
      shrinkWrap: true,
      padding: const EdgeInsets.all(Tokens.spaceMd),
      children: <Widget>[
        Text(nodeName(l10n, widget.node), style: Theme.of(context).textTheme.titleLarge),
        Text(
          state == null
              ? kindText(l10n, widget.node.kind)
              : '${kindText(l10n, widget.node.kind)} · ${stateText(l10n, state.state)}',
        ),
        SectionHeading(l10n.workflowFlowExecutions),
        ..._executions(l10n, run, flow?.item),
        if (flow != null) ..._remedies(l10n, flow, run.value),
      ],
    );
  }

  List<Widget> _executions(AppLocalizations l10n, AsyncValue<WorkflowRun> run, int? item) {
    final Object? error = run.error;
    if (error != null) {
      return <Widget>[FailureLine(failure: asFailure(error))];
    }
    final WorkflowRun? loaded = run.value;
    if (loaded == null) {
      return <Widget>[LoadingView(label: l10n.workflowRunLoading)];
    }
    final List<RunStep> steps = executionsOf(loaded, widget.node.id, item);
    return steps.isEmpty
        ? <Widget>[ListTile(title: Text(l10n.workflowFlowNoExecutions))]
        : <Widget>[for (final RunStep step in steps) RunStepTile(step: step)];
  }

  List<Widget> _remedies(AppLocalizations l10n, RunFlow flow, WorkflowRun? run) {
    final List<FlowError> errors = flow.errorsOf(widget.node.id);
    if (errors.isEmpty) {
      return const <Widget>[];
    }
    return <Widget>[
      SectionHeading(l10n.workflowFlowRemediations),
      for (final FlowError error in errors)
        _ErrorRemedies(
          error: error,
          run: run,
          imported: flow.imported,
          onChoose: _busy ? null : (String action) => unawaited(_choose(error, action, run)),
        ),
      RefusalLine(failure: _failure),
      if (staleText(l10n, _failure, DateTime.now().toUtc()) case final String stale)
        Semantics(liveRegion: true, child: NoteLine(stale)),
    ];
  }

  /// A remediation: the destructive ones asked first (S-143), guidance and a rule written first.
  Future<void> _choose(FlowError error, String action, WorkflowRun? run) async {
    if (destructiveRemediations.contains(action) && !await _confirm(action)) {
      return;
    }
    final WorkflowRunController controller = ref.read(
      workflowRunControllerProvider(widget.runId).notifier,
    );
    if (!_writtenRemediations.contains(action)) {
      return _apply(() => controller.remedy(error.seq, action));
    }
    final String? written = await _write(error.seq, action, run);
    if (written == null || !mounted) {
      return;
    }
    return _apply(
      () => action == 'retryWithGuidance'
          ? controller.remedyWith(error.seq, action, text: written)
          : controller.remedyWith(error.seq, action, rulePattern: written),
    );
  }

  Future<bool> _confirm(String action) async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String name = remediationText(l10n, action);
    return await showDialog<bool>(
          context: context,
          builder: (BuildContext _) => ConfirmDialog(
            title: l10n.workflowFlowConfirmTitle(name),
            body: consequenceText(l10n, action) ?? '',
            keep: l10n.workflowRemedyCancel,
            confirm: name,
            destructive: true,
          ),
        ) ??
        false;
  }

  /// The text of a remediation that asks one, started as the run panel starts it.
  Future<String?> _write(int seq, String action, WorkflowRun? run) => askRemedyText(
    context,
    runId: widget.runId,
    errorSeq: seq,
    action: action,
    draft: remedyDraftOf(run, seq, action),
  );

  /// Applies it once at a time; the run and its flow are read again either way.
  Future<void> _apply(Future<Failure?> Function() act) async {
    setState(() => _busy = true);
    final Failure? failure = await act();
    if (!mounted) {
      return;
    }
    setState(() {
      _busy = false;
      _failure = failure;
    });
    unawaited(ref.read(runGraphControllerProvider(widget.runId).notifier).refresh());
  }
}

/// One error of the node: what went wrong, what was applied to it, and what it offers.
class _ErrorRemedies extends StatelessWidget {
  const _ErrorRemedies({
    required this.error,
    required this.run,
    required this.imported,
    required this.onChoose,
  });

  final FlowError error;
  final WorkflowRun? run;

  /// An imported run is history: nothing is offered.
  final bool imported;

  /// Chooses one of its remediations; `null` while one is on its way.
  final ValueChanged<String>? onChoose;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final RunError? wrong = run?.steps
        .where((RunStep step) => step.seq == error.seq)
        .firstOrNull
        ?.error;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: Tokens.spaceSm,
      children: <Widget>[
        if (wrong != null) Text(runErrorText(l10n, wrong)),
        if (run?.appliedTo(error.seq) case final RunRemediation done)
          Semantics(liveRegion: true, child: NoteLine(appliedText(l10n, done))),
        if (imported)
          NoteLine(l10n.workflowFlowImported)
        else
          ...remedyChoices(l10n, error.remediations, onChoose),
      ],
    );
  }
}
