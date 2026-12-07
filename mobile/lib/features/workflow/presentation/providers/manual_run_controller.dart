/// A run by hand from the phone (plan 32, B-42, S-215): the form drawn from the inputs of the
/// **active** version — never a newer one waiting for review —, and how the start ended, the
/// fields the server refused included.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_repository.dart';
import 'package:remote_claude/features/workflow/presentation/providers/live_read.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'manual_run_controller.g.dart';

/// What a workflow with nothing active refuses — the server's own words for it.
const Failure notActive = ServerFailure(
  code: 'WORKFLOW_NOT_ACTIVE',
  messageKey: 'workflow.error.notActive',
  traceId: unknownTraceId,
);

/// The form of a run of [workflowId]: its name and the inputs of its active version.
@Riverpod(retry: neverRetry)
Future<RunForm> runForm(Ref ref, String workflowId) async {
  final WorkflowRepository repository = ref.watch(workflowRepositoryProvider);
  final WorkflowDetail detail = await repository.detail(workflowId);
  final WorkflowActivation? active = detail.active;
  if (active == null) {
    throw notActive;
  }
  return RunForm(
    workflowId: workflowId,
    name: detail.name,
    inputs: await repository.inputsOf(workflowId, active.version),
  );
}

/// Where the start of a run stands.
class RunStarting extends Equatable {
  const RunStarting({this.sending = false, this.started, this.failure});

  final bool sending;

  /// How it was taken, once it was.
  final RunStart? started;
  final Failure? failure;

  /// Why each field was refused, by its name (S-215).
  Map<String, String> get problems => <String, String>{
    for (final FailureDetail detail in failure?.details ?? const <FailureDetail>[])
      detail.field: detail.rule,
  };

  @override
  List<Object?> get props => <Object?>[sending, started, failure];
}

/// Starting a run of [workflowId].
@riverpod
class ManualRunController extends _$ManualRunController {
  @override
  RunStarting build(String workflowId) => const RunStarting();

  /// Starts the run with [values] — once at a time.
  Future<void> start(List<RunInput> inputs, Map<String, String> values) async {
    if (state.sending) {
      return;
    }
    state = const RunStarting(sending: true);
    RunStart? started;
    final Failure? failure = await applyChange(
      ref.read(appLoggerProvider),
      'start',
      <String, Object?>{'workflowId': workflowId},
      () async =>
          started = await ref.read(workflowRepositoryProvider).start(workflowId, inputs, values),
    );
    if (ref.mounted) {
      state = RunStarting(started: started, failure: failure);
    }
  }
}
