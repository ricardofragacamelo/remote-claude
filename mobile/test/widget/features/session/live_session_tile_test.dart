/// A live session a workflow opened says which, on its tile, with the way to the run (plan 32, S-218).
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/features/session/domain/entities/conversation.dart';
import 'package:remote_claude/features/session/domain/entities/live_session_summary.dart';
import 'package:remote_claude/features/session/presentation/widgets/live_session_tile.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_workflow_feed.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/pump_app.dart';

LiveSessionSummary _live({String? workflowRunId, bool assistant = false}) => LiveSessionSummary(
  sessionId: 's-1',
  workspacePath: '/w',
  status: SessionStatus.running,
  model: 'opus',
  permissionMode: 'ask',
  startedAt: DateTime.utc(2026, 12, 7, 9),
  openedFrom: SessionOrigin.web,
  pendingPermissions: 0,
  workflowRunId: workflowRunId,
  assistant: assistant,
);

void main() {
  late AppLocalizations l10n;

  setUpAll(() async => l10n = await englishCatalogue());

  Future<void> pump(WidgetTester tester, LiveSessionSummary session) async {
    await tester.pumpRouted(
      <RouteBase>[
        GoRoute(
          path: '/',
          builder: (BuildContext _, GoRouterState _) => Scaffold(
            body: LiveSessionTile(session: session, folder: '/w', onTap: () {}),
          ),
        ),
        GoRoute(
          path: '/workflows/runs/:runId',
          builder: (BuildContext _, GoRouterState state) =>
              Text('run ${state.pathParameters['runId']}'),
        ),
      ],
      overrides: <Override>[
        workflowRepositoryProvider.overrideWithValue(FakeWorkflowRepository()),
        workflowWsDataSourceProvider.overrideWithValue(FakeWorkflowFeed()),
      ],
    );
    await tester.pumpAndSettle();
  }

  testWidgets('S-218 · opened by a workflow, the tile names it and opens its run', (
    WidgetTester tester,
  ) async {
    await pump(tester, _live(workflowRunId: 'run-1'));
    expect(find.text(l10n.workflowBadgeOpened('nightly')), findsOneWidget);

    await tester.tap(find.text(l10n.workflowBadgeOpened('nightly')));
    await tester.pumpAndSettle();
    expect(find.text('run run-1'), findsOneWidget);
  });

  testWidgets('plan 38 · S-82 · opened by the workflow assistant, the tile says so', (
    WidgetTester tester,
  ) async {
    await pump(tester, _live(assistant: true));
    expect(find.text(l10n.folderSessionAssistant), findsOneWidget);
    expect(find.text(l10n.workflowBadgeUnnamed), findsNothing);
  });

  testWidgets('opened by a person, the tile has no badge', (WidgetTester tester) async {
    await pump(tester, _live());
    expect(find.text(l10n.workflowBadgeUnnamed), findsNothing);
    expect(find.textContaining('nightly'), findsNothing);
  });
}
