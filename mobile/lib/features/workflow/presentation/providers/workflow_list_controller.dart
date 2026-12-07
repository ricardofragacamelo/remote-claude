/// The workflows on the phone (plan 32, B-41): the list, live by the watch — a workflow changed, the
/// global switch moved on the web (S-212) —, and what the phone may do to them: turn one off, turn
/// the version that already ran on again (D-34), pause and resume them all.
library;

import 'dart:async';

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_repository.dart';
import 'package:remote_claude/features/workflow/presentation/providers/live_read.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'workflow_list_controller.g.dart';

/// The workflows of the person, and the global switch.
@Riverpod(retry: neverRetry)
class WorkflowListController extends _$WorkflowListController with LiveRead<WorkflowList> {
  @override
  Future<WorkflowList> build() {
    follow();
    return ref.watch(workflowRepositoryProvider).list();
  }

  WorkflowRepository get _repository => ref.read(workflowRepositoryProvider);

  @override
  Future<WorkflowList> read() => _repository.list();

  /// A workflow changed, or the global switch moved — on the web too (S-212): read again.
  @override
  void apply(WorkflowEvent event) {
    if (event is DefinitionChanged) {
      unawaited(refresh());
    }
  }

  /// Turns [id] off — asked first, on the screen (S-210).
  Future<Failure?> deactivate(String id) =>
      _change('deactivate', <String, Object?>{'workflowId': id}, () => _repository.deactivate(id));

  /// Turns [activation] of [id] on again — a version somebody reviewed and turned on before (D-34).
  Future<Failure?> reactivate(String id, WorkflowActivation activation) => _change(
    'reactivate',
    <String, Object?>{'workflowId': id, 'version': activation.version},
    () => _repository.activate(id, activation),
  );

  /// The global switch (S-212).
  Future<Failure?> setPaused({required bool paused}) async {
    final WorkflowList? list = state.value;
    if (list == null) {
      return null;
    }
    return applyChange(
      ref.read(appLoggerProvider),
      paused ? 'pause' : 'resume',
      const <String, Object?>{},
      () async {
        final WorkflowList next = await _repository.setPaused(list, paused: paused);
        if (ref.mounted) {
          state = AsyncValue<WorkflowList>.data(next);
        }
      },
    );
  }

  /// [change], then the list read again — and what each sheet offers, which changed with it.
  Future<Failure?> _change(String verb, Map<String, Object?> ids, Future<void> Function() change) =>
      changeAndRead(verb, ids, change).whenComplete(() {
        if (ref.mounted) {
          ref.invalidate(workflowDetailProvider);
        }
      });
}

/// One workflow, whole — what its sheet offers is read from here, never from the row (D-34).
@Riverpod(retry: neverRetry)
Future<WorkflowDetail> workflowDetail(Ref ref, String workflowId) =>
    ref.watch(workflowRepositoryProvider).detail(workflowId);
