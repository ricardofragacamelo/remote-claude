/// What a workflow does with a question or a plan of a session (plan 35): who answers it, why it
/// came back to the person, and what it would have answered.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/features/permission/domain/entities/question.dart';

/// A workflow, as the contract names it — and, once it answered, the run and the step.
class WorkflowRef extends Equatable {
  const WorkflowRef({required this.workflowId, required this.workflowName, this.runId, this.step});

  final String workflowId;
  final String workflowName;
  final String? runId;
  final String? step;

  @override
  List<Object?> get props => <Object?>[workflowId, workflowName, runId, step];
}

/// Why a workflow handed a request back (plan 35, D-02) — a closed code, said in the app's words.
enum HandOverReason {
  unsure,
  lowConfidence,
  invalidAnswer,
  invalidOutput,
  timeout,
  failed,
  conflict,
}

/// How sure a responder said it was.
enum Confidence { low, medium, high }

/// What the workflow would have answered (D-24): a question's answers, or a plan's decision. [why]
/// is the agent's text — drawn as text, never as markup.
class WorkflowRecommendation extends Equatable {
  const WorkflowRecommendation({
    required this.confidence,
    this.answers = const <QuestionAnswer>[],
    this.approve,
    this.why,
  });

  final List<QuestionAnswer> answers;

  /// A plan: whether the reviewer would approve it — `null` on a question.
  final bool? approve;
  final String? why;
  final Confidence confidence;

  /// The labels it chose, in the order of the questions.
  List<String> get labels => <String>[
    for (final QuestionAnswer answer in answers) ...answer.selected,
    for (final QuestionAnswer answer in answers)
      if (answer.other != null) answer.other!,
  ];

  @override
  List<Object?> get props => <Object?>[answers, approve, why, confidence];
}

/// A request that came back to the person: why, what the workflow recommends, who wanted it.
class HandOver extends Equatable {
  const HandOver({
    required this.reason,
    this.recommendation,
    this.conflict = const <WorkflowRef>[],
  });

  final HandOverReason reason;
  final WorkflowRecommendation? recommendation;
  final List<WorkflowRef> conflict;

  @override
  List<Object?> get props => <Object?>[reason, recommendation, conflict];
}
