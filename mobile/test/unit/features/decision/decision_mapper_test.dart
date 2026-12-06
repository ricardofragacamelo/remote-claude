/// The box's bodies, read as the app's entities (plan 31, B-16).
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/decision/data/mappers/decision_mapper.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';

Map<String, Object?> _decision(
  String id, {
  Map<String, Object?> extra = const <String, Object?>{},
}) => <String, Object?>{
  'id': id,
  'source': 'explicit',
  'sourceRef': null,
  'title': 'Pick',
  'context': null,
  'questions': <Object?>[
    <String, Object?>{
      'id': 'q1',
      'prompt': 'Which?',
      'kind': 'single',
      'options': <Object?>[
        <String, Object?>{
          'id': 'a',
          'label': 'Left',
          'description': null,
          'consequence': null,
          'needsText': false,
          'prefill': null,
        },
      ],
      'allowOther': false,
      'recommendation': <String, Object?>{'option': 'a', 'why': 'safe', 'confidence': 'high'},
    },
  ],
  'evidence': <Object?>[
    <String, Object?>{'kind': 'folder', 'ref': '/srv'},
    <String, Object?>{'kind': 'session', 'ref': 'ses-1'},
  ],
  'blocks': 'run',
  'deadline': '2026-12-06T12:05:00.000Z',
  'onDeadline': 'stop',
  'status': 'open',
  'answer': <Object?>[],
  'answeredBy': null,
  'answeredFrom': null,
  'answeredByDeviceId': null,
  'answeredAt': null,
  'closedReason': null,
  'seenAt': null,
  'createdAt': '2026-12-06T12:00:00.000Z',
  'session': null,
  'permissionRequestId': null,
  'request': null,
  ...extra,
};

void main() {
  test('reads a decision whole: its question, recommendation, session, deadline', () {
    final DecisionItem? decision = decisionFrom(_decision('d1'));

    expect(decision?.questions.single.kind, DecisionQuestionKind.single);
    expect(decision?.questions.single.recommendation?.names('a'), isTrue);
    expect(decision?.evidenceSessionId, 'ses-1');
    expect(decision?.deadline, DateTime.utc(2026, 12, 6, 12, 5));
    expect(decision?.isOpen, isTrue);
    expect(decision?.isProjected, isFalse);
  });

  test('reads every status and kind, and a kind it does not know as unknown', () {
    for (final (String status, DecisionStatus expected) in <(String, DecisionStatus)>[
      ('answered', DecisionStatus.answered),
      ('superseded', DecisionStatus.superseded),
      ('cancelled', DecisionStatus.cancelled),
      ('expired', DecisionStatus.expired),
    ]) {
      expect(
        decisionFrom(_decision('d', extra: <String, Object?>{'status': status}))?.status,
        expected,
      );
    }
    final Map<String, Object?> body = _decision('d2');
    for (final (String kind, DecisionQuestionKind expected) in <(String, DecisionQuestionKind)>[
      ('multi', DecisionQuestionKind.multi),
      ('confirm', DecisionQuestionKind.confirm),
      ('text', DecisionQuestionKind.text),
      ('list', DecisionQuestionKind.unknown),
    ]) {
      final Map<String, Object?> question = <String, Object?>{
        ...((body['questions']! as List<Object?>).first! as Map<String, Object?>),
        'kind': kind,
        'recommendation': null,
      };
      expect(
        decisionFrom(<String, Object?>{
          ...body,
          'questions': <Object?>[question],
        })?.questions.single.kind,
        expected,
      );
    }
  });

  test('drops what it cannot read: a status, an instant, a shape — never the whole box', () {
    expect(decisionFrom(_decision('d', extra: <String, Object?>{'status': 'pending'})), isNull);
    expect(decisionFrom(_decision('d', extra: <String, Object?>{'createdAt': 'soon'})), isNull);
    expect(decisionFrom(<String, Object?>{'id': 1}), isNull);
    expect(decisionFrom('nope'), isNull);

    final DecisionBox? box = decisionBoxFrom(<String, Object?>{
      'items': <Object?>[
        _decision('d1'),
        _decision('bad', extra: <String, Object?>{'status': 'x'}),
      ],
      'open': 2,
      'nextCursor': null,
    });
    expect(box?.items.map((DecisionItem item) => item.id), <String>['d1']);
    expect(decisionBoxFrom(<String, Object?>{'items': 'x'}), isNull);
    expect(decisionBoxFrom(null), isNull);
  });

  test('writes the body of an answer, leaving out what was not given', () {
    expect(
      answerBodyOf(const <DecisionAnswerItem>[
        DecisionAnswerItem(questionId: 'q1', selected: <String>['a'], text: 'why'),
        DecisionAnswerItem(questionId: 'q2', other: 'mine'),
      ]),
      <String, Object?>{
        'answers': <Object?>[
          <String, Object?>{
            'questionId': 'q1',
            'selected': <String>['a'],
            'text': 'why',
          },
          <String, Object?>{'questionId': 'q2', 'selected': <String>[], 'other': 'mine'},
        ],
      },
    );
  });
}
