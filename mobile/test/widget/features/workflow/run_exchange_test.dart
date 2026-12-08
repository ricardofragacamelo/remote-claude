/// The exchange of runs on the phone (plan 33, F4): sharing a run after saying what leaves, the
/// mark of an imported run with no controls, the notice of retention, and the screen reader.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/features/files/domain/entities/download.dart';
import 'package:remote_claude/features/files/domain/ports/file_saver.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/ports/run_files.dart';
import 'package:remote_claude/features/workflow/domain/usecases/share_run.dart';
import 'package:remote_claude/features/workflow/presentation/pages/workflow_runs_page.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/run_exchange.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_workflow_feed.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/fakes/recording_writer.dart';
import '../../../support/pump_app.dart';

/// An export that records what it was asked, and answers with [refusal] when there is one.
class _Exports implements RunExports {
  final List<String> asked = <String>[];
  Failure? refusal;

  @override
  Future<bool> download(
    String runId,
    RunShareFormat format, {
    required String into,
    required DownloadProgress onProgress,
    required DownloadCancel cancel,
  }) async {
    asked.add(format.wire);
    final Failure? refused = refusal;
    if (refused != null) {
      throw refused;
    }
    onProgress(1, 2);
    return true;
  }
}

class _Folder implements RunShareFolder {
  @override
  Future<String> fresh(String name) async => '/tmp/$name';

  @override
  Future<void> discard(String path) async {}
}

class _Sharer implements Sharer {
  _Sharer(this.outcome);

  final ShareOutcome outcome;

  @override
  Future<ShareOutcome> shareFile({
    required String path,
    required String name,
    required String mimeType,
  }) async => outcome;

  @override
  Future<ShareOutcome> shareText({required String text, required String subject}) async => outcome;

  @override
  Future<ShareOutcome> shareContent({
    required String content,
    required String name,
    required String mimeType,
  }) async => outcome;
}

class _Saver implements FileSaver {
  _Saver(this.outcome);

  final SaveOutcome outcome;

  @override
  Future<SaveOutcome> save({
    required String temporaryPath,
    required String name,
    required String mimeType,
  }) async => outcome;
}

void main() {
  late AppLocalizations l10n;
  late FakeWorkflowRepository repo;
  late _Exports exports;
  late ShareOutcome shared;
  late SaveOutcome saved;

  setUpAll(() async => l10n = await englishCatalogue());

  setUp(() {
    repo = FakeWorkflowRepository();
    exports = _Exports();
    shared = const Shared();
    saved = const Saved();
  });

  List<Override> overrides() => <Override>[
    workflowRepositoryProvider.overrideWithValue(repo),
    workflowWsDataSourceProvider.overrideWithValue(FakeWorkflowFeed()),
    shareRunProvider.overrideWith(
      (_) => ShareRun(exports, _Folder(), _Sharer(shared), _Saver(saved)),
    ),
    appLoggerProvider.overrideWithValue(
      AppLogger(
        context: const LogContext(appVersion: '1.0.0', platform: 'android'),
        writer: RecordingWriter().writer,
      ),
    ),
  ];

  Future<void> pump(WidgetTester tester, Widget page) async {
    await tester.pumpRouted(<RouteBase>[
      GoRoute(path: '/', builder: (BuildContext _, GoRouterState _) => page),
      GoRoute(
        path: '/workflows/runs/:runId',
        builder: (BuildContext _, GoRouterState state) =>
            Text('run ${state.pathParameters['runId']}'),
      ),
    ], overrides: overrides());
    await tester.pumpAndSettle();
  }

  Future<void> choose(WidgetTester tester, String item) async {
    await tester.tap(find.byTooltip(l10n.workflowRunShareMenu));
    await tester.pumpAndSettle();
    await tester.tap(find.text(item).last);
    await tester.pumpAndSettle();
  }

  group('sharing a run — plan 33, B-25', () {
    testWidgets('S-136 · says what leaves before a byte, and nothing leaves when kept', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      await choose(tester, l10n.workflowRunShareReport);

      expect(find.text(l10n.workflowRunShareWarning), findsOneWidget);
      await tester.tap(find.text(l10n.workflowRunShareKeep));
      await tester.pumpAndSettle();
      expect(exports.asked, isEmpty);
    });

    testWidgets('S-130, S-133 · shares the package once confirmed, with no word after', (
      WidgetTester tester,
    ) async {
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      await choose(tester, l10n.workflowRunSharePackage);
      await tester.tap(find.text(l10n.workflowRunShareConfirm));
      await tester.pumpAndSettle();

      expect(exports.asked, <String>['bundle']);
      expect(find.text(l10n.workflowRunShareSaved), findsNothing);
      expect(find.text(l10n.workflowRunShareUnavailable), findsNothing);
    });

    testWidgets('S-132 · says when nothing on the phone takes the file', (
      WidgetTester tester,
    ) async {
      shared = const ShareFailed('none');
      saved = const SaveFailed('none');
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      await choose(tester, l10n.workflowRunShareReport);
      await tester.tap(find.text(l10n.workflowRunShareConfirm));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowRunShareUnavailable), findsOneWidget);
    });

    testWidgets('D-22 · says the file was saved where there is no sheet', (
      WidgetTester tester,
    ) async {
      shared = const ShareFailed('no share channel on this platform');
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      await choose(tester, l10n.workflowRunShareReport);
      await tester.tap(find.text(l10n.workflowRunShareConfirm));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowRunShareSaved), findsOneWidget);
    });

    testWidgets('S-135 · says a refusal of the server by its code', (WidgetTester tester) async {
      exports.refusal = const ServerFailure(
        code: 'INTERNAL_ERROR',
        messageKey: 'workflow.error.runExportUnrecorded',
        traceId: 't',
      );
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      await choose(tester, l10n.workflowRunShareReport);
      await tester.tap(find.text(l10n.workflowRunShareConfirm));
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowErrorRunExportUnrecorded), findsOneWidget);
    });
  });

  group('an imported run — plan 33, B-26', () {
    testWidgets(
      'S-137, S-138 · its mark, that it was in course, no control, and its open decision',
      (WidgetTester tester) async {
        repo.runById['run-1'] = aRun(
          imported: true,
          importOrigin: ImportOrigin(
            importedAt: DateTime.utc(2026, 12, 8, 10),
            fileName: 'run.zip',
          ),
          decisions: const <RunDecision>[RunDecision(id: 'd', title: 'Go?', answered: false)],
          steps: const <RunStep>[
            RunStep(
              seq: 1,
              step: 'review',
              status: StepStatus.succeeded,
              session: RunSession(title: 'Review', available: false),
            ),
          ],
        );
        await pump(tester, const WorkflowRunPage(runId: 'run-1'));

        expect(find.text(l10n.workflowRunImportedBadge), findsOneWidget);
        expect(find.text(l10n.workflowRunWasInCourse), findsOneWidget);
        expect(find.text(l10n.workflowControlPause), findsNothing);
        expect(find.text(l10n.workflowControlStop), findsNothing);
        await tester.dragUntilVisible(
          find.text(l10n.workflowRunOpenAtOrigin('Go?')),
          find.byType(ListView).first,
          const Offset(0, -200),
        );
        await tester.tap(find.textContaining('review').first);
        await tester.pumpAndSettle();
        expect(find.text(l10n.workflowRunConversationElsewhere), findsOneWidget);
      },
    );

    testWidgets('S-141 · the screen reader reads the mark whole', (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: ImportedRunBadge(summary: aRunSummary(imported: true))),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.bySemanticsLabel(
          RegExp('^${l10n.workflowRunImportedBadge}\\. ${l10n.workflowRunWasInCourse}'),
        ),
        findsOneWidget,
      );
      semantics.dispose();
    });

    testWidgets('a run that ran here has no mark', (WidgetTester tester) async {
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      expect(find.text(l10n.workflowRunImportedBadge), findsNothing);
    });
  });

  group('the notice of retention — plan 33, B-26', () {
    testWidgets('S-139 · says it leaves with the next run, and shares the package from it', (
      WidgetTester tester,
    ) async {
      repo.runById['run-1'] = aRun(retention: const RunRetention(withNextRun: true));
      await pump(tester, const WorkflowRunPage(runId: 'run-1'));

      expect(find.text(l10n.workflowRunRetentionNextRun), findsOneWidget);
      await tester.tap(find.text(l10n.workflowRunRetentionShare));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowRunShareWarning), findsOneWidget);
    });

    testWidgets('S-139 · says the days left', (WidgetTester tester) async {
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: RetentionNote(
              retention: RunRetention(leavesAt: DateTime.utc(2026, 12, 15, 12)),
              onSharePackage: () {},
              now: DateTime.utc(2026, 12, 8, 12),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.workflowRunRetentionDays(7)), findsOneWidget);
    });

    testWidgets('the strip of a share says how far it went, and stops', (
      WidgetTester tester,
    ) async {
      bool stopped = false;
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: RunShareStrip(fraction: 0.5, onStop: () => stopped = true)),
        ),
      );

      await tester.tap(find.byTooltip(l10n.workflowRunShareStop));

      expect(stopped, isTrue);
      expect(
        tester.widget<LinearProgressIndicator>(find.byType(LinearProgressIndicator)).value,
        0.5,
      );
    });
  });

  testWidgets('the list marks an imported run — S-137', (WidgetTester tester) async {
    await pump(tester, Scaffold(body: RunTile(run: aRunSummary(imported: true))));

    expect(find.text(l10n.workflowRunImportedBadge), findsOneWidget);
  });
}
