/// The models of the product and a run of one, from the app (plan 34, B-34).
library;

import 'dart:math';

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/features/workflow/presentation/providers/manual_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/providers/live_read.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'template_run_controller.g.dart';

/// The models of the product.
@Riverpod(retry: neverRetry)
Future<List<WorkflowTemplate>> workflowTemplates(Ref ref) =>
    ref.watch(workflowRepositoryProvider).templates();

/// A new key for one request to run a model.
String _newKey() {
  final Random random = Random.secure();
  return List<String>.generate(
    4,
    (_) => random.nextInt(1 << 32).toRadixString(16).padLeft(8, '0'),
  ).join('-');
}

/// Starting a run of model [templateId] — where it stands as a run by hand does: the same request sent again — a second tap, a retry
/// after the network fell — carries the same `Idempotency-Key`, so it answers the same run; a form
/// changed since takes a new one (S-201).
@riverpod
class TemplateRunController extends _$TemplateRunController {
  TemplateRequest? _last;
  String _key = '';

  @override
  RunStarting build(String templateId) => const RunStarting();

  /// The key [request] travels with.
  String keyFor(TemplateRequest request) {
    if (request != _last) {
      _last = request;
      _key = _newKey();
    }
    return _key;
  }

  /// Starts the run of [request] — once at a time.
  Future<void> start(TemplateRequest request) async {
    if (state.sending) {
      return;
    }
    state = const RunStarting(sending: true);
    final String key = keyFor(request);
    RunStart? started;
    final Failure? failure = await applyChange(
      ref.read(appLoggerProvider),
      'startTemplate',
      <String, Object?>{'templateId': templateId},
      () async => started = await ref
          .read(workflowRepositoryProvider)
          .startTemplate(templateId, request, key),
    );
    if (ref.mounted) {
      state = RunStarting(started: started, failure: failure);
    }
  }
}
