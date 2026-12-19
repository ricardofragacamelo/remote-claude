/// Plan 37, F5 — the mail and the schedule of the workflows in the real app, against the doubles of the
/// stack (B-20).
///
/// The scripted backend serves an SMTP server in its own process, where the stack pointed the
/// installation's mail, and a door that writes a scheduled time in the past (B-18, D-18); both are
/// reached the way the app reaches the backend ([DeliveryDoor]). The workflows are saved and turned on
/// through the API with the very texts of the Playwright suite ([WorkflowsDoor]); what is under test is
/// the phone: the next and the missed time in the list of workflows (S-112), a refused mail's
/// remediations and its retry (S-113), and the email screen with its test (S-114).
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'support/delivery_door.dart';
import 'support/e2e_environment.dart';
import 'support/side_menu_robot.dart';
import 'support/signed_in_app.dart';
import 'support/workflow_robot.dart';
import 'support/workflows_door.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final E2eScenario delivery = E2eScenario.named('mobile-mail-webhook-schedule');
  final BuildConfig config = e2eConfig();

  /// Signed in and approved, with no workflow and no mail of the double before or after.
  Future<(SignedInApp, WorkflowsDoor, DeliveryDoor)> aCleanSlate(WidgetTester tester) async {
    final SignedInApp app = await anApprovedApp(tester, config, delivery);
    final WorkflowsDoor workflows = await WorkflowsDoor.emptied(config, app.accessToken);
    final DeliveryDoor doubles = DeliveryDoor(config);
    await doubles.forgetMails();
    addTearDown(doubles.forgetMails);
    return (app, workflows, doubles);
  }

  /// A clean slate, and the example [example] of the scenario saved and turned on.
  Future<(SignedInApp, WorkflowsDoor, DeliveryDoor, SavedWorkflow)> anActive(
    WidgetTester tester,
    String example,
  ) async {
    final (SignedInApp app, WorkflowsDoor workflows, DeliveryDoor doubles) = await aCleanSlate(
      tester,
    );
    final SavedWorkflow workflow = await workflows.active(workflowExample(delivery.text(example)));
    return (app, workflows, doubles, workflow);
  }

  /// The widget keyed [key], once it is on screen.
  Future<Finder> keyed(WidgetTester tester, String key) async {
    final Finder found = find.byKey(ValueKey<String>(key));
    await pumpUntil(tester, () => found.evaluate().isNotEmpty, what: () => '"$key" on screen');
    return found;
  }

  /// The text of the [Text] keyed [key].
  String textOf(WidgetTester tester, Finder finder) => tester.widget<Text>(finder).data ?? '';

  testWidgets(
    '${delivery.id} — the next time and the missed one in the list of workflows, and every miss '
    'with its reason in the sheet (S-112)',
    (WidgetTester tester) async {
      final (
        SignedInApp app,
        WorkflowsDoor workflows,
        DeliveryDoor doubles,
        SavedWorkflow workflow,
      ) = await anActive(
        tester,
        'scheduled',
      );
      final AppLocalizations l10n = app.l10n;

      // A time passed with the server off: skipped and recorded, never run.
      await doubles.scheduleComesDue(workflow.id, missed: true);
      for (int tries = 0; tries < 60; tries += 1) {
        final Object? schedule = (await workflows.detail(workflow.id))['schedule'];
        if (schedule is Map<String, Object?> && (schedule['missed']! as List<Object?>).isNotEmpty) {
          break;
        }
        await tester.pump(const Duration(milliseconds: 500));
      }
      expect(await workflows.runsOf(workflow.id), isEmpty);

      await fromTheSideMenu(tester, l10n, l10n.workflowsMenuEntry);
      final Finder next = await keyed(tester, 'workflow-schedule-next-${workflow.id}');
      expect(textOf(tester, next), startsWith(l10n.workflowScheduleNext('').trim()));
      final Finder missed = await keyed(tester, 'workflow-schedule-missed-${workflow.id}');
      expect(textOf(tester, missed), startsWith(l10n.workflowScheduleMissed(1)));
      expect(textOf(tester, missed), endsWith(l10n.workflowMissReasonBackendDown));

      // The sheet of the workflow: its schedule, and the miss unfolded.
      await tapOnScreen(tester, find.widgetWithText(ListTile, workflow.name).first);
      await keyed(tester, 'workflow-schedule');
      await tapOnScreen(tester, await keyed(tester, 'workflow-missed-list'));
      await tester.pumpAndSettle();
      final Finder miss = await keyed(tester, 'workflow-miss-0');
      expect(
        find.descendant(of: miss, matching: find.text(l10n.workflowMissReasonBackendDown)),
        findsOneWidget,
      );
      expect(find.byKey(const ValueKey<String>('workflow-miss-1')), findsNothing);
    },
  );

  testWidgets(
    '${delivery.id} — a refused mail offers both remediations, and the retry ends the run once the '
    'server takes mail again (S-113)',
    (WidgetTester tester) async {
      final (
        SignedInApp app,
        WorkflowsDoor workflows,
        DeliveryDoor doubles,
        SavedWorkflow workflow,
      ) = await anActive(
        tester,
        'mailed',
      );
      final AppLocalizations l10n = app.l10n;
      await doubles.mailServer('refuse');
      final String runId = await workflows.start(workflow.id);
      await workflows.until(runId, 'failed');

      await theRunFromTheList(tester, l10n, workflow.name, l10n.workflowRunStatusFailed);

      final Finder line = find.byWidgetPredicate(
        (Widget widget) =>
            widget.key is ValueKey<String> &&
            (widget.key! as ValueKey<String>).value.startsWith('run-delivery-'),
      );
      await pumpUntil(tester, () => line.evaluate().isNotEmpty, what: () => 'the delivery line');
      expect(
        find.descendant(
          of: line,
          matching: find.text(
            l10n.workflowDeliveryVia(
              l10n.workflowDeliveryMail,
              l10n.workflowDeliveryOutcomeRefused,
            ),
          ),
        ),
        findsOneWidget,
      );
      final Finder retry = await keyed(tester, 'remedy-retry');
      expect(find.byKey(const ValueKey<String>('remedy-ignoreAndContinue')), findsOneWidget);
      expect(await doubles.mails(), isEmpty);

      await doubles.mailServer('accept');
      await tapOnScreen(tester, retry);
      await runUntil(
        tester,
        l10n,
        l10n.workflowRunStatusSucceeded,
        timeout: const Duration(seconds: 60),
      );
      final List<ReceivedMail> taken = await doubles.untilMails(1);
      expect(taken.single.to, <String>[delivery.text('address')]);
      expect((await workflows.run(runId))['status'], 'succeeded');
    },
  );

  testWidgets(
    '${delivery.id} — the email screen says the address in use and sends the test email, which '
    'reaches the double (S-114)',
    (WidgetTester tester) async {
      final (SignedInApp app, WorkflowsDoor _, DeliveryDoor doubles) = await aCleanSlate(tester);
      final AppLocalizations l10n = app.l10n;
      final String address = delivery.text('address');

      await fromTheSideMenu(tester, l10n, l10n.mailScreenTitle);
      final Finder state = await keyed(tester, 'mail-state');
      expect(find.descendant(of: state, matching: find.text(l10n.mailSettingsOn)), findsOneWidget);
      final Finder shown = await keyed(tester, 'mail-address');
      expect(tester.widget<SelectableText>(shown).data, address);

      await tapOnScreen(tester, await keyed(tester, 'mail-test-send'));
      final Finder result = find.descendant(
        of: find.byKey(const ValueKey<String>('mail-test-result')),
        matching: find.text(l10n.mailSettingsTestSent(address)),
      );
      await pumpUntil(tester, () => result.evaluate().isNotEmpty, what: () => 'the test taken');

      final List<ReceivedMail> taken = await doubles.untilMails(1);
      expect(taken.single.to, <String>[address]);
      expect(taken.single.raw, contains(delivery.text('testSubject')));
    },
  );
}
