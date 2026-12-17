/// One run on the phone (plan 32, B-42): the web's panel, one part under the other — the head, the
/// controls of its state as large buttons, the errors with their remediations, the timeline and the
/// decisions (S-213, S-214). Live by the watch; read again when the app comes back (S-209) and after
/// a refusal, which is said in words (S-216). A push of a run lands here (S-219).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/features/files/domain/entities/download.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/ports/run_files.dart';
import 'package:remote_claude/features/workflow/domain/usecases/share_run.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/run_exchange.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/ask_first.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/remedy_sheet.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/run_batches.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/run_evidence.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/run_on_web.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/run_sections.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/workflow_screen.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The run screen.
class WorkflowRunPage extends ConsumerStatefulWidget {
  const WorkflowRunPage({required this.runId, super.key});

  /// From the route — a push or a link lands here with the run already decided.
  final String runId;

  @override
  ConsumerState<WorkflowRunPage> createState() => _WorkflowRunPageState();
}

class _WorkflowRunPageState extends ConsumerState<WorkflowRunPage> {
  /// A control or a remediation on its way: every button waits for it.
  bool _busy = false;

  /// The last one the server refused.
  Failure? _failure;

  /// A file of the run on its way to the share sheet, and how much of it arrived (plan 33, B-25).
  DownloadCancel? _sharing;
  double? _fraction;

  /// How the last share ended, when it is worth a word.
  String? _shared;

  WorkflowRunController get _run => ref.read(workflowRunControllerProvider(widget.runId).notifier);

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return WorkflowScreen<WorkflowRun>(
      title: l10n.workflowRunTitle,
      help: l10n.workflowRunHelpBody,
      value: ref.watch(workflowRunControllerProvider(widget.runId)),
      labels: LoadedLabels(
        loading: l10n.workflowRunLoading,
        emptyTitle: l10n.workflowRunNoSteps,
        emptyDescription: l10n.workflowRunNoSteps,
      ),
      onRetry: () => unawaited(_run.refresh()),
      onLifecycle: _run.lifecycleChanged,
      actions: <Widget>[
        // Its flow, drawn as the web draws it (plan 36, B-29) — opened by its route: the flow
        // feature reads the run through this feature's barrel, and is never imported back.
        IconButton(
          tooltip: l10n.workflowFlowOpen,
          icon: const Icon(Icons.account_tree_outlined),
          onPressed: () => unawaited(context.push<void>(workflowRunFlowRouteFor(widget.runId))),
        ),
        PopupMenuButton<RunShareFormat>(
          tooltip: l10n.workflowRunShareMenu,
          icon: const Icon(Icons.ios_share),
          enabled: _sharing == null,
          onSelected: (RunShareFormat format) => unawaited(_share(format)),
          itemBuilder: (BuildContext context) => <PopupMenuEntry<RunShareFormat>>[
            PopupMenuItem<RunShareFormat>(
              value: RunShareFormat.report,
              child: Text(l10n.workflowRunShareReport),
            ),
            PopupMenuItem<RunShareFormat>(
              value: RunShareFormat.bundle,
              child: Text(l10n.workflowRunSharePackage),
            ),
          ],
        ),
      ],
      builder: (WorkflowRun run) => ListView(
        padding: const EdgeInsets.only(bottom: Tokens.spaceLg),
        children: <Widget>[
          if (_sharing case final DownloadCancel sharing)
            RunShareStrip(fraction: _fraction, onStop: sharing.cancel),
          if (_shared case final String note) NoteLine(note),
          ImportedRunBadge(summary: run.summary, origin: run.importOrigin),
          RetentionNote(
            retention: run.retention,
            onSharePackage: _sharing == null
                ? () => unawaited(_share(RunShareFormat.bundle))
                : null,
          ),
          RunHead(run: run),
          _Controls(run: run.summary, busy: _busy, onControl: _control),
          RunOnWeb(run: run),
          RefusalLine(failure: _failure),
          if (run.items.isNotEmpty) ...<Widget>[
            BatchesSection(
              run: run,
              now: DateTime.now().toUtc(),
              actions: BatchActions(
                onControl: _busy
                    ? null
                    : (RunItem item, ItemControl control) => _item(run, item, control),
                onLog: _openLog,
                onDiff: (RunItem item) => unawaited(
                  openRunEvidence(
                    context,
                    runId: widget.runId,
                    item: item.index,
                    title: AppLocalizations.of(context).workflowEvidenceDiffTitle(item.name),
                  ),
                ),
              ),
            ),
            NotesSection(run: run),
          ],
          RunBody(
            run: run,
            onRemedy: _busy
                ? null
                : (int errorSeq, String action) => _remedy(run, errorSeq, action),
            onLog: _openLog,
          ),
        ],
      ),
    );
  }

  void _control(RunControl control) =>
      unawaited(_act(ask: control.destructive ? control : null, act: () => _run.control(control)));

  void _openLog(String log) => unawaited(
    openRunEvidence(
      context,
      runId: widget.runId,
      log: log,
      title: AppLocalizations.of(context).workflowEvidenceLogTitle(log),
    ),
  );

  /// A remediation: guidance and a rule are written first, in a sheet (plan 34, B-35, S-203).
  void _remedy(WorkflowRun run, int errorSeq, String action) {
    if (action == 'retryWithGuidance' || action == 'grantRuleAndRetry') {
      unawaited(_remedyWritten(run, errorSeq, action));
      return;
    }
    unawaited(
      _act(
        ask: action == 'stop' ? RunControl.stop : null,
        act: () => _run.remedy(errorSeq, action),
      ),
    );
  }

  Future<void> _remedyWritten(WorkflowRun run, int errorSeq, String action) async {
    final String? written = await askRemedyText(
      context,
      runId: widget.runId,
      errorSeq: errorSeq,
      action: action,
      draft: remedyDraftOf(run, errorSeq, action),
    );
    if (written == null || !mounted) {
      return;
    }
    await _act(
      ask: null,
      act: () => action == 'retryWithGuidance'
          ? _run.remedyWith(errorSeq, action, text: written)
          : _run.remedyWith(errorSeq, action, rulePattern: written),
    );
  }

  /// A control of a batch: skipping and repeating are asked first; repeating one that committed
  /// asks whether to take its commit back; taking one over opens its chat (S-204).
  Future<void> _item(WorkflowRun run, RunItem item, ItemControl control) async {
    if (!await _confirmItem(item, control)) {
      return;
    }
    final bool revert = control == ItemControl.retry && item.committed && await _askRevert();
    await _act(ask: null, act: () => _run.controlItem(item.index, control, revertCommit: revert));
    if (control == ItemControl.takeover) {
      _openChat(run, item);
    }
  }

  /// Skipping and repeating are asked first; the others apply at once.
  Future<bool> _confirmItem(RunItem item, ItemControl control) async {
    if (!control.asked) {
      return true;
    }
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool skip = control == ItemControl.skip;
    return askFirst(
      context,
      title: skip ? l10n.workflowItemSkipTitle(item.name) : l10n.workflowItemRetryTitle(item.name),
      body: skip ? l10n.workflowItemSkipBody : l10n.workflowItemRetryBody,
      keep: l10n.workflowItemKeep,
      confirm: itemControlText(l10n, control),
    );
  }

  /// Whether to take the commit of a batch back before it runs again (S-116).
  Future<bool> _askRevert() async {
    if (!mounted) {
      return false;
    }
    final AppLocalizations l10n = AppLocalizations.of(context);
    return askFirst(
      context,
      title: l10n.workflowItemRevertTitle,
      body: l10n.workflowItemRevertBody,
      keep: l10n.workflowItemRevertKeep,
      confirm: l10n.workflowItemRevertConfirm,
      destructive: false,
    );
  }

  /// The chat of the batch taken over — its last session (S-204).
  void _openChat(WorkflowRun run, RunItem item) {
    final String? session = run
        .stepsOf(item)
        .where((RunStep step) => step.sessionId != null)
        .lastOrNull
        ?.sessionId;
    if (session != null && _failure == null && mounted) {
      unawaited(context.push<void>(sessionRouteFor(session)));
    }
  }

  /// Asks first for what ends the run, then applies it once at a time.
  Future<void> _act({required RunControl? ask, required Future<Failure?> Function() act}) async {
    if (_busy || (ask != null && !await _confirm(ask))) {
      return;
    }
    setState(() => _busy = true);
    final Failure? failure = await act();
    if (mounted) {
      setState(() {
        _busy = false;
        _failure = failure;
      });
    }
  }

  /// Shares the run as [format] (plan 33, B-25): what leaves said first (S-136), then the file in
  /// stream with its strip and its stop, then the sheet — a refusal said by its code (S-135), a
  /// cancellation said by nothing (S-131, S-134).
  Future<void> _share(RunShareFormat format) async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool go = await askFirst(
      context,
      title: l10n.workflowRunShareTitle,
      body: l10n.workflowRunShareWarning,
      keep: l10n.workflowRunShareKeep,
      confirm: l10n.workflowRunShareConfirm,
    );
    if (!go || !mounted) {
      return;
    }
    final DownloadCancel cancel = DownloadCancel();
    setState(() {
      _sharing = cancel;
      _fraction = null;
      _shared = null;
      _failure = null;
    });
    final RunShareOutcome outcome = await ref.read(shareRunProvider)(
      widget.runId,
      format,
      onProgress: (int received, int? total) {
        if (mounted && total != null && total > 0) {
          setState(() => _fraction = received / total);
        }
      },
      cancel: cancel,
    );
    if (!mounted) {
      return;
    }
    setState(() {
      _sharing = null;
      _shared = switch (outcome) {
        RunSavedInstead() => l10n.workflowRunShareSaved,
        RunShareUnavailable() => l10n.workflowRunShareUnavailable,
        _ => null,
      };
      _failure = outcome is RunShareRefused ? outcome.failure : _failure;
    });
  }

  Future<bool> _confirm(RunControl control) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool abort = control == RunControl.abort;
    return askFirst(
      context,
      title: abort ? l10n.workflowAbortTitle : l10n.workflowStopTitle,
      body: abort ? l10n.workflowAbortBody : l10n.workflowStopBody,
      keep: l10n.workflowKeepRunning,
      confirm: controlText(l10n, control),
    );
  }
}

/// The controls of the run's state, as large buttons — the destructive ones in the error colour.
class _Controls extends StatelessWidget {
  const _Controls({required this.run, required this.busy, required this.onControl});

  final RunSummary run;
  final bool busy;
  final void Function(RunControl control) onControl;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<RunControl> controls = controlsOf(run);
    final ColorScheme colors = Theme.of(context).colorScheme;

    if (controls.isEmpty) {
      return const SizedBox.shrink();
    }
    return Padding(
      padding: const EdgeInsets.all(Tokens.spaceMd),
      child: Wrap(
        spacing: Tokens.spaceSm,
        runSpacing: Tokens.spaceSm,
        children: <Widget>[
          for (final RunControl control in controls)
            FilledButton(
              style: FilledButton.styleFrom(
                minimumSize: const Size(120, 56),
                backgroundColor: control.destructive ? colors.error : null,
                foregroundColor: control.destructive ? colors.onError : null,
              ),
              onPressed: busy ? null : () => onControl(control),
              child: Text(controlText(l10n, control)),
            ),
        ],
      ),
    );
  }
}
