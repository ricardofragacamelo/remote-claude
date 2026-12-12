import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_event.dart';
import 'package:remote_claude/features/permission/domain/entities/question.dart';
import 'package:remote_claude/features/permission/domain/entities/workflow_answer.dart';

/// What a workflow answering a request is, as values (plan 35, B-23): two of them are the same when
/// everything they say is — what the queue relies on to tell a new frame from a replayed one.
void main() {
  const WorkflowRef deps = WorkflowRef(workflowId: 'w', workflowName: 'deps');
  const WorkflowRecommendation pnpm = WorkflowRecommendation(
    confidence: Confidence.low,
    answers: <QuestionAnswer>[
      QuestionAnswer(questionId: 'q1', selected: <String>['pnpm'], other: 'yarn'),
    ],
    why: 'the lockfile',
  );

  test('a workflow, a recommendation and a handover are equal by what they say', () {
    expect(deps, const WorkflowRef(workflowId: 'w', workflowName: 'deps'));
    expect(deps, isNot(const WorkflowRef(workflowId: 'w', workflowName: 'deps', runId: 'r')));
    expect(pnpm.labels, <String>['pnpm', 'yarn']);
    expect(pnpm, isNot(const WorkflowRecommendation(confidence: Confidence.high, approve: true)));
    expect(
      const HandOver(reason: HandOverReason.conflict, conflict: <WorkflowRef>[deps]),
      const HandOver(reason: HandOverReason.conflict, conflict: <WorkflowRef>[deps]),
    );
    expect(
      const HandOver(reason: HandOverReason.unsure),
      isNot(const HandOver(reason: HandOverReason.lowConfidence, recommendation: pnpm)),
    );
  });

  test('a handover event, and a reset of the feed, are equal by what they carry', () {
    final DateTime at = DateTime.utc(2026, 12, 12, 12);

    expect(
      PermissionHandedOver(
        requestId: 'r',
        expiresAt: at,
        handOver: const HandOver(reason: HandOverReason.timeout),
      ),
      PermissionHandedOver(
        requestId: 'r',
        expiresAt: at,
        handOver: const HandOver(reason: HandOverReason.timeout),
      ),
    );
    expect(const PermissionFeedReset(), const PermissionFeedReset());
  });
}
