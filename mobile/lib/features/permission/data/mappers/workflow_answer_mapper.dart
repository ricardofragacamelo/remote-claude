/// The fields of the contract a workflow's answers add (plan 35, B-23): who is answering, who
/// answered, and why a request came back — read defensively, like every field of the wire.
library;

import 'package:remote_claude/features/permission/data/mappers/wire_fields.dart';
import 'package:remote_claude/features/permission/domain/entities/question.dart';
import 'package:remote_claude/features/permission/domain/entities/workflow_answer.dart';

/// A workflow the contract names — `handledBy`, `answeredBy`, one of a conflict —, or `null`.
WorkflowRef? workflowRefFrom(Object? value) {
  if (value is! Map<String, Object?>) {
    return null;
  }
  final String? workflowId = wireText(value, 'workflowId');
  final String? workflowName = wireText(value, 'workflowName');
  return workflowId == null || workflowName == null
      ? null
      : WorkflowRef(
          workflowId: workflowId,
          workflowName: workflowName,
          runId: wireText(value, 'runId'),
          step: wireText(value, 'step'),
        );
}

/// What a workflow would have answered, or `null` when it said nothing this build reads.
WorkflowRecommendation? recommendationFrom(Object? value) {
  if (value is! Map<String, Object?>) {
    return null;
  }
  final Confidence? confidence = switch (wireText(value, 'confidence')) {
    'low' => Confidence.low,
    'medium' => Confidence.medium,
    'high' => Confidence.high,
    _ => null,
  };
  if (confidence == null) {
    return null;
  }
  return WorkflowRecommendation(
    confidence: confidence,
    answers: questionAnswersFrom(value['answers']) ?? const <QuestionAnswer>[],
    approve: switch (wireText(value, 'decision')) {
      'approve' => true,
      'reject' => false,
      _ => null,
    },
    why: wireText(value, 'why'),
  );
}

/// Why a request came back — a reason this build does not know reads as `failed`.
HandOverReason _reasonOf(String? reason) =>
    HandOverReason.values.where((HandOverReason each) => each.name == reason).firstOrNull ??
    HandOverReason.failed;

/// A request that came back from a workflow — the `handedOver` of a request, or the frame's.
HandOver? handOverFrom(Object? value) {
  if (value is! Map<String, Object?>) {
    return null;
  }
  final Object? conflict = value['conflict'];
  return HandOver(
    reason: _reasonOf(wireText(value, 'reason')),
    recommendation: recommendationFrom(value['recommendation']),
    conflict: conflict is List<Object?>
        ? <WorkflowRef>[
            for (final Object? entry in conflict)
              if (workflowRefFrom(entry) case final WorkflowRef ref) ref,
          ]
        : const <WorkflowRef>[],
  );
}
