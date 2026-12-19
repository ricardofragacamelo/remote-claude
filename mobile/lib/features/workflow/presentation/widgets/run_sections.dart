/// The parts of a run's screen, one under the other — the vertical version of the web's panel
/// (plan 32, B-42, S-213): the head, then the errors with their remediations, the timeline and the
/// decisions, each a section that says so when it has nothing.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// One fact of the head: what it is, and what it says now.
Widget _fact(TextTheme text, String label, String value) => ListTile(
  dense: true,
  title: Text(label, style: text.labelMedium),
  subtitle: Text(value, style: text.bodyLarge),
);

/// The head of the run, as it is now: its state, how long, what it spent and what waits.
class RunHead extends StatelessWidget {
  const RunHead({required this.run, super.key});

  final WorkflowRun run;

  @override
  Widget build(BuildContext context) {
    final RunSummary summary = run.summary;
    final AppLocalizations l10n = AppLocalizations.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final String duration = durationText(l10n, summary.durationMs);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Padding(
          padding: const EdgeInsets.fromLTRB(Tokens.spaceMd, Tokens.spaceMd, Tokens.spaceMd, 0),
          child: Text(summary.workflowName, style: text.titleLarge),
        ),
        _fact(text, l10n.workflowRunStatus, runStatusText(l10n, summary.status)),
        if (duration.isNotEmpty) _fact(text, l10n.workflowRunDuration, duration),
        _fact(text, l10n.workflowRunSpent, costText(l10n, summary.cost)),
        if (run.waiting > 0)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceMd),
            child: NoteLine(l10n.workflowRunWaiting(run.waiting)),
          ),
      ],
    );
  }
}

/// Under the head: the errors, each with what it offers as large buttons — held while one is applied
/// (S-214) and saying who applied one, here or on the web (S-216) —, the timeline and the decisions.
class RunBody extends StatelessWidget {
  const RunBody({required this.run, required this.onRemedy, this.onLog, super.key});

  final WorkflowRun run;

  /// Opens the log of an error (plan 34, S-205).
  final void Function(String log)? onLog;
  final void Function(int errorSeq, String action)? onRemedy;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final void Function(int errorSeq, String action)? remedy = onRemedy;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        _Section(
          title: l10n.workflowRunErrors,
          none: l10n.workflowRunNoErrors,
          children: <Widget>[
            for (final RunStep step in run.failed)
              _ErrorCard(
                step: step,
                applied: run.appliedTo(step.seq),
                onChoose: remedy == null ? null : (String action) => remedy(step.seq, action),
                onLog: onLog,
              ),
          ],
        ),
        _Section(
          title: l10n.workflowRunTimeline,
          none: l10n.workflowRunNoSteps,
          children: <Widget>[for (final RunStep step in run.steps) RunStepTile(step: step)],
        ),
        _Section(
          title: l10n.workflowRunDecisions,
          none: l10n.workflowRunNoDecisions,
          children: <Widget>[
            for (final RunDecision decision in run.decisions)
              ListTile(
                title: Text(
                  run.summary.imported && !decision.answered
                      ? l10n.workflowRunOpenAtOrigin(decision.title)
                      : _decisionText(l10n, decision),
                ),
              ),
          ],
        ),
      ],
    );
  }

  String _decisionText(AppLocalizations l10n, RunDecision decision) {
    final String title = keyedText(l10n, decision.titleKey, decision.titleParams, decision.title);
    if (!decision.answered) {
      return l10n.workflowRunDecisionWaiting(title);
    }
    return decision.from == 'mobile'
        ? l10n.workflowRunDecisionAnsweredMobile(title)
        : l10n.workflowRunDecisionAnsweredWeb(title);
  }
}

/// A heading, then [children] — or the line that says there is nothing.
class _Section extends StatelessWidget {
  const _Section({required this.title, required this.none, required this.children});

  final String title;
  final String none;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: <Widget>[
      SectionHeading(title),
      if (children.isEmpty) ListTile(title: Text(none)) else ...children,
    ],
  );
}

/// One error: what went wrong, what was applied to it, and what it offers.
/// The remediations the app leaves to the web, where the workflow is edited and the timeline is
/// drawn (plan 34, B-35, S-206).
const Set<String> webOnlyRemediations = <String>{'editAndResume', 'resumeFrom'};

/// What an error offers, as large buttons — the ones the app leaves to the web said as such; held
/// while [choose] is `null` (the run panel's and its flow's, plan 36, B-29).
List<Widget> remedyChoices(
  AppLocalizations l10n,
  List<String> actions,
  ValueChanged<String>? choose,
) => <Widget>[
  for (final String action in actions)
    if (webOnlyRemediations.contains(action))
      NoteLine(l10n.workflowRemedyOnWeb(remediationText(l10n, action)))
    else
      FilledButton.tonal(
        key: ValueKey<String>('remedy-$action'),
        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
        onPressed: choose == null ? null : () => choose(action),
        child: Text(remediationText(l10n, action)),
      ),
];

class _ErrorCard extends StatelessWidget {
  const _ErrorCard({
    required this.step,
    required this.applied,
    required this.onChoose,
    required this.onLog,
  });

  final RunStep step;
  final RunRemediation? applied;

  /// Chooses one of its remediations; `null` while one is on its way.
  final ValueChanged<String>? onChoose;

  /// Opens its log.
  final void Function(String log)? onLog;

  @override
  Widget build(BuildContext context) {
    final RunError error = step.error!;
    final AppLocalizations l10n = AppLocalizations.of(context);
    final TextTheme text = Theme.of(context).textTheme;
    final RunRemediation? done = applied;
    final String? details = error.details;
    final ValueChanged<String>? choose = onChoose;

    return Card(
      margin: const EdgeInsets.symmetric(horizontal: Tokens.spaceMd, vertical: Tokens.spaceSm),
      child: Padding(
        padding: const EdgeInsets.all(Tokens.spaceMd),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: Tokens.spaceSm,
          children: <Widget>[
            Text(step.step, style: text.labelLarge),
            Text(runErrorText(l10n, error), style: text.bodyLarge),
            if (deliveryText(l10n, error) case final String delivery)
              _DeliveryLine(seq: step.seq, channel: error.params['channel'], text: delivery),
            if (details != null) SelectableText(details),
            if (error.cause case final String cause) Text(l10n.workflowRunDiagnosis(cause)),
            if ((error.log, onLog) case (final String log, final void Function(String) open?))
              OutlinedButton(
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                onPressed: () => open(log),
                child: Text(l10n.workflowEvidenceSeeLog),
              ),
            if (done != null) Semantics(liveRegion: true, child: Text(appliedText(l10n, done))),
            if (error.open) ...remedyChoices(l10n, error.remediations, choose),
          ],
        ),
      ),
    );
  }
}

/// Which channel failed to deliver, and how — with the channel's icon (plan 37, B-17, S-101).
class _DeliveryLine extends StatelessWidget {
  const _DeliveryLine({required this.seq, required this.channel, required this.text});

  final int seq;
  final String? channel;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    key: ValueKey<String>('run-delivery-$seq'),
    spacing: Tokens.spaceSm,
    children: <Widget>[
      Icon(switch (channel) {
        'mail' => Icons.mail_outline,
        'webhook' => Icons.webhook,
        _ => Icons.outbox_outlined,
      }),
      Expanded(child: Text(text)),
    ],
  );
}

/// One entry of the timeline, opened for its prompt, its output and its error — the same in the
/// run's timeline and in the sheet of a node of its flow (plan 36, B-29).
class RunStepTile extends StatelessWidget {
  const RunStepTile({required this.step, super.key});

  final RunStep step;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final RunError? error = step.error;

    return ExpansionTile(
      key: ValueKey<int>(step.seq),
      title: Text(l10n.workflowRunStep(step.seq, step.step, stepStatusText(l10n, step.status))),
      expandedCrossAxisAlignment: CrossAxisAlignment.start,
      childrenPadding: const EdgeInsets.fromLTRB(Tokens.spaceMd, 0, Tokens.spaceMd, Tokens.spaceMd),
      children: <Widget>[
        ..._block(context, l10n.workflowRunPrompt, step.prompt),
        ..._block(context, l10n.workflowRunOutput, step.output),
        if (answeredText(l10n, step) case final String answered) NoteLine(answered),
        if (error != null) NoteLine(runErrorText(l10n, error)),
        // A session of an imported run whose conversation is not here (plan 33, B-17).
        if (step.session?.available == false) NoteLine(l10n.workflowRunConversationElsewhere),
      ],
    );
  }

  List<Widget> _block(BuildContext context, String title, String? text) => text == null
      ? const <Widget>[]
      : <Widget>[
          Text(title, style: Theme.of(context).textTheme.labelLarge),
          SelectableText(text, style: const TextStyle(fontFamily: 'monospace')),
        ];
}
