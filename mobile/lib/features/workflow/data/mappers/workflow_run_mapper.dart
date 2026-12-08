/// Reads the runs' bodies and the frames of the watch as the app's entities (plan 32, B-40). What
/// the screens draw is kept; the rest of the record — the trigger, the limits, the log of an error —
/// stops here.
library;

import 'dart:convert';

import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/features/workflow/data/mappers/workflow_mapper.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';

RunStatus _runStatusOf(String status) => runStatusNamed(status);

StepStatus _stepStatusOf(String status) => StepStatus.values.firstWhere(
  (StepStatus each) => each.name == status,
  orElse: () => StepStatus.unknown,
);

DateTime? _instant(String? value) => value == null ? null : DateTime.tryParse(value)?.toUtc();

RunCost _costOf(wire.WorkflowRunCost cost) =>
    RunCost(amount: cost.amount, unit: cost.unit, budget: cost.budget);

/// The head of a run, out of the fields a summary and a whole run both carry.
RunSummary _summary(
  String id,
  String status,
  wire.WorkflowRunCost cost,
  (String?, int?) timing,
  ({String? id, String name}) workflow,
  wire.WorkflowRunPosition? position, {
  String origin = 'native',
}) => RunSummary(
  id: id,
  workflowId: workflow.id,
  workflowName: workflow.name,
  status: _runStatusOf(status),
  cost: _costOf(cost),
  startedAt: _instant(timing.$1),
  durationMs: timing.$2,
  holdKind: position?.hold?.kind,
  imported: origin == 'imported',
);

/// One summary of the wire.
RunSummary runSummaryOf(wire.WorkflowRunSummary run) => _summary(
  run.id,
  run.status,
  run.cost,
  (run.startedAt, run.durationMs),
  (id: run.workflowId, name: run.workflowName),
  run.position,
  origin: run.origin,
);

/// One error of the wire; its parameters as text, which is what a sentence takes.
RunError runErrorOf(wire.WorkflowRunError error) => RunError(
  kind: error.kind,
  params: <String, String>{
    for (final MapEntry<String, Object?> entry in error.params.entries)
      if (entry.value != null) entry.key: '${entry.value}',
  },
  details: error.details,
  remediations: error.remediations,
  open: error.open,
);

const JsonEncoder _indented = JsonEncoder.withIndent('  ');

/// One entry of the timeline of the wire.
RunStep runStepOf(wire.WorkflowRunStep step) {
  final Map<String, Object?>? output = step.output;
  final wire.WorkflowRunError? error = step.error;
  return RunStep(
    seq: step.seq,
    step: step.step,
    status: _stepStatusOf(step.status),
    prompt: step.prompt,
    output: output == null ? null : _indented.convert(output),
    error: error == null ? null : runErrorOf(error),
    session: _sessionOf(step.session),
  );
}

/// The session of a step, as the phone shows it — its title, and whether its conversation is here.
RunSession? _sessionOf(wire.WorkflowRunStepSession? session) =>
    session == null ? null : RunSession(title: session.title, available: session.available);

/// One remediation of the wire.
RunRemediation runRemediationOf(wire.WorkflowRunRemediation remediation) => RunRemediation(
  at: remediation.at,
  action: remediation.action,
  errorSeq: remediation.errorSeq,
  from: remediation.from,
);

/// `GET /workflow-runs` as the runs of its page.
List<RunSummary>? runPageFrom(Object? body) => readBody(
  body,
  (Map<String, Object?> json) => <RunSummary>[
    for (final wire.WorkflowRunSummary run in wire.WorkflowRunPagePayload.fromJson(json).items)
      runSummaryOf(run),
  ],
);

/// `GET /workflow-runs/:id` as one run.
WorkflowRun? workflowRunFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.WorkflowRun run = wire.WorkflowRun.fromJson(json);
  return WorkflowRun(
    summary: _summary(
      run.id,
      run.status,
      run.cost,
      (run.startedAt, run.durationMs),
      (id: run.workflow.id, name: run.workflow.name),
      run.position,
      origin: run.origin,
    ),
    importOrigin: _importOf(run.imported),
    retention: _retentionOf(run.retention),
    steps: <RunStep>[for (final wire.WorkflowRunStep step in run.steps) runStepOf(step)],
    decisions: <RunDecision>[
      for (final wire.WorkflowRunDecision decision in run.decisions)
        RunDecision(
          id: decision.id,
          title: decision.title,
          answered: decision.status == 'answered',
          from: decision.from,
        ),
    ],
    remediations: <RunRemediation>[
      for (final wire.WorkflowRunRemediation remediation in run.remediations)
        runRemediationOf(remediation),
    ],
  );
});

/// Where an imported run came from (plan 33).
ImportOrigin? _importOf(wire.WorkflowRunImported? imported) => imported == null
    ? null
    : ImportOrigin(
        importedAt: _instant(imported.importedAt) ?? DateTime.utc(0),
        fileName: imported.fileName,
      );

/// When the retention removes a run, if soon (plan 33, D-09).
RunRetention? _retentionOf(wire.WorkflowRunRetention? retention) => retention == null
    ? null
    : RunRetention(
        leavesAt: _instant(retention.leavesAt),
        withNextRun: retention.leavesWithNextRun,
      );

/// The answer of a control or a remediation: the run's head as it is now.
RunSummary? controlAnswerFrom(Object? body) => readBody(
  body,
  (Map<String, Object?> json) => runSummaryOf(wire.WorkflowRunControlPayload.fromJson(json).run),
);
