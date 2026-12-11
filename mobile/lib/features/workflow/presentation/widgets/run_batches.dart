/// The batches of a run on the phone (plan 34, B-35): how far they went, a row per batch that
/// opens on what it left, the notes, and the controls of each.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// What the batches ask of the page: a control of one, and a log or a diff to open.
class BatchActions {
  const BatchActions({required this.onControl, required this.onLog, required this.onDiff});

  /// `null` while something is on its way.
  final void Function(RunItem item, ItemControl control)? onControl;
  final void Function(String log) onLog;
  final void Function(RunItem item) onDiff;
}

/// The states a batch can be skipped from — before it runs, or stopped (S-94).
const Set<ItemStatus> _skippable = <ItemStatus>{
  ItemStatus.pending,
  ItemStatus.blocked,
  ItemStatus.failed,
};

/// Whether the last control of the run took a batch over — what a hand back answers.
bool _takenOver(WorkflowRun run) {
  final Iterable<RunRemediation> controls = run.remediations.where(
    (RunRemediation entry) => entry.errorSeq == null || entry.action == 'takeOver',
  );
  final String? last = controls.isEmpty ? null : controls.last.action;
  return last == 'item.takeover' || last == 'takeOver';
}

/// The controls batch [item] offers where it is — the backend still has the last word.
List<ItemControl> controlsOfBatch(WorkflowRun run, RunItem item) => run.summary.imported
    ? const <ItemControl>[]
    : <ItemControl>[
        for (final ItemControl control in ItemControl.values)
          if (_rules[control]!(run, item)) control,
      ];

/// Whether a person holds [item] of [run] — taken over, the run paused for it.
bool _held(WorkflowRun run, RunItem item) =>
    _takenOver(run) && run.summary.status == RunStatus.paused && item.status == ItemStatus.blocked;

/// The states of a run a batch can be repeated in (S-95), and taken over in (S-88).
const Set<RunStatus> _halted = <RunStatus>{RunStatus.paused, RunStatus.stopped};
const Set<RunStatus> _takeable = <RunStatus>{RunStatus.paused, RunStatus.failed};

/// The states of a batch with nothing left to take over.
const Set<ItemStatus> _finished = <ItemStatus>{ItemStatus.done, ItemStatus.skipped};

/// When each control of a batch applies.
final Map<ItemControl, bool Function(WorkflowRun run, RunItem item)> _rules =
    <ItemControl, bool Function(WorkflowRun, RunItem)>{
      ItemControl.skip: (WorkflowRun run, RunItem item) =>
          _skippable.contains(item.status) && run.summary.status != RunStatus.succeeded,
      ItemControl.retry: (WorkflowRun run, RunItem item) =>
          _halted.contains(run.summary.status) && item.status != ItemStatus.pending,
      ItemControl.takeover: (WorkflowRun run, RunItem item) =>
          !_held(run, item) &&
          _takeable.contains(run.summary.status) &&
          !_finished.contains(item.status),
      ItemControl.handback: _held,
    };

/// How far the batches went, and a row per batch (S-202).
class BatchesSection extends StatelessWidget {
  const BatchesSection({required this.run, required this.actions, required this.now, super.key});

  final WorkflowRun run;
  final BatchActions actions;
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final RunProgress progress = run.progress;
    final String said = l10n.workflowBatchesProgress(progress.done, progress.total);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        SectionHeading(l10n.workflowBatchesTitle),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceMd),
          child: Semantics(
            label: said,
            child: LinearProgressIndicator(
              value: progress.total == 0 ? 0 : progress.done / progress.total,
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(Tokens.spaceMd),
          child: ExcludeSemantics(child: Text(said)),
        ),
        for (final RunItem item in run.batches)
          BatchTile(run: run, item: item, actions: actions, now: now),
      ],
    );
  }
}

/// One batch: its line, and — opened — its note, its verification, its commit and its controls.
class BatchTile extends StatelessWidget {
  const BatchTile({
    required this.run,
    required this.item,
    required this.actions,
    required this.now,
    super.key,
  });

  final WorkflowRun run;
  final RunItem item;
  final BatchActions actions;
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<String> facts = <String>[
      itemStatusText(l10n, item.status),
      durationText(l10n, item.durationAt(now)?.inMilliseconds),
      ?_costOf(l10n),
      l10n.workflowBatchesAttempts(item.attempts),
      ?item.verification?.headline,
      ?item.commit?.short,
    ];
    return ExpansionTile(
      key: ValueKey<String>('batch-${item.loopSeq}-${item.index}'),
      title: Text(item.name),
      subtitle: Text(facts.where((String fact) => fact.isNotEmpty).join(' · ')),
      expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
      childrenPadding: const EdgeInsets.fromLTRB(Tokens.spaceMd, 0, Tokens.spaceMd, Tokens.spaceMd),
      children: <Widget>[
        if (item.status == ItemStatus.blocked) NoteLine(l10n.workflowBatchesParked),
        if (item.handoff case final RunHandoff handoff) HandoffNote(handoff: handoff),
        if (item.verification case final RunVerification verification)
          ..._verification(context, l10n, verification),
        if (item.committed)
          OutlinedButton(
            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
            onPressed: () => actions.onDiff(item),
            child: Text(l10n.workflowEvidenceSeeDiff),
          ),
        for (final ItemControl control in controlsOfBatch(run, item))
          Padding(
            padding: const EdgeInsets.only(top: Tokens.spaceSm),
            child: FilledButton.tonal(
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
              onPressed: actions.onControl == null ? null : () => actions.onControl!(item, control),
              child: Text(itemControlText(l10n, control)),
            ),
          ),
      ],
    );
  }

  String? _costOf(AppLocalizations l10n) {
    final List<double> costs = <double>[
      for (final RunStep step in run.stepsOf(item))
        if (step.cost case final String cost) double.tryParse(cost) ?? 0,
    ];
    return costs.isEmpty
        ? null
        : l10n.workflowBatchesCost(
            costs.reduce((double a, double b) => a + b).toStringAsFixed(2),
            run.summary.cost.unit,
          );
  }

  List<Widget> _verification(
    BuildContext context,
    AppLocalizations l10n,
    RunVerification verification,
  ) => <Widget>[
    Text(l10n.workflowBatchesVerification, style: Theme.of(context).textTheme.labelLarge),
    SelectableText(verification.summary, style: const TextStyle(fontFamily: 'monospace')),
    if (verification.log case final String log)
      OutlinedButton(
        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
        onPressed: () => actions.onLog(log),
        child: Text(l10n.workflowEvidenceSeeLog),
      ),
  ];
}

/// The note a batch session gave back — text of the agent, shown as text (D-06).
class HandoffNote extends StatelessWidget {
  const HandoffNote({required this.handoff, super.key});

  final RunHandoff handoff;

  @override
  Widget build(BuildContext context) {
    final TextTheme text = Theme.of(context).textTheme;
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String status = switch (handoff.status) {
      'partial' => l10n.workflowNotePartial,
      'blocked' => l10n.workflowNoteBlocked,
      _ => l10n.workflowNoteDone,
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: Tokens.spaceSm,
      children: <Widget>[
        Text(l10n.workflowNoteTitle(status), style: text.labelLarge),
        SelectableText(handoff.summary),
        for (final (String title, List<String> lines) in <(String, List<String>)>[
          (l10n.workflowNoteFiles, handoff.filesChanged),
          (l10n.workflowNoteDecided, handoff.decisionsTaken),
          (l10n.workflowNoteRemaining, handoff.remaining),
          (l10n.workflowNoteIssues, handoff.openIssues),
        ])
          if (lines.isNotEmpty) ...<Widget>[
            Text(title, style: text.labelMedium),
            for (final String line in lines) Text('• $line'),
          ],
      ],
    );
  }
}

/// The note of each batch, in order (S-202).
class NotesSection extends StatelessWidget {
  const NotesSection({required this.run, super.key});

  final WorkflowRun run;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<RunItem> noted = <RunItem>[
      for (final RunItem item in run.batches)
        if (item.handoff != null) item,
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        SectionHeading(l10n.workflowNotesTitle),
        if (noted.isEmpty) ListTile(title: Text(l10n.workflowNotesNone)),
        for (final RunItem item in noted)
          ListTile(
            title: Text(item.name),
            subtitle: HandoffNote(handoff: item.handoff!),
          ),
      ],
    );
  }
}
