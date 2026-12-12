/// The fields a workflow's answers add to the wire (plan 35, B-23), read as defensively as the rest.
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/permission/data/mappers/permission_mapper.dart';
import 'package:remote_claude/features/permission/data/mappers/workflow_answer_mapper.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_event.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_outcome.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_request.dart';
import 'package:remote_claude/features/permission/domain/entities/question.dart';
import 'package:remote_claude/features/permission/domain/entities/workflow_answer.dart';

import 'permission_mapper_test.dart' show envelope, requested;

void main() {
  test('reads a request a workflow is answering, and one it handed back', () {
    final PermissionRequest? taken = switch (permissionEventFrom(
      requested(<String, Object?>{
        'handledBy': <String, Object?>{'workflowId': 'w', 'workflowName': 'deps'},
      }),
    )) {
      PermissionAsked(:final PermissionRequest request) => request,
      _ => null,
    };
    final PermissionRequest? back = switch (permissionEventFrom(
      requested(<String, Object?>{
        'handedOver': <String, Object?>{
          'reason': 'unsure',
          'recommendation': <String, Object?>{'decision': 'reject', 'confidence': 'low'},
        },
      }),
    )) {
      PermissionAsked(:final PermissionRequest request) => request,
      _ => null,
    };

    expect(taken?.handledBy, const WorkflowRef(workflowId: 'w', workflowName: 'deps'));
    expect(back?.handedOver?.reason, HandOverReason.unsure);
    expect(back?.handedOver?.recommendation?.approve, isFalse);
  });

  test('reads the frame that hands a request back, and refuses one that says too little', () {
    final PermissionEvent? event = permissionEventFrom(
      envelope(
        'permission.handedOver',
        payload: <String, Object?>{
          'requestId': 'r-1',
          'reason': 'conflict',
          'expiresAt': '2026-12-12T12:10:00.000Z',
          'conflict': <Object?>[
            <String, Object?>{'workflowId': 'a', 'workflowName': 'A'},
            'nonsense',
          ],
          'recommendation': <String, Object?>{
            'answers': <Object?>[
              <String, Object?>{
                'questionId': 'q1',
                'selected': <Object?>['pnpm'],
              },
            ],
            'why': 'the lockfile',
            'confidence': 'medium',
          },
        },
      ),
    );

    expect(event, isA<PermissionHandedOver>());
    final HandOver handOver = (event! as PermissionHandedOver).handOver;
    expect(handOver.conflict, const <WorkflowRef>[WorkflowRef(workflowId: 'a', workflowName: 'A')]);
    expect(handOver.recommendation?.labels, <String>['pnpm']);
    expect(
      permissionEventFrom(
        envelope('permission.handedOver', payload: <String, Object?>{'requestId': 'r-1'}),
      ),
      isNull,
    );
  });

  test(
    'reads a reason it does not know as a failure, and a recommendation without confidence as none',
    () {
      expect(handOverFrom(<String, Object?>{'reason': 'bored'})?.reason, HandOverReason.failed);
      expect(handOverFrom('nonsense'), isNull);
      expect(recommendationFrom(<String, Object?>{'why': 'no confidence'}), isNull);
      expect(recommendationFrom(<String, Object?>{'confidence': 'certain'}), isNull);
      expect(
        recommendationFrom(<String, Object?>{'confidence': 'high', 'decision': 'approve'})?.approve,
        isTrue,
      );
      expect(recommendationFrom(<String, Object?>{'confidence': 'high'})?.approve, isNull);
      expect(workflowRefFrom(<String, Object?>{'workflowId': 'w'}), isNull);
      expect(
        const WorkflowRecommendation(
          confidence: Confidence.low,
          answers: <QuestionAnswer>[
            QuestionAnswer(questionId: 'q1', selected: <String>[], other: 'bun'),
          ],
        ).labels,
        <String>['bun'],
      );
    },
  );

  test('reads an answer of a workflow, with who answered', () {
    final PermissionOutcome? outcome = permissionOutcomeFrom(<String, Object?>{
      'requestId': 'r-1',
      'decision': 'allow',
      'auto': true,
      'via': 'workflow',
      'resolvedBy': 'auth|owner',
      'answeredBy': <String, Object?>{'workflowId': 'w', 'workflowName': 'deps', 'runId': 'run-1'},
    });

    expect(outcome?.via, AnswerVia.workflow);
    expect(outcome?.answeredBy?.runId, 'run-1');
    expect(outcome?.expired, isFalse);
  });
}
