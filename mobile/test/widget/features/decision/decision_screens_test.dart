/// The decision box on the phone (plan 31, F3): the list in its groups, the card one question per
/// step, the read of a decision a push opens, and the entry of the menu.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/features/decision/decision.dart';
import 'package:remote_claude/features/decision/decision_providers.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/device/device.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/diagnostics_overrides.dart';
import '../../../support/fakes/fake_decision_feed.dart';
import '../../../support/fakes/fake_decision_repository.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/fakes/recording_writer.dart';
import '../../../support/fakes/stub_device_controller.dart';
import '../../../support/pump_app.dart';

const DecisionQuestionItem _single = DecisionQuestionItem(
  id: 'q1',
  prompt: 'Which way?',
  kind: DecisionQuestionKind.single,
  options: <DecisionOptionItem>[
    DecisionOptionItem(id: 'a', label: 'Left'),
    DecisionOptionItem(id: 'b', label: 'Right', description: 'the safe one'),
  ],
  recommendation: DecisionRecommendationItem(option: 'b', why: 'tested', confidence: 'high'),
);

DecisionItem _decision(
  String id, {
  List<DecisionQuestionItem> questions = const <DecisionQuestionItem>[_single],
  DecisionStatus status = DecisionStatus.open,
  String? blocks = 'run',
}) => DecisionItem(
  id: id,
  source: 'explicit',
  title: 'Decision $id',
  status: status,
  createdAt: DateTime.utc(2026, 12, 6),
  questions: questions,
  blocks: blocks,
  evidenceSessionId: 'ses-1',
);

void main() {
  late AppLocalizations l10n;
  late FakeDecisionRepository repo;
  late FakeDecisionFeed feed;

  setUpAll(() async => l10n = await englishCatalogue());

  setUp(() {
    repo = FakeDecisionRepository();
    feed = FakeDecisionFeed();
  });

  List<Override> overrides({bool canDecide = true, FakeDecisionRepository? repository}) =>
      <Override>[
        decisionRepositoryProvider.overrideWithValue(repository ?? repo),
        appLoggerProvider.overrideWithValue(
          AppLogger(
            context: const LogContext(appVersion: '1.0.0', platform: 'android'),
            writer: RecordingWriter().writer,
          ),
        ),
        decisionWsDataSourceProvider.overrideWithValue(feed),
        authControllerProvider.overrideWith(() => StubAuth(signedInAs('user-1'))),
        deviceControllerAnswering(
          AsyncValue<RegisteredDevice?>.data(
            aRegisteredDevice(status: canDecide ? DeviceStatus.approved : DeviceStatus.pending),
          ),
        ),
      ];

  Future<void> pumpBox(WidgetTester tester) => tester.pumpRouted(<RouteBase>[
    GoRoute(path: '/', builder: (BuildContext _, GoRouterState _) => const DecisionInboxPage()),
    GoRoute(
      path: '/decisions/:id',
      builder: (BuildContext _, GoRouterState state) =>
          Text('decision ${state.pathParameters['id']}'),
    ),
    GoRoute(
      path: '/sessions/:session/permissions/:request',
      builder: (BuildContext _, GoRouterState state) =>
          Text('request ${state.pathParameters['request']}'),
    ),
  ], overrides: overrides());

  testWidgets('S-82 · the box lists what waits in its groups, and opens each by its kind', (
    WidgetTester tester,
  ) async {
    repo.box = DecisionBox(
      items: <DecisionItem>[
        _decision('d1'),
        DecisionItem(
          id: 'permission:r1',
          source: 'question',
          title: '',
          status: DecisionStatus.open,
          createdAt: _created,
          blocks: 'session',
          sessionId: 'ses-1',
          requestId: 'r1',
        ),
        _decision('d2', blocks: null),
      ],
      open: 3,
    );
    await pumpBox(tester);
    await tester.pumpAndSettle();

    expect(find.text(l10n.decisionsGroupRun(1)), findsOneWidget);
    expect(find.text(l10n.decisionsGroupSession(1)), findsOneWidget);
    expect(find.text(l10n.decisionsGroupOther(1)), findsOneWidget);

    await tester.tap(find.text(l10n.decisionsSourceQuestion));
    await tester.pumpAndSettle();
    expect(find.text('request r1'), findsOneWidget);
  });

  testWidgets('an empty box says what would appear, and a failed read offers to try again', (
    WidgetTester tester,
  ) async {
    repo.failure = const NetworkFailure(traceId: 't');
    await pumpBox(tester);
    await tester.pumpAndSettle();
    repo.failure = null;
    await tester.tap(find.byType(FilledButton).first);
    await tester.pumpAndSettle();

    expect(find.text(l10n.decisionsEmptyTitle), findsOneWidget);
  });

  testWidgets('S-83 · one question per step, the recommended marked, answered with the choice', (
    WidgetTester tester,
  ) async {
    const DecisionQuestionItem confirm = DecisionQuestionItem(
      id: 'q2',
      prompt: 'Sure?',
      kind: DecisionQuestionKind.confirm,
    );
    repo.decisions['d1'] = _decision(
      'd1',
      questions: const <DecisionQuestionItem>[_single, confirm],
    );
    await tester.pumpApp(const DecisionPage(decisionId: 'd1'), overrides: overrides());
    await tester.pumpAndSettle();

    expect(repo.seenIds, <String>['d1']);
    expect(find.text(l10n.decisionsCardProgress(1, 2)), findsOneWidget);
    expect(find.textContaining(l10n.decisionsCardRecommended), findsOneWidget);
    await tester.tap(find.textContaining('Right'));
    await tester.pump();
    await tester.tap(find.text(l10n.decisionsCardNext));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.decisionsCardConfirmYes));
    await tester.pump();
    await tester.tap(find.text(l10n.decisionsCardAnswer));
    await tester.pumpAndSettle();

    expect(
      repo.answers.single.$2.map((DecisionAnswerItem answer) => answer.selected),
      <List<String>>[
        <String>['b'],
        <String>['yes'],
      ],
    );
    expect(find.text(l10n.decisionsOutcomeByYou), findsOneWidget);
  });

  testWidgets('a recommendation with no why says only how sure it is — plan 34, D-91', (
    WidgetTester tester,
  ) async {
    const DecisionQuestionItem bare = DecisionQuestionItem(
      id: 'q1',
      prompt: 'Which way?',
      kind: DecisionQuestionKind.single,
      options: <DecisionOptionItem>[
        DecisionOptionItem(id: 'a', label: 'Left'),
        DecisionOptionItem(id: 'b', label: 'Right'),
      ],
      recommendation: DecisionRecommendationItem(option: 'b', why: '', confidence: 'medium'),
    );
    repo.decisions['d1'] = _decision('d1', questions: const <DecisionQuestionItem>[bare]);
    await tester.pumpApp(const DecisionPage(decisionId: 'd1'), overrides: overrides());
    await tester.pumpAndSettle();

    expect(find.text(l10n.decisionsCardSure(l10n.decisionsCardConfidenceMedium)), findsOneWidget);
    expect(find.textContaining('Why:'), findsNothing);
  });

  testWidgets('S-84 · the text of an option that asks one starts from its prefill, editable', (
    WidgetTester tester,
  ) async {
    repo.decisions['d1'] = _decision(
      'd1',
      questions: const <DecisionQuestionItem>[
        DecisionQuestionItem(
          id: 'q1',
          prompt: 'Fix?',
          kind: DecisionQuestionKind.single,
          options: <DecisionOptionItem>[
            DecisionOptionItem(id: 'fix', label: 'Fix it', needsText: true, prefill: 'retry'),
            DecisionOptionItem(id: 'skip', label: 'Skip'),
          ],
        ),
      ],
    );
    await tester.pumpApp(const DecisionPage(decisionId: 'd1'), overrides: overrides());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Fix it'));
    await tester.pump();
    expect(find.widgetWithText(TextFormField, 'retry'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField), 'try once more');
    await tester.pump();
    await tester.tap(find.text(l10n.decisionsCardAnswer));
    await tester.pumpAndSettle();

    expect(repo.answers.single.$2.single.text, 'try once more');
  });

  testWidgets('a link that failed to read offers to try again, and reads it', (
    WidgetTester tester,
  ) async {
    final _FlakyOne flaky = _FlakyOne()..decisions['d1'] = _decision('d1');
    await tester.pumpApp(
      const DecisionPage(decisionId: 'd1'),
      overrides: overrides(repository: flaky),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byType(FilledButton).first);
    await tester.pumpAndSettle();

    expect(find.text('Decision d1'), findsOneWidget);
  });

  testWidgets('a decision says its context, and takes a free answer where allowed', (
    WidgetTester tester,
  ) async {
    repo.decisions['d1'] = DecisionItem(
      id: 'd1',
      source: 'explicit',
      title: 'Decision d1',
      context: 'The tests failed twice.',
      status: DecisionStatus.open,
      createdAt: _created,
      questions: const <DecisionQuestionItem>[
        DecisionQuestionItem(
          id: 'q1',
          prompt: 'Which way?',
          kind: DecisionQuestionKind.single,
          options: <DecisionOptionItem>[DecisionOptionItem(id: 'a', label: 'Left')],
          allowOther: true,
        ),
      ],
    );
    await tester.pumpApp(const DecisionPage(decisionId: 'd1'), overrides: overrides());
    await tester.pumpAndSettle();

    expect(find.text('The tests failed twice.'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField), 'my own way');
    await tester.pump();
    await tester.tap(find.text(l10n.decisionsCardAnswer));
    await tester.pumpAndSettle();
    expect(repo.answers.single.$2.single.other, 'my own way');
  });

  testWidgets('S-85 · answered elsewhere, withdrawn, or failed on the network — each said', (
    WidgetTester tester,
  ) async {
    repo.decisions['d1'] = _decision('d1');
    repo.answerOutcomes['d1'] = const ServerFailure(
      code: 'DECISION_ALREADY_ANSWERED',
      messageKey: 'decision.error.alreadyAnswered',
      traceId: 't',
      params: <String, String>{'answeredFrom': 'web', 'answeredBy': 'user'},
    );
    await tester.pumpApp(const DecisionPage(decisionId: 'd1'), overrides: overrides());
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('Left'));
    await tester.pump();
    await tester.tap(find.text(l10n.decisionsCardAnswer));
    await tester.pumpAndSettle();
    expect(find.text(l10n.decisionsOutcomeByYouOnWeb), findsOneWidget);
  });

  testWidgets('a decision withdrawn before the answer, and one the network failed', (
    WidgetTester tester,
  ) async {
    repo.decisions['d1'] = _decision('d1');
    repo.answerOutcomes['d1'] = const NetworkFailure(traceId: 't');
    await tester.pumpApp(const DecisionPage(decisionId: 'd1'), overrides: overrides());
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('Left'));
    await tester.pump();
    await tester.tap(find.text(l10n.decisionsCardAnswer));
    await tester.pumpAndSettle();
    expect(find.text(l10n.decisionsCardAnswer), findsOneWidget);

    repo.answerOutcomes['d1'] = const ServerFailure(
      code: 'DECISION_GONE',
      messageKey: 'decision.error.gone',
      traceId: 't',
      params: <String, String>{'reason': 'expired'},
    );
    await tester.tap(find.text(l10n.decisionsCardAnswer));
    await tester.pumpAndSettle();
    expect(find.text(l10n.decisionsOutcomeGoneExpired), findsOneWidget);
  });

  testWidgets('S-86 · a phone that may not decide sees the card read only, with why', (
    WidgetTester tester,
  ) async {
    repo.decisions['d1'] = _decision('d1');
    await tester.pumpApp(
      const DecisionPage(decisionId: 'd1'),
      overrides: overrides(canDecide: false),
    );
    await tester.pumpAndSettle();

    expect(find.text(l10n.decisionsCardReadOnly), findsOneWidget);
    expect(find.text(l10n.decisionsCardAnswer), findsNothing);
  });

  testWidgets('S-87 · a decision a push opened shows how it ended, or that it is not there', (
    WidgetTester tester,
  ) async {
    repo.decisions['d1'] = _decision('d1', status: DecisionStatus.superseded);
    await tester.pumpApp(const DecisionPage(decisionId: 'd1'), overrides: overrides());
    await tester.pumpAndSettle();
    expect(find.text(l10n.decisionsOutcomeGoneSuperseded), findsOneWidget);
    expect(repo.seenIds, isEmpty);

    await tester.pumpApp(const DecisionPage(decisionId: 'nope'), overrides: overrides());
    await tester.pumpAndSettle();
    expect(find.textContaining(l10n.decisionErrorNotFound), findsOneWidget);
  });

  testWidgets('the menu entry says how many wait', (WidgetTester tester) async {
    repo.box = DecisionBox(items: <DecisionItem>[_decision('d1')], open: 1);
    await tester.pumpApp(
      const SideMenu(children: <Widget>[DecisionsMenuItem()]),
      overrides: overrides(),
    );
    await tester.pumpAndSettle();

    expect(find.text(l10n.decisionsMenuEntry), findsOneWidget);
    expect(find.text(l10n.decisionsBadge(1)), findsOneWidget);
  });

  testWidgets('the menu entry opens the box; a decision opens its session; help explains', (
    WidgetTester tester,
  ) async {
    repo.box = DecisionBox(
      items: <DecisionItem>[
        DecisionItem(
          id: 'permission:r2',
          source: 'plan',
          title: '',
          status: DecisionStatus.open,
          createdAt: _created,
          sessionId: 's2',
          requestId: 'r2',
        ),
        DecisionItem(
          id: 'permission:r3',
          source: 'permission',
          title: '',
          status: DecisionStatus.open,
          createdAt: _created,
          blocks: 'item',
          sessionId: 's3',
          requestId: 'r3',
        ),
      ],
      open: 2,
    );
    repo.decisions['d1'] = _decision('d1');
    await tester.pumpRouted(<RouteBase>[
      GoRoute(
        path: '/',
        builder: (BuildContext _, GoRouterState _) => const Scaffold(
          drawer: SideMenu(children: <Widget>[DecisionsMenuItem()]),
          body: DecisionPage(decisionId: 'd1'),
        ),
      ),
      GoRoute(
        path: '/decisions',
        builder: (BuildContext _, GoRouterState _) => const DecisionInboxPage(),
      ),
      GoRoute(
        path: '/sessions/:session',
        builder: (BuildContext _, GoRouterState state) =>
            Text('session ${state.pathParameters['session']}'),
      ),
    ], overrides: overrides());
    await tester.pumpAndSettle();

    await tester.tap(find.text(l10n.decisionsCardOpenSession));
    await tester.pumpAndSettle();
    expect(find.text('session ses-1'), findsOneWidget);
  });

  testWidgets('the box names a plan and a permission request, and opens its help', (
    WidgetTester tester,
  ) async {
    repo.box = DecisionBox(
      items: <DecisionItem>[
        DecisionItem(
          id: 'permission:r2',
          source: 'plan',
          title: '',
          status: DecisionStatus.open,
          createdAt: _created,
          sessionId: 's2',
          requestId: 'r2',
        ),
        DecisionItem(
          id: 'permission:r3',
          source: 'permission',
          title: '',
          status: DecisionStatus.open,
          createdAt: _created,
          blocks: 'item',
          sessionId: 's3',
          requestId: 'r3',
        ),
        _decision('d9'),
      ],
      open: 3,
    );
    await pumpBox(tester);
    await tester.pumpAndSettle();

    expect(find.text(l10n.decisionsSourcePlan), findsOneWidget);
    expect(find.text(l10n.decisionsSourcePermission), findsOneWidget);
    expect(find.text(l10n.decisionsGroupItem(1)), findsOneWidget);
    await tester.tap(find.byTooltip(l10n.decisionsHelpOpen));
    await tester.pumpAndSettle();
    expect(find.textContaining('decision box'), findsWidgets);
    await tester.tapAt(const Offset(5, 5));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Decision d9'));
    await tester.pumpAndSettle();
    expect(find.text('decision d9'), findsOneWidget);
  });

  testWidgets('a "seen" that failed is only logged, and the menu entry opens the box', (
    WidgetTester tester,
  ) async {
    repo.decisions['d1'] = _decision('d1');
    final _FailingSeen failing = _FailingSeen(repo);
    await tester.pumpRouted(<RouteBase>[
      GoRoute(
        path: '/',
        builder: (BuildContext _, GoRouterState _) => Scaffold(
          body: Builder(
            builder: (BuildContext context) => Column(
              children: <Widget>[
                TextButton(
                  onPressed: () => Scaffold.of(context).openDrawer(),
                  child: const Text('menu'),
                ),
                const Expanded(child: DecisionPage(decisionId: 'd1')),
              ],
            ),
          ),
          drawer: const SideMenu(children: <Widget>[DecisionsMenuItem()]),
        ),
      ),
      GoRoute(
        path: '/decisions',
        builder: (BuildContext _, GoRouterState _) => const Text('the box'),
      ),
    ], overrides: overrides(repository: failing));
    await tester.pumpAndSettle();
    expect(find.text('Decision d1'), findsOneWidget);

    await tester.tap(find.text('menu'));
    await tester.pumpAndSettle();
    await tester.tap(
      find.descendant(of: find.byType(Drawer), matching: find.text(l10n.decisionsMenuEntry)),
    );
    await tester.pumpAndSettle();
    expect(find.text('the box'), findsOneWidget);
  });

  group('the decisions of the chained work — plan 34, B-36', () {
    final FakeWorkflowRepository runs = FakeWorkflowRepository()
      ..evidence['check-1-4'] = const RunEvidenceText(text: 'FAIL', truncated: true)
      ..evidence['diff 1'] = const RunEvidenceText(text: '+ added');

    List<Override> withRuns() => <Override>[
      ...overrides(),
      workflowRepositoryProvider.overrideWithValue(runs),
    ];

    testWidgets('S-208 · a list of batches to cut, reorder and rename, answered as approved', (
      WidgetTester tester,
    ) async {
      repo.decisions['d-list'] = DecisionItem(
        id: 'd-list',
        source: 'workflow',
        title: 'The batches',
        status: DecisionStatus.open,
        createdAt: _created,
        questions: const <DecisionQuestionItem>[
          DecisionQuestionItem(
            id: 'batches',
            prompt: 'Run these?',
            kind: DecisionQuestionKind.list,
            items: <String>['models', 'routes', 'screens', 'extra'],
            itemsNotice: 'tooMany',
            itemsMax: 3,
          ),
        ],
      );
      await tester.pumpApp(const DecisionPage(decisionId: 'd-list'), overrides: withRuns());
      await tester.pumpAndSettle();

      expect(find.text(l10n.decisionsListTooMany('3')), findsOneWidget);
      expect(find.text(l10n.decisionsListCountOf(4, 3)), findsOneWidget);
      final Finder approve = find.widgetWithText(OutlinedButton, l10n.decisionsListApprove);
      expect(tester.widget<OutlinedButton>(approve).onPressed, isNull);

      await tester.tap(find.byTooltip(l10n.workflowListRemove(4)));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip(l10n.workflowListUp(2)));
      await tester.pumpAndSettle();
      await tester.tap(approve);
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.decisionsCardAnswer));
      await tester.pumpAndSettle();

      expect(repo.answers.single.$2.single.items, <String>['routes', 'models', 'screens']);
      expect(repo.answers.single.$2.single.selected, <String>['approve']);
    });

    testWidgets('S-208 · an empty proposal is said, and rejecting needs no list', (
      WidgetTester tester,
    ) async {
      repo.decisions['d-empty'] = DecisionItem(
        id: 'd-empty',
        source: 'workflow',
        title: 'Nothing',
        status: DecisionStatus.open,
        createdAt: _created,
        questions: const <DecisionQuestionItem>[
          DecisionQuestionItem(
            id: 'batches',
            prompt: 'Run these?',
            kind: DecisionQuestionKind.list,
            itemsNotice: 'empty',
          ),
        ],
      );
      await tester.pumpApp(const DecisionPage(decisionId: 'd-empty'), overrides: withRuns());
      await tester.pumpAndSettle();

      expect(find.text(l10n.decisionsListEmpty), findsOneWidget);
      expect(find.text(l10n.decisionsListCount(0)), findsOneWidget);
      await tester.tap(find.text(l10n.decisionsListReject));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.decisionsCardAnswer));
      await tester.pumpAndSettle();
      expect(repo.answers.single.$2.single.items, isNull);
    });

    testWidgets('S-131 · a decision of a run opens its flow, the step of the decision in relief — '
        'plan 36, B-29', (WidgetTester tester) async {
      repo.decisions['d-flow'] = DecisionItem(
        id: 'd-flow',
        source: 'workflow',
        title: 'Ship it?',
        runId: 'run-1',
        runStep: 'check',
        status: DecisionStatus.open,
        createdAt: _created,
        questions: const <DecisionQuestionItem>[
          DecisionQuestionItem(
            id: 'ship',
            prompt: 'Ship it?',
            kind: DecisionQuestionKind.single,
            options: <DecisionOptionItem>[DecisionOptionItem(id: 'yes', label: 'Yes')],
          ),
        ],
      );
      await tester.pumpRouted(<RouteBase>[
        GoRoute(
          path: '/',
          builder: (_, _) => const Scaffold(body: DecisionPage(decisionId: 'd-flow')),
        ),
        GoRoute(
          path: '/workflows/runs/:runId/flow',
          builder: (_, GoRouterState state) =>
              Text('flow ${state.pathParameters['runId']} ${state.uri.queryParameters['node']}'),
        ),
      ], overrides: withRuns());
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text(l10n.decisionSeeInFlow));
      await tester.tap(find.text(l10n.decisionSeeInFlow));
      await tester.pumpAndSettle();
      expect(find.text('flow run-1 check'), findsOneWidget);
    });

    testWidgets('S-209 · a remediation in the person\'s words, each consequence, the recommended '
        'marked; its log and its diff open', (WidgetTester tester) async {
      repo.decisions['d-esc'] = DecisionItem(
        id: 'd-esc',
        source: 'workflow',
        title: 'workflow.decision.escalatedTitle',
        titleKey: const DecisionKey('workflow.decision.escalatedTitle', <String, String>{
          'item': 'routes',
          'step': 'check',
        }),
        runId: 'run-1',
        evidenceLog: 'check-1-4',
        evidenceDiffItem: 1,
        status: DecisionStatus.open,
        createdAt: _created,
        questions: const <DecisionQuestionItem>[
          DecisionQuestionItem(
            id: 'remediation',
            prompt: 'workflow.decision.escalatedPrompt',
            promptKey: DecisionKey('workflow.decision.escalatedPrompt'),
            kind: DecisionQuestionKind.single,
            options: <DecisionOptionItem>[
              DecisionOptionItem(
                id: 'skipItem',
                label: 'workflow.remediation.skipItem',
                labelKey: 'workflow.remediation.skipItem',
                consequence: 'workflow.consequence.skipItem',
                consequenceKey: 'workflow.consequence.skipItem',
              ),
              DecisionOptionItem(
                id: 'stop',
                label: 'workflow.remediation.stop',
                labelKey: 'workflow.remediation.stop',
                consequence: 'workflow.consequence.stop',
                consequenceKey: 'workflow.consequence.stop',
              ),
            ],
            recommendation: DecisionRecommendationItem(
              option: 'skipItem',
              why: 'a flaky batch',
              confidence: 'high',
            ),
          ),
        ],
      );
      await tester.pumpApp(const DecisionPage(decisionId: 'd-esc'), overrides: withRuns());
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowDecisionEscalatedTitle('routes', 'check')), findsWidgets);
      expect(find.text(l10n.workflowDecisionEscalatedPrompt), findsOneWidget);
      expect(
        find.text('${l10n.workflowRemediationSkipItem} · ${l10n.decisionsCardRecommended}'),
        findsOneWidget,
      );
      expect(
        find.text(l10n.decisionsCardConsequence(l10n.workflowConsequenceStop)),
        findsOneWidget,
      );

      await tester.tap(find.text(l10n.workflowEvidenceSeeLog));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowEvidenceTruncated), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowEvidenceSeeDiff));
      await tester.pumpAndSettle();
      expect(find.text('+ added'), findsOneWidget);
    });
  });
}

/// A repository whose "seen" fails — what a phone with a bad connection meets.
class _FailingSeen extends FakeDecisionRepository {
  _FailingSeen(FakeDecisionRepository from) {
    decisions.addAll(from.decisions);
  }

  @override
  Future<void> seen(String id) => Future<void>.error(StateError('offline'));
}

final DateTime _created = DateTime.utc(2026, 12, 6);

/// A repository whose first read of a decision fails — the network came back after.
class _FlakyOne extends FakeDecisionRepository {
  bool _failed = false;

  @override
  Future<DecisionItem> one(String id) {
    if (!_failed) {
      _failed = true;
      return Future<DecisionItem>.error(const NetworkFailure(traceId: 't'));
    }
    return super.one(id);
  }
}
