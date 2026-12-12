/// A question a workflow answers, on the phone (plan 35, B-23): the card marked while it answers,
/// the same card back with the recommendation chosen already, and the line that says who answered.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/device/device.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_event.dart';
import 'package:remote_claude/features/permission/domain/entities/workflow_answer.dart';
import 'package:remote_claude/features/permission/permission.dart';
import 'package:remote_claude/features/permission/presentation/widgets/workflow_notices.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/permissions.dart';
import '../../../support/builders/questions.dart';
import '../../../support/fakes/fake_permission_repository.dart';
import '../../../support/fakes/stub_device_controller.dart';
import '../../../support/pump_app.dart';

const WorkflowRef deps = WorkflowRef(workflowId: 'w', workflowName: 'deps');

void main() {
  late AppLocalizations l10n;
  late FakePermissionRepository repository;

  setUpAll(() async {
    l10n = await englishCatalogue();
  });

  Future<void> pumpQuestion(WidgetTester tester, {WorkflowRef? handledBy}) async {
    repository = FakePermissionRepository();
    await tester.pumpApp(
      const SingleChildScrollView(child: _Panels()),
      overrides: <Override>[
        ...permissionOverrides(
          repository: repository,
          lock: FakeApprovalLock(available: true),
          clock: () => t0,
        ),
        deviceControllerAnswering(
          AsyncValue<RegisteredDevice?>.data(aRegisteredDevice(status: DeviceStatus.approved)),
        ),
        connectionStatusProvider.overrideWith(
          (Ref ref) => Stream<ConnectionStatus>.value(ConnectionStatus.ready),
        ),
      ],
    );
    await tester.pumpAndSettle();
    repository.feed.emit(
      asked(
        aQuestionRequest(
          interaction: const QuestionInteraction(questions: <Question>[tone]),
          handledBy: handledBy,
        ),
        frameId: 'frame-q',
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('S-110 · the card says the workflow answers, and stays answerable', (
    WidgetTester tester,
  ) async {
    await pumpQuestion(tester, handledBy: deps);

    expect(find.text(l10n.permissionWorkflowHandling('deps')), findsOneWidget);
    await tester.ensureVisible(find.text('Friendly'));
    await tester.tap(find.text('Friendly'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text(l10n.permissionQuestionSubmit));
    await tester.tap(find.text(l10n.permissionQuestionSubmit));
    await tester.pumpAndSettle();
    expect(repository.feed.answers, hasLength(1));
  });

  testWidgets('S-110 · back from the workflow, the same card chooses what it recommends: one tap', (
    WidgetTester tester,
  ) async {
    await pumpQuestion(tester, handledBy: deps);

    repository.feed.emit(
      PermissionHandedOver(
        requestId: 'request-q',
        expiresAt: t0.add(const Duration(minutes: 10)),
        handOver: const HandOver(
          reason: HandOverReason.lowConfidence,
          recommendation: WorkflowRecommendation(
            confidence: Confidence.low,
            answers: <QuestionAnswer>[
              QuestionAnswer(questionId: 'q3', selected: <String>['Friendly']),
            ],
            why: 'the README is **casual**',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text(l10n.permissionWorkflowHandling('deps')), findsNothing);
    expect(find.text(l10n.permissionHandedOverLowConfidence), findsOneWidget);
    expect(find.text('the README is **casual**'), findsOneWidget);
    await tester.ensureVisible(find.text(l10n.permissionQuestionSubmit));
    await tester.tap(find.text(l10n.permissionQuestionSubmit));
    await tester.pumpAndSettle();
    expect(repository.feed.answers.single.answers, const <QuestionAnswer>[
      QuestionAnswer(questionId: 'q3', selected: <String>['Friendly']),
    ]);
  });

  testWidgets('says every reason, the conflict with whom, and how sure', (
    WidgetTester tester,
  ) async {
    for (final HandOverReason reason in HandOverReason.values) {
      expect(handOverText(l10n, HandOver(reason: reason)), isNot(isEmpty));
    }
    expect(
      handOverText(
        l10n,
        const HandOver(reason: HandOverReason.conflict, conflict: <WorkflowRef>[deps]),
      ),
      contains('deps'),
    );
    expect(
      Confidence.values.map((Confidence each) => confidenceText(l10n, each)).toSet(),
      hasLength(3),
    );
  });

  testWidgets('S-105 · the line says the workflow answered', (WidgetTester tester) async {
    const PermissionOutcome allowed = PermissionOutcome(
      requestId: 'request-q',
      decision: PermissionDecision.allow,
      auto: true,
      via: AnswerVia.workflow,
      answeredBy: WorkflowRef(workflowId: 'w', workflowName: 'deps', runId: 'run-1'),
    );

    expect(outcomeSentence(l10n, allowed), l10n.permissionWorkflowAnsweredAllowed('deps'));
    expect(
      outcomeSentence(
        l10n,
        const PermissionOutcome(
          requestId: 'request-q',
          decision: PermissionDecision.deny,
          auto: true,
          via: AnswerVia.workflow,
          answeredBy: deps,
        ),
      ),
      l10n.permissionWorkflowAnsweredRefused('deps'),
    );
  });
}

class _Panels extends ConsumerWidget {
  const _Panels();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final PermissionQueue queue = ref.watch(permissionQueueControllerProvider('session-1'));

    return Column(
      children: <Widget>[
        for (final PermissionCard card in queue.pending)
          PermissionPanel(sessionId: 'session-1', card: card, now: queue.asOf ?? t0),
      ],
    );
  }
}
