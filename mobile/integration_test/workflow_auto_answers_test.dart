/// Plan 35, F6 — workflows answering the questions of a session, on the real app against the real
/// backend (B-27).
///
/// The browser opens the session and prompts the recorded `plan-turn` — it asks which angle the
/// README takes, then proposes its plan —; the workflows are saved and turned on through the API, with
/// the very examples of the Playwright suite (`e2e/fixtures/workflows/`) and the same scenario
/// (`e2e/scenarios/workflow-auto-answers.json`). What is under test is the phone: the question a fixed
/// answer took, said answered by the workflow, and its step in the panel of the run; and the question a
/// responder not sure enough handed back, its recommendation chosen already, confirmed by one tap.
library;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/app/router_provider.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/features/session/presentation/widgets/conversation_view.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'support/browser_turns.dart';
import 'support/e2e_environment.dart';
import 'support/signed_in_app.dart';
import 'support/workflows_door.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final BuildConfig config = e2eConfig();
  final E2eScenario answers = E2eScenario.named('workflow-auto-answers');

  /// The example [name], watching [folder], its responder replaying [fixture].
  String example(String name, String folder, {String fixture = ''}) =>
      workflowExample(name).replaceAll('__FOLDER__', folder).replaceAll('__FIXTURE__', fixture);

  /// A phone watching the session the browser opened, with no workflow before or after — and the
  /// folder of the session, for the workflows to watch.
  Future<_Watching> watching(WidgetTester tester, String name, {String fixture = ''}) async {
    final (SignedInApp app, BrowserSocket browser, String sessionId) = await watchingTheBrowser(
      tester,
      config,
      answers,
    );
    final WorkflowsDoor door = await WorkflowsDoor.emptied(config, app.accessToken);
    final String folder = await app.browser.firstWorkspace();
    return (
      app: app,
      browser: browser,
      sessionId: sessionId,
      door: door,
      workflow: await door.active(example(name, folder, fixture: fixture)),
    );
  }

  testWidgets(
    'S-121 · a fixed answer: the question says the workflow answered it, and its run says how',
    (WidgetTester tester) async {
      final _Watching w = await watching(tester, 'answer-fixed');
      final AppLocalizations l10n = w.app.l10n;

      await turnFromTheBrowser(w.browser, w.sessionId, answers.text('fixture'));
      // The phone pumped nothing while the browser's turn ran: its conversation is drawn now.
      await pumpUntil(
        tester,
        () => find
            .descendant(of: find.byType(ConversationView), matching: find.byType(Scrollable))
            .evaluate()
            .isNotEmpty,
        what: () => 'the conversation on the phone',
      );

      await w.app
          .robot(tester)
          .seeInConversation(
            find.text(l10n.permissionWorkflowAnsweredAllowed(answers.text('fixedName'))),
          );

      // The panel of its run: the answer step, and who answered — the fixed answer.
      final List<String> runs = await w.door.runsOf(w.workflow.id);
      w.app.container.read(routerProvider).go(workflowRunRouteFor(runs.first));
      final Finder step = find.text(
        l10n.workflowRunStep(1, 'answer', stepStatusText(l10n, StepStatus.succeeded)),
      );
      await pumpUntil(tester, () => step.evaluate().isNotEmpty, what: () => 'the answer step');
      await tapOnScreen(tester, step);
      await pumpUntil(
        tester,
        () => find.text(l10n.workflowAnsweredFixed).evaluate().isNotEmpty,
        what: () => 'who answered',
      );
    },
  );

  testWidgets(
    'S-121 · a responder not sure enough: the question comes back with its choice, one tap confirms it',
    (WidgetTester tester) async {
      final _Watching w = await watching(tester, 'answer-responder', fixture: 'responder-low-turn');
      final AppLocalizations l10n = w.app.l10n;
      String? asked;

      final List<Map<String, Object?>> frames = await turnFromTheBrowser(
        w.browser,
        w.sessionId,
        answers.text('fixture'),
        whileRunning: () async {
          // Claimed by the workflow first, then handed back: the same request, on the same card.
          await pumpUntil(
            tester,
            () => w.app.queueOf(w.sessionId).pending.isNotEmpty,
            what: () => 'the question on the phone',
          );
          await w.app.robot(tester).openQuestions();
          await pumpUntil(
            tester,
            () => find.text(l10n.permissionHandedOverLowConfidence).evaluate().isNotEmpty,
            what: () => 'the recommendation on the card',
          );
          asked = w.app.queueOf(w.sessionId).pending.first.requestId;
          await tapOnScreen(tester, find.text(l10n.permissionQuestionSubmit));
          await pumpUntil(
            tester,
            () => w.app.queueOf(w.sessionId).outcomeOf(asked!) != null,
            what: () => 'the answer settled',
          );
        },
      );

      final Map<String, Object?> resolved = frames
          .where(ofType('permission.resolved'))
          .map(payloadOf)
          .firstWhere((Map<String, Object?> payload) => payload['requestId'] == asked);
      final Map<String, Object?> answer =
          (resolved['answers']! as List<Object?>).single! as Map<String, Object?>;
      expect(answer['selected'], <Object?>[answers.text('other')]);
    },
  );
}

/// A phone watching a session of the browser, the door to the workflows, and the one turned on.
typedef _Watching = ({
  SignedInApp app,
  BrowserSocket browser,
  String sessionId,
  WorkflowsDoor door,
  SavedWorkflow workflow,
});
