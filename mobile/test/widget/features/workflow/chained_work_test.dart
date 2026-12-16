/// The chained work on the phone (plan 34, F8): running a model, the panel of a run with batches,
/// the remediations and the controls of a batch, the log and the diff — in both languages.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/app/router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/files/files.dart';
import 'package:remote_claude/features/files/files_providers.dart';
import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/features/workspace/workspace_providers.dart';
import 'package:remote_claude/features/workspace/data/datasources/workspace_api_data_source.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/files.dart';
import '../../../support/fakes/fake_files_repository.dart';
import '../../../support/fakes/fake_workflow_feed.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/fakes/fake_workspace_api.dart';
import '../../../support/fakes/recording_writer.dart';
import '../../../support/pump_app.dart';

const String _folder = '/srv/app';

/// The folders the app knows — handed in where the app is composed.
List<String> _folders(WidgetRef _) => const <String>[_folder];

void main() {
  late AppLocalizations l10n;
  late FakeWorkflowRepository repo;
  late FakeWorkflowFeed feed;
  late FakeFilesRepository files;

  setUpAll(() async => l10n = await englishCatalogue());

  setUp(() {
    repo = FakeWorkflowRepository();
    feed = FakeWorkflowFeed();
    files = FakeFilesRepository()..levels[''] = <FileEntry>[aFile('spec.md')];
  });

  List<Override> overrides() => <Override>[
    workflowRepositoryProvider.overrideWithValue(repo),
    workflowWsDataSourceProvider.overrideWithValue(feed),
    filesRepositoryProvider.overrideWithValue(files),
    workspaceApiDataSourceProvider.overrideWithValue(
      FakeWorkspaceApi(
            answers: <String, Object?>{
              'openFolders': <String, Object?>{
                'folders': <Map<String, Object?>>[
                  <String, Object?>{'path': _folder, 'rootLabel': 'srv', 'state': 'available'},
                ],
              },
              'recent': <String, Object?>{'folders': const <Object?>[]},
            },
          )
          as WorkspaceApiDataSource,
    ),
    appLoggerProvider.overrideWithValue(
      AppLogger(
        context: const LogContext(appVersion: '1.0.0', platform: 'android'),
        writer: RecordingWriter().writer,
      ),
    ),
  ];

  Future<void> pump(
    WidgetTester tester,
    Widget page, {
    Locale locale = const Locale('en'),
    Size size = const Size(800, 3000),
  }) async {
    // Tall enough that the whole panel is built — a list builds only what is on screen.
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpRouted(
      <RouteBase>[
        GoRoute(path: '/', builder: (BuildContext _, GoRouterState _) => page),
        GoRoute(
          path: '/workflows/runs/:runId',
          builder: (BuildContext _, GoRouterState state) =>
              Text('run ${state.pathParameters['runId']}'),
        ),
        GoRoute(
          path: '/sessions/:sessionId',
          builder: (BuildContext _, GoRouterState state) =>
              Text('session ${state.pathParameters['sessionId']}'),
        ),
      ],
      overrides: overrides(),
      locale: locale,
    );
    await tester.pumpAndSettle();
  }

  Future<void> chooseFolder(WidgetTester tester) async {
    await tester.tap(find.text(l10n.workflowRunFormNoFolder));
    await tester.pumpAndSettle();
    await tester.tap(find.text(_folder).last);
    await tester.pumpAndSettle();
  }

  group('run a model — B-34', () {
    testWidgets('S-199 · lists the models and draws the form in a screen of 360 dp', (
      WidgetTester tester,
    ) async {
      repo.templateList = <WorkflowTemplate>[
        aTemplate(),
        aTemplate(id: 'untilDone', budgetRequired: false),
        aTemplate(id: 'workItem', available: false),
      ];
      await pump(tester, const TemplatesPage(folderChoices: _folders), size: const Size(360, 1600));

      expect(find.text(l10n.workflowTemplateBatchesTitle), findsOneWidget);
      expect(find.text(l10n.workflowTemplatesUnavailable), findsOneWidget);
      await tester.tap(find.text(l10n.workflowTemplateBatchesTitle));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowRunFormFolder), findsOneWidget);
      expect(find.text(l10n.workflowRunFormBudget), findsOneWidget);
      expect(find.text(l10n.workflowAutonomyBalancedMeaning), findsOneWidget);
      expect(tester.takeException(), isNull);

      await tester.tap(find.text(l10n.workflowTemplatesBack));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowTemplateUntilDoneTitle));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowRunFormBudget), findsNothing);
    });

    testWidgets('reads the folders again as it opens — D-94', (WidgetTester tester) async {
      int reads = 0;
      await pump(
        tester,
        TemplatesPage(folderChoices: _folders, refreshFolders: (WidgetRef _) async => reads += 1),
      );

      expect(reads, 1);
    });

    testWidgets('S-200 · the spec is picked in the file browser of the folder chosen', (
      WidgetTester tester,
    ) async {
      await pump(tester, const TemplatesPage(folderChoices: _folders));
      await tester.tap(find.text(l10n.workflowTemplateBatchesTitle));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowRunFormChooseFolderFirst), findsOneWidget);
      await chooseFolder(tester);
      await tester.tap(find.text(l10n.workflowRunFormPickSpec));
      await tester.pumpAndSettle();
      await tester.tap(find.text('spec.md'));
      await tester.pumpAndSettle();

      expect(find.widgetWithText(TextFormField, 'spec.md'), findsOneWidget);
    });

    testWidgets('S-201 · a refused field is marked, and sending again keeps the same key', (
      WidgetTester tester,
    ) async {
      repo.changeFailure = const ServerFailure(
        code: 'INVALID_INPUT',
        messageKey: 'common.error.invalidInput',
        traceId: 't',
        details: <FailureDetail>[
          FailureDetail(field: 'inputs.batches', rule: 'maxItems'),
          FailureDetail(field: 'workspace', rule: 'required'),
        ],
      );
      await pump(tester, const TemplatesPage(folderChoices: _folders));
      await tester.tap(find.text(l10n.workflowTemplateBatchesTitle));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const ValueKey<String>('template-list-add')), 'models');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text(l10n.workflowRunFormRun));
      await tester.tap(find.text(l10n.workflowRunFormRun));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowRuleMaxItems), findsOneWidget);
      expect(find.text(l10n.workflowRuleRequired), findsOneWidget);

      await tester.tap(find.text(l10n.workflowRunFormRun));
      await tester.pumpAndSettle();
      expect(repo.keys, hasLength(2));
      expect(repo.keys.first, repo.keys.last);
      expect(find.text('run run-9'), findsOneWidget);
      expect(repo.calls.last, contains('template batches  balanced perItem'));
    });

    testWidgets('S-201 · a form changed since takes a new key; a held run says so', (
      WidgetTester tester,
    ) async {
      repo
        ..started = const RunStart(held: true)
        ..templateList = <WorkflowTemplate>[aTemplate(id: 'untilDone')];
      await pump(tester, const TemplatesPage(folderChoices: _folders));
      await tester.tap(find.text(l10n.workflowTemplateUntilDoneTitle));
      await tester.pumpAndSettle();
      await chooseFolder(tester);
      await tester.enterText(find.byKey(const ValueKey<String>('template-budget')), '2.5');
      await tester.enterText(find.byKey(const ValueKey<String>('template-timeout')), '2h');
      await tester.ensureVisible(find.text(l10n.workflowRunFormRun));
      await tester.tap(find.text(l10n.workflowRunFormRun));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowStartHeld), findsOneWidget);

      await tester.tap(find.text(l10n.workflowAutonomyBalanced));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowAutonomyAutonomous).last);
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowCommitPerItem));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowCommitAtEnd).last);
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowRunFormRun));
      await tester.pumpAndSettle();

      expect(repo.keys, hasLength(2));
      expect(repo.keys.first, isNot(repo.keys.last));
      expect(repo.calls.last, startsWith('template untilDone $_folder autonomous atEnd'));
    });

    for (final (String written, double? sent) in <(String, double?)>[
      ('', null),
      ('12,50', 12.5),
      ('0', 0),
      ('lots', 0),
    ]) {
      testWidgets('plan 32, S-262, S-264 · only an empty budget is no limit: "$written"', (
        WidgetTester tester,
      ) async {
        repo.templateList = <WorkflowTemplate>[aTemplate(id: 'untilDone')];
        await pump(tester, const TemplatesPage(folderChoices: _folders));
        await tester.tap(find.text(l10n.workflowTemplateUntilDoneTitle));
        await tester.pumpAndSettle();
        await chooseFolder(tester);
        await tester.enterText(find.byKey(const ValueKey<String>('template-budget')), written);
        await tester.ensureVisible(find.text(l10n.workflowRunFormRun));
        await tester.tap(find.text(l10n.workflowRunFormRun));
        await tester.pumpAndSettle();

        expect(repo.templateRequests.single.budgetUsd, sent);
        expect(repo.templateRequests.single.timeout, isNull);
      });
    }

    testWidgets('a list of batches is added, renamed, moved and removed', (
      WidgetTester tester,
    ) async {
      await pump(tester, const TemplatesPage(folderChoices: _folders));
      await tester.tap(find.text(l10n.workflowTemplateBatchesTitle));
      await tester.pumpAndSettle();
      for (final String item in <String>['one', 'two', 'three']) {
        await tester.enterText(find.byKey(const ValueKey<String>('template-list-add')), item);
        await tester.tap(find.byTooltip(l10n.workflowListAdd));
        await tester.pumpAndSettle();
      }
      await tester.tap(find.byTooltip(l10n.workflowListUp(3)));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip(l10n.workflowListDown(1)));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip(l10n.workflowListRemove(3)));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip(l10n.workflowListRename(1)));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.descendant(of: find.byType(AlertDialog), matching: find.byType(TextField)),
        'third',
      );
      await tester.tap(find.text(l10n.workflowListRenameConfirm));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowListItemNumbered(1, 'third')), findsOneWidget);
      expect(find.text(l10n.workflowListItemNumbered(2, 'one')), findsOneWidget);
    });
  });

  group('the panel of a run with batches — B-35', () {
    WorkflowRun chained({
      RunStatus status = RunStatus.running,
      List<RunItem>? items,
      List<RunStep>? steps,
      List<RunRemediation> remediations = const <RunRemediation>[],
    }) => aRun(
      status: status,
      remediations: remediations,
      steps:
          steps ??
          const <RunStep>[
            RunStep(seq: 1, step: 'each', status: StepStatus.running),
            RunStep(
              seq: 2,
              step: 'implement',
              status: StepStatus.succeeded,
              itemIndex: 0,
              cost: '0.30',
              sessionId: 'ses-2',
            ),
          ],
      items:
          items ??
          <RunItem>[
            aBatch(
              0,
              status: ItemStatus.done,
              attempts: 1,
              handoff: const RunHandoff(
                status: 'done',
                summary: 'did the batch',
                decisionsTaken: <String>['kept the name'],
              ),
              verification: const RunVerification(
                passed: true,
                summary: '112 passed\nok',
                log: 'check-0-1',
              ),
              commit: const RunCommit(sha: 'abc1234def', branch: 'workflow/x'),
            ),
            aBatch(1, status: ItemStatus.running, startedAt: DateTime.utc(2026)),
            aBatch(2),
          ],
    );

    testWidgets('S-202 · the progress, a row per batch, the notes — live by itemUpdated', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = chained();
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      expect(find.text(l10n.workflowBatchesProgress(1, 3)), findsOneWidget);
      expect(find.widgetWithText(ExpansionTile, 'batch 1'), findsOneWidget);
      expect(find.textContaining('112 passed'), findsOneWidget);
      expect(find.textContaining('abc1234'), findsOneWidget);
      expect(find.text(l10n.workflowNotesTitle), findsOneWidget);
      expect(find.text('did the batch'), findsOneWidget);

      feed.watching('w1');
      await tester.pump();
      feed.receive(
        ItemChanged(
          watchId: 'w1',
          seq: 1,
          runId: 'run-1',
          item: aBatch(1, status: ItemStatus.done),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowBatchesProgress(2, 3)), findsOneWidget);
    });

    testWidgets('S-205 · the log and the diff, wrapped or scrolled sideways, cut when it was', (
      WidgetTester tester,
    ) async {
      repo
        ..runById['run-1'] = chained()
        ..evidence['check-0-1'] = const RunEvidenceText(text: 'FAIL a\nok', truncated: true)
        ..evidence['diff 0'] = const RunEvidenceText(text: '+ line');
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));
      await tester.tap(find.widgetWithText(ExpansionTile, 'batch 1'));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text(l10n.workflowEvidenceSeeLog));
      await tester.tap(find.text(l10n.workflowEvidenceSeeLog));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowEvidenceTruncated), findsOneWidget);
      expect(find.text('FAIL a\nok'), findsOneWidget);
      await tester.tap(find.byTooltip(l10n.workflowEvidenceNoWrap));
      await tester.pumpAndSettle();
      expect(find.byTooltip(l10n.workflowEvidenceWrap), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text(l10n.workflowEvidenceSeeDiff));
      await tester.tap(find.text(l10n.workflowEvidenceSeeDiff));
      await tester.pumpAndSettle();
      expect(find.text('+ line'), findsOneWidget);
      expect(find.text(l10n.workflowEvidenceTruncated), findsNothing);
    });

    testWidgets('S-204 · skipping and repeating are asked first; repeat offers the revert', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = chained(status: RunStatus.paused);
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      await tester.tap(find.widgetWithText(ExpansionTile, 'batch 3'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text(l10n.workflowItemControlSkip));
      await tester.tap(find.text(l10n.workflowItemControlSkip));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowItemSkipBody), findsOneWidget);
      await tester.tap(find.text(l10n.workflowItemKeep));
      await tester.pumpAndSettle();
      expect(repo.calls, isEmpty);
      await tester.tap(find.text(l10n.workflowItemControlSkip));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowItemControlSkip).last);
      await tester.pumpAndSettle();
      expect(repo.calls.last, 'item run-1 2 skip');

      await tester.tap(find.widgetWithText(ExpansionTile, 'batch 1'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text(l10n.workflowItemControlRetry).first);
      await tester.tap(find.text(l10n.workflowItemControlRetry).first);
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowItemControlRetry).last);
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowItemRevertBody), findsOneWidget);
      await tester.tap(find.text(l10n.workflowItemRevertConfirm));
      await tester.pumpAndSettle();
      expect(repo.calls.last, 'item run-1 0 retry revert');
    });

    testWidgets('S-204 · taking a batch over opens its chat; a batch taken is handed back', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = chained(
        status: RunStatus.failed,
        items: <RunItem>[aBatch(0, status: ItemStatus.failed)],
      );
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));
      await tester.tap(find.widgetWithText(ExpansionTile, 'batch 1'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text(l10n.workflowItemControlTakeover));
      await tester.tap(find.text(l10n.workflowItemControlTakeover));
      await tester.pumpAndSettle();

      expect(repo.calls.last, 'item run-1 0 takeover');
      expect(find.text('session ses-2'), findsOneWidget);
    });

    testWidgets('a batch taken over is handed back', (WidgetTester tester) async {
      repo.runById['run-1'] = chained(
        status: RunStatus.paused,
        items: <RunItem>[aBatch(0, status: ItemStatus.blocked)],
        remediations: const <RunRemediation>[RunRemediation(at: 'now', action: 'item.takeover')],
      );
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));
      await tester.tap(find.widgetWithText(ExpansionTile, 'batch 1'));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowBatchesParked), findsOneWidget);
      expect(find.text(l10n.workflowItemControlTakeover), findsNothing);
      await tester.ensureVisible(find.text(l10n.workflowItemControlHandback));
      await tester.tap(find.text(l10n.workflowItemControlHandback));
      await tester.pumpAndSettle();
      expect(repo.calls.last, 'item run-1 0 handback');
    });

    testWidgets('S-203, S-207 · big buttons; the guidance starts from the diagnosis and its '
        'draft survives leaving; editAndResume is the web\'s — S-206', (WidgetTester tester) async {
      const RunError error = RunError(
        kind: 'verificationFailed',
        params: <String, String>{'exitCode': '1', 'command': 'npm test'},
        remediations: <String>[
          'retryWithGuidance',
          'grantRuleAndRetry',
          'editAndResume',
          'skipItem',
        ],
        open: true,
        log: 'check-1-1',
        cause: 'a missing import',
        guidance: 'import the helper',
      );
      repo
        ..runById['run-1'] = chained(
          status: RunStatus.failed,
          steps: const <RunStep>[
            RunStep(seq: 3, step: 'check', status: StepStatus.failed, error: error, itemIndex: 1),
          ],
        )
        ..evidence['check-1-1'] = const RunEvidenceText(text: 'FAIL');
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      await tester.ensureVisible(find.text(l10n.workflowRunDiagnosis('a missing import')));
      expect(
        find.text(l10n.workflowRemedyOnWeb(l10n.workflowRemediationEditAndResume)),
        findsOneWidget,
      );
      final Size button = tester.getSize(
        find.widgetWithText(FilledButton, l10n.workflowRemediationSkipItem),
      );
      expect(button.height, greaterThanOrEqualTo(56));

      await tester.ensureVisible(find.text(l10n.workflowRemediationRetryWithGuidance));
      await tester.tap(find.text(l10n.workflowRemediationRetryWithGuidance));
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextField, 'import the helper'), findsOneWidget);
      await tester.enterText(find.byType(TextField), 'import the helper first');
      await tester.tap(find.text(l10n.workflowRemedyCancel));
      await tester.pumpAndSettle();

      await tester.tap(find.text(l10n.workflowRemediationRetryWithGuidance));
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextField, 'import the helper first'), findsOneWidget);
      await tester.tap(find.text(l10n.workflowRemedyApply));
      await tester.pumpAndSettle();
      expect(repo.calls.last, 'remedy run-1 3 retryWithGuidance import the helper first');

      await tester.ensureVisible(find.text(l10n.workflowRemediationGrantRule));
      await tester.tap(find.text(l10n.workflowRemediationGrantRule));
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextField, 'shell(npm test)'), findsOneWidget);
      await tester.enterText(find.byType(TextField), '');
      await tester.pump();
      expect(
        tester
            .widget<FilledButton>(find.widgetWithText(FilledButton, l10n.workflowRemedyApply))
            .onPressed,
        isNull,
      );
      await tester.enterText(find.byType(TextField), 'shell(make)');
      await tester.pump();
      await tester.tap(find.text(l10n.workflowRemedyApply));
      await tester.pumpAndSettle();
      expect(repo.calls.last, 'remedy run-1 3 grantRuleAndRetry shell(make)');

      await tester.ensureVisible(find.text(l10n.workflowEvidenceSeeLog));
      await tester.tap(find.text(l10n.workflowEvidenceSeeLog));
      await tester.pumpAndSettle();
      expect(find.text('FAIL'), findsOneWidget);
    });

    testWidgets('speaks Portuguese', (WidgetTester tester) async {
      final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));
      repo.runById['run-1'] = chained();
      await pump(tester, const WorkflowRunPage(runId: 'run-1'), locale: const Locale('pt'));

      expect(find.text(pt.workflowBatchesProgress(1, 3)), findsOneWidget);
    });
  });

  testWidgets('the app hands in the folders open, then the recent ones, each once', (
    WidgetTester tester,
  ) async {
    late List<String> folders;
    late WidgetRef reader;
    final Map<String, Object?> answers = <String, Object?>{
      'openFolders': <String, Object?>{
        'folders': <Map<String, Object?>>[
          <String, Object?>{'path': _folder, 'rootLabel': 'srv', 'state': 'available'},
        ],
      },
      'recent': <String, Object?>{
        'folders': <Map<String, Object?>>[
          <String, Object?>{
            'path': _folder,
            'lastOpenedAt': '2026-10-04T10:00:00Z',
            'pinned': false,
            'available': true,
          },
          <String, Object?>{
            'path': '/srv/old',
            'lastOpenedAt': '2026-10-04T10:00:00Z',
            'pinned': false,
            'available': true,
          },
        ],
      },
    };
    await tester.pumpApp(
      Consumer(
        builder: (BuildContext _, WidgetRef ref, Widget? _) {
          reader = ref;
          folders = templateFolders(ref);
          return const SizedBox.shrink();
        },
      ),
      overrides: <Override>[
        workspaceApiDataSourceProvider.overrideWithValue(
          FakeWorkspaceApi(answers: answers) as WorkspaceApiDataSource,
        ),
      ],
    );
    await tester.pumpAndSettle();

    expect(folders, <String>[_folder, '/srv/old']);

    // A folder opened elsewhere since: offered once the form reads them again (D-94).
    final Map<String, Object?> open = answers['openFolders']! as Map<String, Object?>;
    (open['folders']! as List<Map<String, Object?>>).add(<String, Object?>{
      'path': '/srv/new',
      'rootLabel': 'srv',
      'state': 'available',
    });
    await refreshTemplateFolders(reader);
    await tester.pumpAndSettle();

    expect(folders, <String>[_folder, '/srv/new', '/srv/old']);
  });
}
