/// What every live screen of the workflows does the same way (plan 32, B-40): it holds the one watch,
/// reads again by its route when the watch says stale (S-209) or the app comes back from the
/// background, hands every event in order to its own controller to apply (S-208), and reads again
/// after each change the person asks — a refusal included (S-216).
library;

import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_watch.dart';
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
  /// What the screen shows, read from its route.
  Future<T> read();

  /// Applies one event of the watch, in order, without reading again.
  void apply(WorkflowEvent event);

  /// Holds the watch for as long as the controller lives — called from its `build`.
  void follow() => holdWatch(ref, (WorkflowSignal signal) {
    switch (signal) {
      case WorkflowStale():
        unawaited(refresh());
      case WorkflowApplied(:final WorkflowEvent event):
        apply(event);
    }
  });

  /// Reads it again — the retry its error offers, a lost frame, a refusal.
  Future<void> refresh() async {
    final AsyncValue<T> next = await AsyncValue.guard(read);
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
