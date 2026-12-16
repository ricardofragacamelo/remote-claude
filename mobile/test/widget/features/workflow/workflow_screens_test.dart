/// The workflows on the phone (plan 32, F8): the list with its states and the global switch, what
/// the phone may turn off and on again, the runs, one run with its controls and remediations, the run
/// by hand, the entry of the menu and the badge of a session a run opened — in both languages.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/app/router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_workflow_feed.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/fakes/recording_writer.dart';
import '../../../support/pump_app.dart';

const WorkflowActivation _one = WorkflowActivation(version: 1, contentHash: 'hash-1');

WorkflowDetail _detail({
  WorkflowActivation? active,
  WorkflowActivation? last,
  int latest = 1,
  String id = 'wf-1',
}) => WorkflowDetail(
  id: id,
  name: 'nightly',
  latestVersion: latest,
  latestValid: true,
  active: active,
  lastActivation: last,
);

void main() {
  late AppLocalizations l10n;
  late FakeWorkflowRepository repo;
  late FakeWorkflowFeed feed;

  setUpAll(() async => l10n = await englishCatalogue());

  setUp(() {
    repo = FakeWorkflowRepository();
    feed = FakeWorkflowFeed();
  });

  List<Override> overrides() => <Override>[
    workflowRepositoryProvider.overrideWithValue(repo),
    workflowWsDataSourceProvider.overrideWithValue(feed),
    appLoggerProvider.overrideWithValue(
      AppLogger(
        context: const LogContext(appVersion: '1.0.0', platform: 'android'),
        writer: RecordingWriter().writer,
      ),
    ),
  ];

  Future<void> pump(WidgetTester tester, Widget page, {Locale locale = const Locale('en')}) async {
    await tester.pumpRouted(
      <RouteBase>[
        GoRoute(path: '/', builder: (BuildContext _, GoRouterState _) => page),
        GoRoute(
          path: '/workflows',
          builder: (BuildContext _, GoRouterState _) => const Text('workflows'),
        ),
        GoRoute(
          path: '/workflows/models',
          builder: (BuildContext _, GoRouterState _) => const Text('models'),
        ),
        GoRoute(
          path: '/workflows/runs',
          builder: (BuildContext _, GoRouterState _) => const Text('runs'),
        ),
        GoRoute(
          path: '/workflows/runs/:runId',
          builder: (BuildContext _, GoRouterState state) =>
              Text('run ${state.pathParameters['runId']}'),
        ),
        GoRoute(
          path: '/workflows/:workflowId/run',
          builder: (BuildContext _, GoRouterState state) =>
              Text('start ${state.pathParameters['workflowId']}'),
        ),
      ],
      overrides: overrides(),
      locale: locale,
    );
    await tester.pumpAndSettle();
  }

  Finder inDialog(String text) =>
      find.descendant(of: find.byType(AlertDialog), matching: find.text(text));

  group('the workflows', () {
    setUp(() {
      repo.workflows = WorkflowList(
        items: <WorkflowItem>[
          aWorkflow(
            lastRun: const WorkflowLastRun(id: 'run-1', status: 'failed'),
          ),
          aWorkflow(id: 'wf-2', name: 'weekly', latestVersion: 2),
          aWorkflow(id: 'wf-3', name: 'paused-one', activeVersion: null),
          aWorkflow(id: 'wf-4', name: 'broken', activeVersion: null, valid: false),
        ],
        paused: false,
        held: 0,
      );
    });

    testWidgets('S-210 · each workflow with its name, its state and its last run', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowsPage());

      expect(find.text('nightly'), findsOneWidget);
      expect(find.text(l10n.workflowsStateActive), findsOneWidget);
      expect(find.text(l10n.workflowsStatePending(2)), findsOneWidget);
      expect(find.text(l10n.workflowsStateInactive), findsOneWidget);
      expect(find.text(l10n.workflowsStateInvalid), findsOneWidget);
      expect(find.text(l10n.workflowsLastRun(l10n.workflowRunStatusFailed)), findsOneWidget);
      expect(find.text(l10n.workflowsNeverRan), findsNWidgets(3));
      expect(find.text(l10n.workflowsSwitchOn), findsOneWidget);

      await tester.tap(find.byTooltip(l10n.workflowsHelpOpen));
      await tester.pumpAndSettle();
      expect(find.textContaining('Only its active version runs'), findsOneWidget);
    });

    testWidgets('plan 35, B-24 · a workflow in conflict says with which, to narrow on the web', (
      WidgetTester tester,
    ) async {
      repo.workflows = WorkflowList(
        items: <WorkflowItem>[
          aWorkflow(conflictsWith: <String>['weekly']),
          aWorkflow(id: 'wf-2', name: 'weekly', conflictsWith: <String>['nightly']),
        ],
        paused: false,
        held: 0,
      );
      await pump(tester, const WorkflowsPage());

      expect(find.text(l10n.workflowConflictBadge('weekly')), findsOneWidget);
      expect(find.text(l10n.workflowConflictBadge('nightly')), findsOneWidget);
    });

    testWidgets('S-210 · turning one off asks first; kept, nothing changes', (
      WidgetTester tester,
    ) async {
      repo.details['wf-1'] = _detail(active: _one, last: _one);
      await pump(tester, const WorkflowsPage());

      await tester.tap(find.text('nightly'));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowsRun), findsOneWidget);
      expect(find.text(l10n.workflowsReviewOnWeb), findsNothing);
      await tester.tap(find.text(l10n.workflowsDeactivate));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowsDeactivateTitle('nightly')), findsOneWidget);
      await tester.tap(inDialog(l10n.workflowsCancel));
      await tester.pumpAndSettle();
      expect(repo.calls, isEmpty);

      await tester.tap(find.text('nightly'));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowsDeactivate));
      await tester.pumpAndSettle();
      await tester.tap(inDialog(l10n.workflowsDeactivate));
      await tester.pumpAndSettle();
      expect(repo.calls, <String>['deactivate wf-1']);
    });

    testWidgets('a refusal is said under the switch', (WidgetTester tester) async {
      repo
        ..details['wf-1'] = _detail(active: _one, last: _one)
        ..changeFailure = const ServerFailure(
          code: 'WORKFLOW_NOT_FOUND',
          messageKey: 'workflow.error.notFound',
          traceId: 't',
        );
      await pump(tester, const WorkflowsPage());
      await tester.tap(find.text('nightly'));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowsDeactivate));
      await tester.pumpAndSettle();
      await tester.tap(inDialog(l10n.workflowsDeactivate));
      await tester.pumpAndSettle();

      expect(find.textContaining(l10n.workflowErrorNotFound), findsOneWidget);
    });

    testWidgets('S-211 · the version that already ran is turned on again, asked first', (
      WidgetTester tester,
    ) async {
      repo.details['wf-3'] = _detail(id: 'wf-3', last: _one);
      await pump(tester, const WorkflowsPage());

      await tester.tap(find.text('paused-one'));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowsRun), findsNothing);
      expect(find.text(l10n.workflowsReviewOnWeb), findsNothing);
      await tester.tap(find.text(l10n.workflowsReactivate(1)));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowsReactivateBody(1)), findsOneWidget);
      await tester.tap(inDialog(l10n.workflowsReactivateConfirm));
      await tester.pumpAndSettle();

      expect(repo.calls, <String>['activate wf-3 1 hash-1']);
    });

    testWidgets('S-211 · a version never active says to review it on the web (D-34)', (
      WidgetTester tester,
    ) async {
      repo.details['wf-3'] = _detail(id: 'wf-3', latest: 2);
      await pump(tester, const WorkflowsPage());

      await tester.tap(find.text('paused-one'));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowsReviewOnWeb), findsOneWidget);
      expect(find.textContaining(l10n.workflowsReactivate(2)), findsNothing);
      expect(find.byType(FilledButton), findsNothing);
    });

    testWidgets('the sheet runs by hand, opens the last run, and says when it cannot be read', (
      WidgetTester tester,
    ) async {
      repo.details['wf-1'] = _detail(active: _one, last: _one);
      await pump(tester, const WorkflowsPage());

      await tester.tap(find.text('nightly'));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowsOpenLastRun));
      await tester.pumpAndSettle();
      expect(find.text('run run-1'), findsOneWidget);
    });

    testWidgets('the sheet starts a run by hand', (WidgetTester tester) async {
      repo.details['wf-1'] = _detail(active: _one, last: _one);
      await pump(tester, const WorkflowsPage());

      await tester.tap(find.text('nightly'));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowsRun));
      await tester.pumpAndSettle();
      expect(find.text('start wf-1'), findsOneWidget);
    });

    testWidgets('a workflow that cannot be read says why in its sheet', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowsPage());
      await tester.tap(find.text('broken'));
      await tester.pumpAndSettle();
      expect(find.textContaining(l10n.workflowErrorNotFound), findsOneWidget);
    });

    testWidgets('S-212 · pausing all asks first, with how many runs it pauses; resuming does not', (
      WidgetTester tester,
    ) async {
      repo.runList = <RunSummary>[
        aRunSummary(),
        aRunSummary(id: 'done', status: RunStatus.succeeded),
      ];
      await pump(tester, const WorkflowsPage());

      await tester.tap(find.text(l10n.workflowsPauseAll));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowsPauseBody(1)), findsOneWidget);
      await tester.tap(inDialog(l10n.workflowsCancel));
      await tester.pumpAndSettle();
      expect(repo.calls, isEmpty);

      await tester.tap(find.text(l10n.workflowsPauseAll));
      await tester.pumpAndSettle();
      await tester.tap(inDialog(l10n.workflowsPauseAll));
      await tester.pumpAndSettle();
      expect(repo.calls, <String>['paused true']);
      expect(find.text(l10n.workflowsSwitchOff(2)), findsOneWidget);

      await tester.tap(find.text(l10n.workflowsResumeAll));
      await tester.pumpAndSettle();
      expect(repo.calls, <String>['paused true', 'paused false']);
      expect(find.text(l10n.workflowsSwitchOn), findsOneWidget);
    });

    testWidgets('S-212 · the switch moved on the web is drawn as it stands now', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowsPage());
      feed.watching('w1');
      await tester.pump();
      repo.workflows = repo.workflows.copyWith(paused: true, held: 5);
      feed.receive(const DefinitionChanged(watchId: 'w1', seq: 1));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowsSwitchOff(5)), findsOneWidget);
    });

    testWidgets('S-209 · back from the background, the list is read again', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowsPage());
      final int before = repo.listReads;
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(repo.listReads, before + 1);
    });

    testWidgets('no workflow says where they come from; a failed read offers to try again', (
      WidgetTester tester,
    ) async {
      repo.workflows = const WorkflowList(items: <WorkflowItem>[], paused: false, held: 0);
      await pump(tester, const WorkflowsPage());
      expect(find.text(l10n.workflowsEmptyTitle), findsOneWidget);

      repo.readFailure = const NetworkFailure(traceId: 't');
      await pump(tester, const WorkflowsPage());
      repo
        ..readFailure = null
        ..workflows = WorkflowList(items: <WorkflowItem>[aWorkflow()], paused: false, held: 0);
      await tester.tap(find.text(l10n.commonActionRetry));
      await tester.pumpAndSettle();
      expect(find.text('nightly'), findsOneWidget);
    });

    testWidgets('the runs are one tap away', (WidgetTester tester) async {
      await pump(tester, const WorkflowsPage());
      await tester.tap(find.byTooltip(l10n.workflowsRunsAction));
      await tester.pumpAndSettle();
      expect(find.text('runs'), findsOneWidget);
    });

    testWidgets('S-217 · in Portuguese', (WidgetTester tester) async {
      final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));
      await pump(tester, const WorkflowsPage(), locale: const Locale('pt'));
      expect(find.text(pt.workflowsTitle), findsOneWidget);
      expect(find.text(pt.workflowsStatePending(2)), findsOneWidget);
      expect(find.text(pt.workflowsPauseAll), findsOneWidget);
    });
  });

  group('the runs', () {
    testWidgets('S-213 · the active ones first, each with its state, start, duration and cost', (
      WidgetTester tester,
    ) async {
      repo.runList = <RunSummary>[
        aRunSummary(id: 'done', status: RunStatus.succeeded, name: 'older'),
        aRunSummary(),
        const RunSummary(
          id: 'q',
          workflowName: 'queued-one',
          status: RunStatus.queued,
          cost: aCost,
        ),
      ];
      await pump(tester, const WorkflowRunsPage());

      expect(
        tester.getTopLeft(find.text('nightly')).dy,
        lessThan(tester.getTopLeft(find.text('older')).dy),
      );
      expect(find.text(l10n.workflowRunStatusRunning), findsOneWidget);
      expect(find.text(l10n.workflowRunsNotStarted), findsOneWidget);
      expect(find.text('1m 05s'), findsNWidgets(2));
      expect(find.text(l10n.workflowRunCostOf('0.10', '1.00', 'USD')), findsNWidgets(3));

      await tester.tap(find.text('nightly'));
      await tester.pumpAndSettle();
      expect(find.text('run run-1'), findsOneWidget);
    });

    testWidgets('no run says when they appear; back from the background they are read again', (
      WidgetTester tester,
    ) async {
      repo.runList = <RunSummary>[];
      await pump(tester, const WorkflowRunsPage());
      expect(find.text(l10n.workflowRunsEmptyTitle), findsOneWidget);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(repo.runsReads, 2);

      await tester.tap(find.byTooltip(l10n.workflowsHelpOpen));
      await tester.pumpAndSettle();
      expect(find.textContaining('A run is one time'), findsOneWidget);
    });

    testWidgets('a failed read offers to try again — and in Portuguese', (
      WidgetTester tester,
    ) async {
      final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));
      repo.readFailure = const NetworkFailure(traceId: 't');
      await pump(tester, const WorkflowRunsPage(), locale: const Locale('pt'));
      expect(find.text(pt.workflowRunsTitle), findsOneWidget);
      repo.readFailure = null;
      await tester.tap(find.text(pt.commonActionRetry));
      await tester.pumpAndSettle();
      expect(find.text(pt.workflowRunStatusRunning), findsOneWidget);
    });
  });

  group('one run', () {
    WorkflowRun failing({List<RunRemediation> remediations = const <RunRemediation>[]}) => aRun(
      steps: const <RunStep>[
        RunStep(
          seq: 1,
          step: 'review',
          status: StepStatus.succeeded,
          prompt: 'Review the change',
          output: '{\n  "ok": true\n}',
        ),
        RunStep(
          seq: 2,
          step: 'ship',
          status: StepStatus.failed,
          error: RunError(
            kind: 'timeout',
            details: 'after 60s',
            remediations: <String>['retry', 'stop'],
            open: true,
          ),
        ),
      ],
      decisions: const <RunDecision>[
        RunDecision(id: 'a', title: 'Ship it?', answered: false),
        RunDecision(id: 'b', title: 'Tag it?', answered: true, from: 'mobile'),
        RunDecision(id: 'c', title: 'Merge it?', answered: true, from: 'web'),
      ],
      remediations: remediations,
    );

    testWidgets('S-213 · its state, duration, cost, what waits, the timeline and the decisions', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = failing();
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      expect(find.text(l10n.workflowRunStatusRunning), findsOneWidget);
      expect(find.text('1m 05s'), findsOneWidget);
      expect(find.text(l10n.workflowRunCostOf('0.10', '1.00', 'USD')), findsOneWidget);
      expect(find.text(l10n.workflowRunWaiting(1)), findsOneWidget);
      expect(find.text(l10n.workflowRunErrorTimeout), findsOneWidget);
      expect(find.text('after 60s'), findsOneWidget);

      await tester.dragUntilVisible(
        find.text(l10n.workflowRunDecisionWaiting('Ship it?')),
        find.byType(ListView).first,
        const Offset(0, -200),
      );
      expect(find.text(l10n.workflowRunDecisionAnsweredMobile('Tag it?')), findsOneWidget);
      expect(find.text(l10n.workflowRunDecisionAnsweredWeb('Merge it?')), findsOneWidget);

      final Finder step = find.text(
        l10n.workflowRunStep(1, 'review', l10n.workflowStepStatusSucceeded),
      );
      await tester.dragUntilVisible(step, find.byType(ListView).first, const Offset(0, 200));
      await tester.ensureVisible(step);
      await tester.pumpAndSettle();
      await tester.tap(step);
      await tester.pumpAndSettle();
      expect(find.text('Review the change'), findsOneWidget);
      expect(find.text('{\n  "ok": true\n}'), findsOneWidget);
    });

    testWidgets('S-112 · an answer step says who answered, and why it went back to the person', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = aRun(
        steps: const <RunStep>[
          RunStep(seq: 1, step: 'fixed', status: StepStatus.succeeded, answeredBy: 'fixed'),
          RunStep(seq: 2, step: 'architect', status: StepStatus.succeeded, answeredBy: 'responder'),
          RunStep(seq: 3, step: 'late', status: StepStatus.skipped, answeredBy: 'person'),
          RunStep(
            seq: 4,
            step: 'doubt',
            status: StepStatus.succeeded,
            answeredBy: 'responder',
            handedOver: 'lowConfidence',
          ),
        ],
      );
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      final List<(int, String, StepStatus, String)> steps = <(int, String, StepStatus, String)>[
        (1, 'fixed', StepStatus.succeeded, l10n.workflowAnsweredFixed),
        (2, 'architect', StepStatus.succeeded, l10n.workflowAnsweredResponder),
        (3, 'late', StepStatus.skipped, l10n.workflowAnsweredPerson),
        (
          4,
          'doubt',
          StepStatus.succeeded,
          l10n.workflowAnsweredHandedOver(l10n.permissionHandedOverLowConfidence),
        ),
      ];
      for (final (int seq, String name, StepStatus status, String said) in steps) {
        final Finder tile = find.text(
          l10n.workflowRunStep(seq, name, stepStatusText(l10n, status)),
        );
        await tester.dragUntilVisible(tile, find.byType(ListView).first, const Offset(0, -200));
        await tester.tap(tile);
        await tester.pumpAndSettle();
        expect(find.text(said), findsOneWidget);
      }
    });

    testWidgets('S-214 · the controls of its state; pause goes, abort asks first', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      expect(find.text(l10n.workflowControlResume), findsNothing);
      await tester.tap(find.text(l10n.workflowControlPause));
      await tester.pumpAndSettle();
      expect(repo.calls, <String>['control run-1 pause']);

      await tester.tap(find.text(l10n.workflowControlAbort));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowAbortTitle), findsOneWidget);
      await tester.tap(inDialog(l10n.workflowKeepRunning));
      await tester.pumpAndSettle();
      expect(repo.calls, hasLength(1));

      await tester.tap(find.text(l10n.workflowControlStop));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowStopTitle), findsOneWidget);
      await tester.tap(inDialog(l10n.workflowControlStop));
      await tester.pumpAndSettle();
      expect(repo.calls.last, 'control run-1 stop');

      await tester.tap(find.text(l10n.workflowControlAbort));
      await tester.pumpAndSettle();
      await tester.tap(inDialog(l10n.workflowControlAbort));
      await tester.pumpAndSettle();
      expect(repo.calls.last, 'control run-1 abort');
    });

    testWidgets('S-214 · a remediation is a large button; stopping asks first', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = failing();
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      expect(
        tester.getSize(find.widgetWithText(FilledButton, l10n.workflowRemediationRetry)).height,
        greaterThanOrEqualTo(48),
      );
      await tester.tap(find.text(l10n.workflowRemediationRetry));
      await tester.pumpAndSettle();
      expect(repo.calls, <String>['remedy run-1 2 retry']);

      await tester.ensureVisible(find.text(l10n.workflowRemediationStop));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowRemediationStop));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowStopTitle), findsOneWidget);
      await tester.tap(inDialog(l10n.workflowKeepRunning));
      await tester.pumpAndSettle();
      expect(repo.calls, hasLength(1));
    });

    testWidgets(
      'S-216 · a remediation applied on the web is the 409 said, and the run read again',
      (WidgetTester tester) async {
        repo.runById['run-1'] = failing();
        await pump(tester, const WorkflowRunPage(runId: 'run-1'));
        repo
          ..changeFailure = remediationStale
          ..runById['run-1'] = failing(
            remediations: const <RunRemediation>[
              RunRemediation(at: 't', action: 'retry', errorSeq: 2, from: 'web'),
            ],
          );
        await tester.tap(find.text(l10n.workflowRemediationRetry));
        await tester.pumpAndSettle();

        expect(find.textContaining(l10n.workflowErrorRemediationStale), findsOneWidget);
        expect(
          find.text(l10n.workflowRunAppliedWeb(l10n.workflowRemediationRetry)),
          findsOneWidget,
        );
      },
    );

    testWidgets('S-216 · applied from this phone says so; another screen\'s, live', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = failing(
        remediations: const <RunRemediation>[
          RunRemediation(at: 't', action: 'resumeConversation', errorSeq: 2, from: 'mobile'),
        ],
      );
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));
      expect(
        find.text(l10n.workflowRunAppliedMobile(l10n.workflowRemediationResumeConversation)),
        findsOneWidget,
      );

      feed.watching('w1');
      await tester.pump();
      feed.receive(
        const RemediationApplied(
          watchId: 'w1',
          seq: 1,
          runId: 'run-1',
          remediation: RunRemediation(at: 't2', action: 'retry', errorSeq: 2, from: 'web'),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowRunAppliedWeb(l10n.workflowRemediationRetry)), findsOneWidget);
    });

    testWidgets('a run that ended has no controls, no error and no decision', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = aRun(status: RunStatus.succeeded, steps: const <RunStep>[]);
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      expect(find.text(l10n.workflowControlStop), findsNothing);
      expect(find.text(l10n.workflowRunNoErrors), findsOneWidget);
      expect(find.text(l10n.workflowRunNoSteps), findsOneWidget);
      await tester.dragUntilVisible(
        find.text(l10n.workflowRunNoDecisions),
        find.byType(ListView).first,
        const Offset(0, -200),
      );
      expect(find.text(l10n.workflowRunNoDecisions), findsOneWidget);
    });

    testWidgets('S-209 · back from the background it is read again; gone, it says so', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(repo.runReads, 2);

      await tester.tap(find.byTooltip(l10n.workflowsHelpOpen));
      await tester.pumpAndSettle();
      expect(find.textContaining('Each step of this run'), findsOneWidget);

      repo.runById.clear();
      await pump(tester, const WorkflowRunPage(runId: 'gone'));
      expect(find.textContaining(l10n.workflowErrorRunNotFound), findsOneWidget);
      repo.runById['gone'] = aRun();
      await tester.tap(find.text(l10n.commonActionRetry));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowControlPause), findsOneWidget);
    });

    testWidgets('S-217 · in Portuguese', (WidgetTester tester) async {
      final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));
      repo.runById['run-1'] = failing();
      await pump(tester, const WorkflowRunPage(runId: 'run-1'), locale: const Locale('pt'));
      expect(find.text(pt.workflowRunTitle), findsOneWidget);
      expect(find.text(pt.workflowControlPause), findsOneWidget);
      expect(find.text(pt.workflowRemediationRetry), findsOneWidget);
    });
  });

  group('a run by hand', () {
    setUp(() {
      repo
        ..details['wf-1'] = _detail(active: _one, last: _one)
        ..inputs = const <RunInput>[
          RunInput(name: 'topic', type: RunInputType.text, label: 'Topic', mandatory: true),
          RunInput(name: 'count', type: RunInputType.number, label: 'Count', defaultValue: '3'),
          RunInput(name: 'dry', type: RunInputType.boolean, label: 'Dry run'),
          RunInput(
            name: 'mode',
            type: RunInputType.choice,
            label: 'Mode',
            options: <String>['fast', 'safe'],
            defaultValue: 'other',
          ),
          RunInput(name: 'folder', type: RunInputType.path, label: 'Folder', example: '/w/app'),
          RunInput(name: 'items', type: RunInputType.list, label: 'Items'),
        ];
    });

    testWidgets('S-215 · the form of the inputs fits a phone, and starts the run', (
      WidgetTester tester,
    ) async {
      tester.view
        ..physicalSize = const Size(360, 640)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await pump(tester, const ManualRunPage(workflowId: 'wf-1'));

      expect(find.text(l10n.workflowStartTitle('nightly')), findsOneWidget);
      expect(find.text(l10n.workflowStartRequired('Topic')), findsOneWidget);
      expect(find.text(l10n.workflowStartExample('/w/app')), findsOneWidget);
      expect(find.text(l10n.workflowStartPathHint), findsOneWidget);
      expect(tester.takeException(), isNull);

      await tester.enterText(
        find.widgetWithText(TextFormField, l10n.workflowStartRequired('Topic')),
        'docs',
      );
      await tester.tap(find.text(l10n.workflowStartChoose).first);
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowStartYes).last);
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text(l10n.workflowStartConfirm));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowStartConfirm));
      await tester.pumpAndSettle();

      expect(repo.calls.last, contains('topic=docs'));
      expect(repo.calls.last, contains('count=3'));
      expect(repo.calls.last, contains('dry=true'));
      expect(find.text('run run-9'), findsOneWidget);
    });

    testWidgets('S-215 · the fields the server refused say why, on themselves', (
      WidgetTester tester,
    ) async {
      repo.changeFailure = const ServerFailure(
        code: 'VALIDATION_FAILED',
        messageKey: 'workflow.error.inputsInvalid',
        traceId: 't',
        details: <FailureDetail>[
          FailureDetail(field: 'topic', rule: 'required'),
          FailureDetail(field: 'count', rule: 'type'),
          FailureDetail(field: 'items', rule: 'unknown'),
        ],
      );
      await pump(tester, const ManualRunPage(workflowId: 'wf-1'));
      await tester.ensureVisible(find.text(l10n.workflowStartConfirm));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowStartConfirm));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowRuleUnknown), findsOneWidget);
      await tester.ensureVisible(find.text(l10n.workflowRuleRequired));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowRuleType), findsOneWidget);
    });

    testWidgets('held by the switch, it says so; a refusal of no field is said under the form', (
      WidgetTester tester,
    ) async {
      repo
        ..inputs = const <RunInput>[]
        ..started = const RunStart(held: true);
      await pump(tester, const ManualRunPage(workflowId: 'wf-1'));
      expect(find.text(l10n.workflowStartNoInputs), findsOneWidget);
      await tester.tap(find.text(l10n.workflowStartConfirm));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowStartHeld), findsOneWidget);

      repo.changeFailure = const ServerFailure(
        code: 'WORKFLOW_NOT_ACTIVE',
        messageKey: 'workflow.error.notActive',
        traceId: 't',
      );
      await tester.tap(find.text(l10n.workflowStartConfirm));
      await tester.pumpAndSettle();
      expect(find.textContaining(l10n.workflowErrorNotActive), findsOneWidget);

      await tester.tap(find.byTooltip(l10n.workflowsHelpOpen));
      await tester.pumpAndSettle();
      expect(find.textContaining('A run by hand'), findsOneWidget);
    });

    testWidgets('a workflow with nothing active has no form — and in Portuguese', (
      WidgetTester tester,
    ) async {
      final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));
      repo.details['wf-1'] = _detail(last: _one);
      await pump(tester, const ManualRunPage(workflowId: 'wf-1'), locale: const Locale('pt'));
      expect(find.text(pt.workflowsRun), findsOneWidget);
      expect(find.textContaining(pt.workflowErrorNotActive), findsOneWidget);

      repo.details['wf-1'] = _detail(active: _one, last: _one);
      await tester.tap(find.text(pt.commonActionRetry));
      await tester.pumpAndSettle();
      expect(find.text(pt.workflowStartTitle('nightly')), findsOneWidget);
    });
  });

  group('the way in, and the way back from a session', () {
    testWidgets('the menu entry opens the workflows', (WidgetTester tester) async {
      await pump(
        tester,
        Scaffold(
          drawer: SideMenu(children: <Widget>[WorkflowsMenuItem(key: UniqueKey())]),
          body: const Text('home'),
        ),
      );
      tester.state<ScaffoldState>(find.byType(Scaffold)).openDrawer();
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowsMenuEntry));
      await tester.pumpAndSettle();
      expect(find.text('workflows'), findsOneWidget);
    });

    testWidgets('the entry of the models opens the choice of one to run', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        Scaffold(
          drawer: SideMenu(children: <Widget>[TemplatesMenuItem(key: UniqueKey())]),
          body: const Text('home'),
        ),
      );
      tester.state<ScaffoldState>(find.byType(Scaffold)).openDrawer();
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowTemplatesMenuEntry));
      await tester.pumpAndSettle();
      expect(find.text('models'), findsOneWidget);
    });

    testWidgets('S-218 · a session a run opened names the workflow and links to the run', (
      WidgetTester tester,
    ) async {
      await pump(tester, const Scaffold(body: WorkflowSessionBadge(runId: 'run-1')));
      expect(find.text(l10n.workflowBadgeOpened('nightly')), findsOneWidget);
      await tester.tap(find.text(l10n.workflowBadgeOpened('nightly')));
      await tester.pumpAndSettle();
      expect(find.text('run run-1'), findsOneWidget);
    });

    testWidgets('S-218 · a run it cannot read still says a workflow opened it', (
      WidgetTester tester,
    ) async {
      await pump(tester, const Scaffold(body: WorkflowSessionBadge(runId: 'gone')));
      expect(find.text(l10n.workflowBadgeUnnamed), findsOneWidget);
    });
  });

  group('the routes of the app', () {
    for (final (String location, String Function(AppLocalizations l10n) title)
        in <(String, String Function(AppLocalizations l10n))>[
          ('/workflows', (AppLocalizations l10n) => l10n.workflowsTitle),
          ('/workflows/runs', (AppLocalizations l10n) => l10n.workflowRunsTitle),
          ('/workflows/runs/run-1', (AppLocalizations l10n) => l10n.workflowRunTitle),
          ('/workflows/wf-1/run', (AppLocalizations l10n) => l10n.workflowStartTitle('nightly')),
        ]) {
      testWidgets('$location opens its screen', (WidgetTester tester) async {
        repo.details['wf-1'] = _detail(active: _one, last: _one);
        await tester.pumpRouted(
          <RouteBase>[workflowPageRoute()],
          initialLocation: location,
          overrides: overrides(),
        );
        await tester.pumpAndSettle();
        expect(find.text(title(l10n)), findsWidgets);
      });
    }
  });
}
