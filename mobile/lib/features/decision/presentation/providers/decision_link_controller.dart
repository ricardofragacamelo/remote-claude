/// One decision by its link — the push of a decision opens it (plan 31, B-19).
library;

import 'dart:async';

import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/decision/decision_providers.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'decision_link_controller.g.dart';

Duration? _neverRetry(int retryCount, Object error) => null;

/// The decision [decisionId], read from the server before anything is drawn — the push may have
/// sat in the tray while another screen answered it — and marked seen once, when open (D-11). Never
/// read again on its own: its error offers to.
@Riverpod(retry: _neverRetry)
Future<DecisionItem> decisionLink(Ref ref, String decisionId) async {
  final DecisionItem decision = await ref.watch(decisionRepositoryProvider).one(decisionId);

  if (decision.isOpen) {
    unawaited(
      ref.read(decisionRepositoryProvider).seen(decisionId).catchError((Object error) {
        ref
            .read(appLoggerProvider)
            .warn(
              'decision not marked seen',
              op: LogOp.decisionFollow,
              fields: <String, Object?>{'decisionId': decisionId, 'error': '$error'},
            );
      }),
    );
  }

  return decision;
}
