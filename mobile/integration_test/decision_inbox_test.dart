/// Plan 31, F4 — the decision box in the real app, against the real backend (B-21).
///
/// The same scenario the Playwright suite reads (`e2e/scenarios/decision-inbox.json`): a decision
/// opened for the person through the door the workflow of plan 32 will come in by is answered on the
/// phone, by the steps of its card, and leaves the browser's box (S-95); and the question a live
/// session asks — a session the phone never opened — waits in the app's box, and opens the session's
/// own card (S-96, D-20).
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/features/permission/permission.dart';

import 'support/browser_turns.dart';
import 'support/decisions_door.dart';
import 'support/e2e_environment.dart';
import 'support/side_menu_robot.dart';
import 'support/signed_in_app.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final E2eScenario inbox = E2eScenario.named('decision-inbox');
  final BuildConfig config = e2eConfig();
  final DecisionWording wording = (
    question: inbox.text('question'),
    recommended: inbox.text('recommended'),
    other: inbox.text('other'),
    why: inbox.text('why'),
  );

  /// The box of the app, opened from the side menu.
  Future<void> theBox(WidgetTester tester, SignedInApp app) async {
    await fromTheSideMenu(tester, app.l10n, app.l10n.decisionsMenuEntry);
    await pumpUntil(
      tester,
      () => find.text(app.l10n.decisionsTitle).evaluate().isNotEmpty,
      what: () => 'the decision box',
    );
  }

  testWidgets(
    '${inbox.id} — a decision answered on the phone leaves the box of the browser (S-95)',
    (WidgetTester tester) async {
      final SignedInApp app = await anApprovedApp(tester, config, inbox);
      final DecisionsDoor door = DecisionsDoor(config, accessToken: app.accessToken);
      final String title = 'Release ${DateTime.now().microsecondsSinceEpoch}';
      final String id = await door.open(
        userId: app.container.read(authControllerProvider).value!.userId,
        title: title,
        wording: wording,
      );

      await theBox(tester, app);
      final Finder row = find.text(title);
      await pumpUntil(tester, () => row.evaluate().isNotEmpty, what: () => '"$title" in the box');
      await tapOnScreen(tester, row.first);

      // The card: the question, the recommended option marked — never chosen for the person.
      final Finder recommended = find.textContaining(wording.recommended);
      await pumpUntil(tester, () => recommended.evaluate().isNotEmpty, what: () => 'the card');
      expect(find.text(wording.question), findsWidgets);
      await tapOnScreen(tester, recommended.first);
      await tester.pump(const Duration(milliseconds: 300));
      await tapOnScreen(tester, find.text(app.l10n.decisionsCardAnswer).first);

      await pumpUntil(
        tester,
        () => find.text(app.l10n.decisionsOutcomeByYou).evaluate().isNotEmpty,
        what: () => 'the card saying it was answered',
      );
      expect(await door.openInTheBrowser(), isNot(contains(id)));
      expect(
        await door.asTheBrowserReadsIt(id),
        allOf(containsPair('status', 'answered'), containsPair('answeredFrom', 'mobile')),
      );
    },
  );

  testWidgets(
    '${inbox.id} — the question of a session waits in the box, and opens its card (S-96)',
    (WidgetTester tester) async {
      final SignedInApp app = await anApprovedApp(tester, config, inbox);
      final (BrowserSocket browser, String sessionId) = await aSessionOfTheBrowser(app, config);

      await theBox(tester, app);
      browser.prompt(sessionId, inbox.text('questionFixture'), text: 'ask me first');

      // Live: the box was open before the session asked.
      final Finder row = find.text(app.l10n.decisionsSourceQuestion);
      await pumpUntil(
        tester,
        () => row.evaluate().isNotEmpty,
        what: () => 'the question in the box',
      );
      await tapOnScreen(tester, row.first);

      // The session's own screen, with the card of its question (D-20).
      await pumpUntil(
        tester,
        () => find.byType(PermissionPage).evaluate().isNotEmpty,
        what: () => 'the card of the session',
      );
      await pumpUntil(
        tester,
        () => find.textContaining(inbox.texts('sections').first).evaluate().isNotEmpty,
        what: () => 'the card of the question',
      );
    },
  );
}
