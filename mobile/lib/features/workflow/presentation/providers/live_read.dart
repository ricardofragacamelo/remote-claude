/// What every live screen of the workflows does the same way (plan 32, B-40): it holds the one watch,
/// reads again by its route when the watch says stale (S-209) or the app comes back from the
/// background, hands every event in order to its own controller to apply (S-208), and reads again
/// after each change the person asks — a refusal included (S-216). A read the watch announced
/// something during is started again: an answer older than an event never lands over it (D-80).
library;

import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_watch.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

/// Never read again on its own: the screen offers to, and the watch does when it must.
Duration? neverRetry(int retryCount, Object error) => null;

/// Runs [change], logs how it ended — the verb and the ids, never more — and answers the failure,
/// or `null` when it went.
Future<Failure?> applyChange(
  AppLogger logger,
  String verb,
  Map<String, Object?> ids,
  Future<void> Function() change,
) async {
  try {
    await change();
    logger.debug(
      'workflow changed',
      op: LogOp.workflowChange,
      fields: <String, Object?>{'verb': verb, ...ids},
    );
    return null;
  } on Object catch (error) {
    final Failure failure = asFailure(error);
    logger.debug(
      'workflow not changed',
      op: LogOp.workflowChange,
      fields: <String, Object?>{'verb': verb, ...ids, 'err': failure.code},
    );
    return failure;
  }
}

/// The reading of one screen, kept live.
mixin LiveRead<T> on $AsyncNotifier<T> {
  /// How many events of the watch were applied — what tells a read older than one of them (D-80).
  int _heard = 0;

  /// What the screen shows, read from its route.
  Future<T> read();

  /// [read], started again for as long as the watch announced something while it was on its way
  /// (D-80): the server answered before that event, so its answer would undo it — "Running" left on
  /// a step that already waits, after the read a control asks for (D-72).
  Future<T> readFresh() async {
    int before;
    T answer;
    do {
      before = _heard;
      answer = await read();
    } while (before != _heard && ref.mounted);
    return answer;
  }

  /// Applies one event of the watch, in order, without reading again.
  void apply(WorkflowEvent event);

  /// What a `build` answers: the watch held, the repository watched, and the first read — read again
  /// as [readFresh] does, when the watch announced something while it was on its way (D-80).
  Future<T> firstRead() {
    follow();
    ref.watch(workflowRepositoryProvider);
    return readFresh();
  }

  /// Holds the watch for as long as the controller lives.
  void follow() => holdWatch(ref, (WorkflowSignal signal) {
    switch (signal) {
      case WorkflowStale():
        unawaited(refresh());
      case WorkflowApplied(:final WorkflowEvent event):
        _heard += 1;
        apply(event);
    }
  });

  /// Reads it again — the retry its error offers, a lost frame, a refusal.
  Future<void> refresh() async {
    final AsyncValue<T> next = await AsyncValue.guard(readFresh);
    if (ref.mounted) {
      state = next;
    }
  }

  /// Back from the background, it is read again: what changed meanwhile was not heard (S-209).
  void lifecycleChanged(AppLifecycleState lifecycle) {
    if (lifecycle == AppLifecycleState.resumed) {
      unawaited(refresh());
    }
  }

  /// Runs [change] as [applyChange] does, then reads again either way; answers the failure.
  Future<Failure?> changeAndRead(
    String verb,
    Map<String, Object?> ids,
    Future<void> Function() change,
  ) async {
    final Failure? failure = await applyChange(ref.read(appLoggerProvider), verb, ids, change);
    if (ref.mounted) {
      await refresh();
    }
    return failure;
  }
}
