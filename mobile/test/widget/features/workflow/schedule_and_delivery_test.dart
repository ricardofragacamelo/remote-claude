/// The schedule and the failed delivery on the phone (plan 37, B-17): a row says the next time and
/// the newest miss, the sheet the whole schedule with every miss (S-100); the run panel says which
/// channel failed and how, and both remediations are buttons that apply (S-101).
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_schedule.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_workflow_feed.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/fakes/recording_writer.dart';
import '../../../support/pump_app.dart';

final DateTime _next = DateTime.utc(2026, 12, 19, 12);
final DateTime _last = DateTime.utc(2026, 12, 18, 12);
final DateTime _missedAt = DateTime.utc(2026, 12, 17, 12);

WorkflowSchedule _schedule({
  DateTime? next,
  DateTime? last,
  List<ScheduleMiss> missed = const <ScheduleMiss>[],
}) => WorkflowSchedule(
  cron: '0 9 * * *',
  timezone: 'America/Sao_Paulo',
  nextFireAt: next,
  lastFiredAt: last,
  missed: missed,
);

WorkflowItem _scheduled(String id, WorkflowSchedule? schedule) => WorkflowItem(
  id: id,
  name: 'name-$id',
  latestVersion: 1,
  activeVersion: 1,
  valid: true,
  schedule: schedule,
);

void main() {
  late AppLocalizations l10n;
  late FakeWorkflowRepository repo;

  setUpAll(() async => l10n = await englishCatalogue());
  setUp(() => repo = FakeWorkflowRepository());

  Future<void> pump(WidgetTester tester, Widget page) async {
    await tester.pumpRouted(
      <RouteBase>[GoRoute(path: '/', builder: (BuildContext _, GoRouterState _) => page)],
      overrides: <Override>[
        workflowRepositoryProvider.overrideWithValue(repo),
        workflowWsDataSourceProvider.overrideWithValue(FakeWorkflowFeed()),
        appLoggerProvider.overrideWithValue(
          AppLogger(
            context: const LogContext(appVersion: '1.0.0', platform: 'android'),
            writer: RecordingWriter().writer,
          ),
        ),
      ],
    );
    await tester.pumpAndSettle();
  }

  /// [at] as the screen draws it — in the zone of the phone.
  String drawn(WidgetTester tester, DateTime at) =>
      dateAndTime(tester.element(find.byType(Scaffold).first), at);

  String textOf(WidgetTester tester, String key) =>
      tester.widget<Text>(find.byKey(ValueKey<String>(key))).data ?? '';

  group('S-100 · the schedule', () {
    setUp(() {
      repo.workflows = WorkflowList(
        items: <WorkflowItem>[
          _scheduled(
            'a',
            _schedule(
              next: _next,
              last: _last,
              missed: <ScheduleMiss>[
                ScheduleMiss(at: _missedAt, reason: 'backendDown', skipped: 2),
                ScheduleMiss(at: _missedAt.subtract(const Duration(days: 1)), reason: 'solarFlare'),
              ],
            ),
          ),
          _scheduled('b', _schedule()),
          _scheduled('c', null),
        ],
        paused: false,
        held: 0,
      );
    });

    testWidgets('a row says the next time, and the newest miss with how many and why', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowsPage());

      expect(
        textOf(tester, 'workflow-schedule-next-a'),
        l10n.workflowScheduleNext(drawn(tester, _next)),
      );
      expect(
        textOf(tester, 'workflow-schedule-missed-a'),
        '${l10n.workflowScheduleMissed(4)} · ${drawn(tester, _missedAt)} · '
        '${l10n.workflowMissReasonBackendDown}',
      );
      // Paused: nothing is next, and the row says why.
      expect(textOf(tester, 'workflow-schedule-next-b'), l10n.workflowSchedulePaused);
      expect(find.byKey(const ValueKey<String>('workflow-schedule-missed-b')), findsNothing);
      // No schedule: no line.
      expect(find.byKey(const ValueKey<String>('workflow-schedule-next-c')), findsNothing);
    });

    testWidgets('the sheet says the next and the last time, the zone, and every miss', (
      WidgetTester tester,
    ) async {
      repo.details['a'] = WorkflowDetail(
        id: 'a',
        name: 'name-a',
        latestVersion: 1,
        latestValid: true,
        schedule: repo.workflows.items.first.schedule,
      );
      await pump(tester, const WorkflowsPage());
      await tester.tap(find.text('name-a'));
      await tester.pumpAndSettle();

      final Finder section = find.byKey(const ValueKey<String>('workflow-schedule'));
      Finder inSection(String text) => find.descendant(of: section, matching: find.text(text));
      expect(inSection(l10n.workflowScheduleHeading), findsOneWidget);
      expect(inSection(l10n.workflowScheduleNext(drawn(tester, _next))), findsOneWidget);
      expect(inSection(l10n.workflowScheduleLast(drawn(tester, _last))), findsOneWidget);
      expect(inSection(l10n.workflowScheduleZoneTip('America/Sao_Paulo')), findsOneWidget);
      expect(inSection(l10n.workflowScheduleMissed(4)), findsOneWidget);

      await tester.tap(find.byKey(const ValueKey<String>('workflow-missed-list')));
      await tester.pumpAndSettle();
      expect(inSection(l10n.workflowScheduleMissedTitle), findsOneWidget);
      expect(inSection(l10n.workflowScheduleMissedHelp), findsOneWidget);
      expect(
        find.descendant(
          of: find.byKey(const ValueKey<String>('workflow-miss-0')),
          matching: find.text(
            '${l10n.workflowMissReasonBackendDown} · ${l10n.workflowScheduleAndMore(2)}',
          ),
        ),
        findsOneWidget,
      );
      // A reason this build does not know is drawn generically, and alone skipped nothing.
      expect(
        find.descendant(
          of: find.byKey(const ValueKey<String>('workflow-miss-1')),
          matching: find.text(l10n.workflowMissReasonUnknown),
        ),
        findsOneWidget,
      );
    });

    testWidgets('paused and never fired: the sheet says both, and lists no miss', (
      WidgetTester tester,
    ) async {
      repo.details['b'] = WorkflowDetail(
        id: 'b',
        name: 'name-b',
        latestVersion: 1,
        latestValid: true,
        schedule: _schedule(),
      );
      await pump(tester, const WorkflowsPage());
      await tester.tap(find.text('name-b'));
      await tester.pumpAndSettle();

      final Finder section = find.byKey(const ValueKey<String>('workflow-schedule'));
      expect(
        find.descendant(of: section, matching: find.text(l10n.workflowSchedulePaused)),
        findsOneWidget,
      );
      expect(
        find.descendant(of: section, matching: find.text(l10n.workflowScheduleNeverFired)),
        findsOneWidget,
      );
      expect(find.byKey(const ValueKey<String>('workflow-missed-list')), findsNothing);
    });

    testWidgets('a workflow with no schedule has no schedule in its sheet', (
      WidgetTester tester,
    ) async {
      repo.details['c'] = const WorkflowDetail(
        id: 'c',
        name: 'name-c',
        latestVersion: 1,
        latestValid: true,
      );
      await pump(tester, const WorkflowsPage());
      await tester.tap(find.text('name-c'));
      await tester.pumpAndSettle();

      expect(find.byKey(const ValueKey<String>('workflow-schedule')), findsNothing);
    });
  });

  group('S-101 · a failed delivery', () {
    WorkflowRun failed(Map<String, String> params) => aRun(
      status: RunStatus.failed,
      steps: <RunStep>[
        RunStep(
          seq: 3,
          step: 'mail-me',
          status: StepStatus.failed,
          error: RunError(
            kind: 'deliveryFailed',
            params: params,
            remediations: const <String>['retry', 'ignoreAndContinue'],
            open: true,
          ),
        ),
      ],
    );

    testWidgets('says the channel and the outcome; both remediations are buttons that apply', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = failed(<String, String>{'channel': 'mail', 'outcome': 'refused'});
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      expect(find.text(l10n.workflowRunErrorDeliveryFailed), findsOneWidget);
      final Finder line = find.byKey(const ValueKey<String>('run-delivery-3'));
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
      expect(find.descendant(of: line, matching: find.byIcon(Icons.mail_outline)), findsOneWidget);

      final Finder retry = find.byKey(const ValueKey<String>('remedy-retry'));
      final Finder ignore = find.byKey(const ValueKey<String>('remedy-ignoreAndContinue'));
      expect(
        find.descendant(of: ignore, matching: find.text('Ignore and continue')),
        findsOneWidget,
      );
      expect(tester.getSize(ignore).height, greaterThanOrEqualTo(48));

      await tester.ensureVisible(retry);
      await tester.tap(retry);
      await tester.pumpAndSettle();
      await tester.ensureVisible(ignore);
      await tester.tap(ignore);
      await tester.pumpAndSettle();

      expect(repo.calls, <String>['remedy run-1 3 retry', 'remedy run-1 3 ignoreAndContinue']);
    });

    testWidgets('a webhook that answered says its status, with the webhook icon', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = failed(<String, String>{
        'channel': 'webhook',
        'outcome': 'status',
        'status': '503',
      });
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      final Finder line = find.byKey(const ValueKey<String>('run-delivery-3'));
      expect(
        find.descendant(of: line, matching: find.text('Webhook: the server answered 503')),
        findsOneWidget,
      );
      expect(find.descendant(of: line, matching: find.byIcon(Icons.webhook)), findsOneWidget);
    });

    testWidgets('a notice names no channel: no line, an unknown channel a generic icon', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = failed(<String, String>{'channels': '[push]'});
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));
      expect(find.byKey(const ValueKey<String>('run-delivery-3')), findsNothing);

      repo.runById['run-2'] = failed(<String, String>{'channel': 'fax', 'outcome': 'timeout'});
      await pump(tester, const WorkflowRunPage(runId: 'run-2'));
      final Finder line = find.byKey(const ValueKey<String>('run-delivery-3'));
      expect(
        find.descendant(
          of: line,
          matching: find.text(
            l10n.workflowDeliveryVia(
              l10n.workflowDeliveryChannel,
              l10n.workflowDeliveryOutcomeTimeout,
            ),
          ),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(of: line, matching: find.byIcon(Icons.outbox_outlined)),
        findsOneWidget,
      );
    });
  });
}
