/// The runs on the phone (plan 32, B-42): the list and one run, live by the watch — each event
/// applied without reading again (S-208) —, read again when a frame was lost, the socket came back
/// or the app returned from the background (S-209); and what the phone does to a run.
library;

import 'dart:async';

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_repository.dart';
import 'package:remote_claude/features/workflow/presentation/providers/live_read.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'workflow_run_controller.g.dart';

/// [runs] with [run] in its place — at the top, when it is new (S-213).
List<RunSummary> withRun(List<RunSummary> runs, RunSummary run) =>
    runs.any((RunSummary each) => each.id == run.id)
    ? <RunSummary>[for (final RunSummary each in runs) each.id == run.id ? run : each]
    : <RunSummary>[run, ...runs];

/// The runs of the person, the active ones first.
@Riverpod(retry: neverRetry)
class WorkflowRunsController extends _$WorkflowRunsController with LiveRead<List<RunSummary>> {
  @override
  Future<List<RunSummary>> build() async {
    follow();
    return activeFirst(await ref.watch(workflowRepositoryProvider).runs());
  }

  @override
  Future<List<RunSummary>> read() async =>
      activeFirst(await ref.read(workflowRepositoryProvider).runs());

  /// A run new or changed: in its place, without reading again (S-213).
  @override
  void apply(WorkflowEvent event) {
    final List<RunSummary>? runs = state.value;
    if (event is RunChanged && runs != null) {
      state = AsyncValue<List<RunSummary>>.data(activeFirst(withRun(runs, event.run)));
    }
  }
}

/// One run, whole and live.
@Riverpod(retry: neverRetry)
class WorkflowRunController extends _$WorkflowRunController with LiveRead<WorkflowRun> {
  @override
  Future<WorkflowRun> build(String runId) {
    follow();
    return ref.watch(workflowRepositoryProvider).run(runId);
  }

  WorkflowRepository get _repository => ref.read(workflowRepositoryProvider);

  @override
  Future<WorkflowRun> read() => _repository.run(runId);

  /// Applies [control] — a destructive one was asked first, on the screen (S-214).
  Future<Failure?> control(RunControl control) => _act(control.wire, <String, Object?>{
    'runId': runId,
  }, () => _repository.control(runId, control));

  /// Applies the remediation [action] to the error of the entry [errorSeq] (S-214, S-216).
  Future<Failure?> remedy(int errorSeq, String action) => _act('remedy', <String, Object?>{
    'runId': runId,
    'error': errorSeq,
    'action': action,
  }, () => _repository.remedy(runId, errorSeq: errorSeq, action: action));

  /// Runs [act]; the head it answers is applied at once, and the run is read again either way — a
  /// refusal (the `409` of a remediation another screen applied) included, so what is on screen is
  /// what is (S-216).
  Future<Failure?> _act(String verb, Map<String, Object?> ids, Future<RunSummary> Function() act) =>
      changeAndRead(verb, ids, () async {
        final RunSummary head = await act();
        _with((WorkflowRun run) => run.withSummary(head));
      });

  void _with(WorkflowRun Function(WorkflowRun run) change) {
    final WorkflowRun? run = ref.mounted ? state.value : null;
    if (run != null) {
      state = AsyncValue<WorkflowRun>.data(change(run));
    }
  }

  /// Every event of this run, in its place (S-208); another run's, nothing.
  @override
  void apply(WorkflowEvent event) {
    switch (event) {
      case RunChanged(:final RunSummary run) when run.id == runId:
        _with((WorkflowRun open) => open.withSummary(run));
      case StepChanged(:final RunStep step) when event.runId == runId:
        _with((WorkflowRun open) => open.withStep(step));
      case ErrorRaised(:final int stepSeq, :final RunError error) when event.runId == runId:
        _with((WorkflowRun open) => open.withError(stepSeq, error));
      case RemediationApplied(:final RunRemediation remediation) when event.runId == runId:
        _with((WorkflowRun open) => open.withRemediation(remediation));
      default:
        break;
    }
  }
}

/// The name of the workflow that opened the run [runId] — what a session it opened says (S-218).
@Riverpod(retry: neverRetry)
Future<String> workflowRunName(Ref ref, String runId) async =>
    (await ref.watch(workflowRepositoryProvider).run(runId)).summary.workflowName;
