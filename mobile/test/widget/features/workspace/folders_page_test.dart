/// The folders home — plan 10, B-39 and B-40.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/features/device/device.dart';
import 'package:remote_claude/features/diagnostics/diagnostics.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/log_capabilities_controller.dart';
import 'package:remote_claude/features/session/session.dart';
import 'package:remote_claude/features/session/session_providers.dart';
import 'package:remote_claude/features/session/domain/repositories/live_session_repository.dart';
import 'package:remote_claude/features/workspace/data/datasources/workspace_api_data_source.dart';
import 'package:remote_claude/features/workspace/workspace.dart';
import 'package:remote_claude/features/workspace/workspace_providers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_workspace_api.dart';
import '../../../support/fakes/recording_writer.dart';
import '../../../support/fakes/stub_device_controller.dart';
import '../../../support/fakes/stub_push_controller.dart';
import '../../../support/pump_app.dart';

/// The live sessions of each folder, or a failure for the folders in [failing].
class StubLiveSessions implements LiveSessionRepository {
  StubLiveSessions(this.sessions, {this.failing = const <String>{}});

  final Map<String, List<LiveSessionSummary>> sessions;
  final Set<String> failing;

  @override
  Future<List<LiveSessionSummary>> list(String workspacePath) async {
    if (failing.contains(workspacePath)) {
      throw const NetworkFailure(traceId: 't');
    }
    return sessions[workspacePath] ?? const <LiveSessionSummary>[];
  }
}

LiveSessionSummary aLive(String id, {int pending = 0}) => LiveSessionSummary(
  sessionId: id,
  workspacePath: '/w/a',
  status: SessionStatus.running,
  model: 'opus',
  permissionMode: 'ask',
  startedAt: DateTime.utc(2026, 10, 4),
  openedFrom: SessionOrigin.web,
  pendingPermissions: pending,
);

Map<String, Object?> open(String path, {String state = 'available'}) => <String, Object?>{
  'path': path,
  'rootLabel': 'work',
  'state': state,
};

Map<String, Object?> recent(String path, {bool pinned = false, bool available = true}) =>
    <String, Object?>{
      'path': path,
      'lastOpenedAt': '2026-10-04T10:00:00Z',
      'pinned': pinned,
      'available': available,
    };

void main() {
  late AppLocalizations l10n;
  late FakeWorkspaceApi api;

  setUpAll(() async {
    l10n = await englishCatalogue();
  });

  /// A screen that names where a tap went.
  GoRoute marker(String path, String said) => GoRoute(
    path: path,
    builder: (BuildContext context, GoRouterState state) =>
        Scaffold(body: Text('$said ${state.uri.queryParameters.values.join()}')),
  );

  Future<void> pumpHome(
    WidgetTester tester, {
    List<Map<String, Object?>> opened = const <Map<String, Object?>>[],
    List<Map<String, Object?>> recents = const <Map<String, Object?>>[],
    StubLiveSessions? live,
    Failure? failure,
    List<Override> extra = const <Override>[],
  }) async {
    api = FakeWorkspaceApi(
      answers: <String, Object?>{
        'openFolders': <String, Object?>{'folders': opened},
        'recent': <String, Object?>{'folders': recents},
        'openFolder': open('/w/b'),
      },
    )..failure = failure;

    await tester.pumpRouted(
      <RouteBase>[
        GoRoute(
          path: sessionRoute,
          builder: (BuildContext context, GoRouterState state) => const FoldersPage(),
        ),
        marker(folderRoute, 'folder'),
        marker(workspacesRoute, 'picker'),
        marker(rulesRoute, 'the rules'),
        // The email of the person and the webhooks (plan 37, B-17).
        marker(mailRoute, 'the mail'),
        marker(connectionRoute, 'the address'),
        // "Logs and diagnostics" opens the health (plan 18, D-08).
        marker(healthRoute, 'the health'),
      ],
      overrides: <Override>[
        ...extra,
        workspaceApiDataSourceProvider.overrideWithValue(api as WorkspaceApiDataSource),
        liveSessionRepositoryProvider.overrideWithValue(
          (live ?? StubLiveSessions(const <String, List<LiveSessionSummary>>{}))
              as LiveSessionRepository,
        ),
        deviceControllerAnswering(AsyncValue<RegisteredDevice?>.data(aRegisteredDevice())),
        pushControllerAnswering(AsyncValue<PushReach>.data(aReach())),
        appLoggerProvider.overrideWithValue(
          AppLogger(
            context: const LogContext(appVersion: '0.0.1', platform: 'android'),
            writer: RecordingWriter().writer,
          ),
        ),
      ],
    );
    await tester.pumpAndSettle();
  }

  Future<void> openMenu(WidgetTester tester) async {
    await tester.tap(find.byTooltip(l10n.appMenuOpen));
    await tester.pumpAndSettle();
  }

  group('the menu — plan 30, B-02', () {
    testWidgets('S-08 · the bar has no action; the menu has the five, in order', (
      WidgetTester tester,
    ) async {
      await pumpHome(tester);

      final Finder bar = find.byType(AppBar);
      expect(find.descendant(of: bar, matching: find.byType(IconButton)), findsOneWidget);
      expect(find.byTooltip(l10n.appMenuOpen), findsOneWidget);
      expect(find.byTooltip(l10n.foldersHelpOpen), findsNothing);
      expect(find.byTooltip(l10n.commonActionSignOut), findsNothing);

      await openMenu(tester);
      final List<String> order = <String>[
        l10n.foldersHelpOpen,
        l10n.rulesOpen,
        l10n.mailScreenTitle,
        l10n.connectionTitle,
        l10n.diagnosticsNavLabel,
        l10n.commonActionSignOut,
      ];
      final List<double> tops = <double>[
        for (final String label in order)
          tester
              .getTopLeft(find.descendant(of: find.byType(Drawer), matching: find.text(label)))
              .dy,
      ];
      expect(tops, orderedEquals(<double>[...tops]..sort()));
    });

    testWidgets('S-09 · sign out ends the session of this device, and closes the menu', (
      WidgetTester tester,
    ) async {
      final _CountingAuth auth = _CountingAuth();
      await pumpHome(tester, extra: <Override>[authControllerProvider.overrideWith(() => auth)]);

      await openMenu(tester);
      await tester.tap(find.text(l10n.commonActionSignOut));
      await tester.pumpAndSettle();

      expect(auth.signOuts, 1);
      expect(find.byType(Drawer), findsNothing);
    });

    testWidgets('S-10 · with the backend level raised, the ☰ is lit and says why', (
      WidgetTester tester,
    ) async {
      await pumpHome(tester, extra: <Override>[backendLevelRaisedProvider.overrideWithValue(true)]);

      expect(find.byTooltip(l10n.diagnosticsStatusBadgeBackend), findsOneWidget);
      expect(find.byTooltip(l10n.appMenuOpen), findsNothing);
      await tester.tap(find.byTooltip(l10n.diagnosticsStatusBadgeBackend));
      await tester.pumpAndSettle();
      expect(
        find.descendant(of: find.byType(Drawer), matching: find.byType(DiagnosticsEntryIcon)),
        findsOneWidget,
      );
      expect(
        tester
            .widget<Badge>(
              find.descendant(of: find.byType(DiagnosticsEntryIcon), matching: find.byType(Badge)),
            )
            .isLabelVisible,
        isTrue,
      );
    });

    testWidgets('S-10 · with the level as configured, the ☰ is not lit', (
      WidgetTester tester,
    ) async {
      await pumpHome(
        tester,
        extra: <Override>[backendLevelRaisedProvider.overrideWithValue(false)],
      );

      expect(
        tester
            .widget<Badge>(find.descendant(of: find.byType(AppBar), matching: find.byType(Badge)))
            .isLabelVisible,
        isFalse,
      );
    });
  });

  // S-147
  testWidgets('S-147 · the open folders first, then the recent ones that are not open', (
    WidgetTester tester,
  ) async {
    await pumpHome(
      tester,
      opened: <Map<String, Object?>>[open('/w/a')],
      recents: <Map<String, Object?>>[recent('/w/a'), recent('/w/c', pinned: true)],
    );

    expect(find.text(l10n.foldersOpenSection), findsOneWidget);
    expect(find.text('a'), findsOneWidget);
    expect(find.text('c'), findsOneWidget);
    expect(find.byIcon(Icons.push_pin), findsOneWidget);
    // What this installation may do is above the lists, not hidden behind them.
    expect(find.byType(DeviceStatusBanner), findsOneWidget);
    expect(find.byType(PushReachBanner), findsOneWidget);
  });

  testWidgets('S-147 · with nothing open and nothing recent, it says what to do', (
    WidgetTester tester,
  ) async {
    await pumpHome(tester);

    expect(find.text(l10n.foldersNoneOpenTitle), findsOneWidget);
    expect(find.text(l10n.foldersNoRecent), findsOneWidget);
    expect(find.text(l10n.foldersOpenAnother), findsOneWidget);
  });

  // S-151
  testWidgets('S-151 · each open folder says what runs in it; a failed count is "—" alone', (
    WidgetTester tester,
  ) async {
    await pumpHome(
      tester,
      opened: <Map<String, Object?>>[open('/w/a'), open('/w/x')],
      live: StubLiveSessions(
        <String, List<LiveSessionSummary>>{
          '/w/a': <LiveSessionSummary>[aLive('s-1', pending: 2), aLive('s-2')],
        },
        failing: <String>{'/w/x'},
      ),
    );

    expect(find.text('${l10n.foldersSessions(2)} · ${l10n.foldersPending(2)}'), findsOneWidget);
    expect(find.text('—'), findsOneWidget);
    expect(find.byTooltip(l10n.foldersLoadFailed), findsOneWidget);
  });

  // S-148
  testWidgets('S-148 · a folder gone or out of the roots says why, and does not open', (
    WidgetTester tester,
  ) async {
    await pumpHome(
      tester,
      opened: <Map<String, Object?>>[
        open('/w/gone', state: 'missing'),
        open('/x/out', state: 'notAllowed'),
      ],
    );

    expect(find.text(l10n.foldersMissing), findsOneWidget);
    expect(find.text(l10n.foldersNotAllowed), findsOneWidget);

    await tester.tap(find.text('gone'));
    await tester.pumpAndSettle();
    expect(find.text('folder /w/gone'), findsNothing);
  });

  testWidgets('a tap on an open folder goes to it', (WidgetTester tester) async {
    await pumpHome(tester, opened: <Map<String, Object?>>[open('/w/a')]);

    await tester.tap(find.text('a'));
    await tester.pumpAndSettle();

    expect(find.text('folder /w/a'), findsOneWidget);
  });

  // S-149
  testWidgets('S-149 · closing a folder says that no session was ended', (
    WidgetTester tester,
  ) async {
    await pumpHome(tester, opened: <Map<String, Object?>>[open('/w/a')]);

    await tester.tap(find.byTooltip(l10n.foldersActions('a')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.foldersClose));
    await tester.pumpAndSettle();

    expect(api.asked, contains('closeFolder:/w/a'));
    expect(find.text(l10n.foldersClosed), findsOneWidget);
  });

  testWidgets('S-149 · a tap on a recent folder opens it — a tab here and in the browser', (
    WidgetTester tester,
  ) async {
    await pumpHome(tester, recents: <Map<String, Object?>>[recent('/w/b')]);

    await tester.tap(find.text('b'));
    await tester.pumpAndSettle();

    expect(api.asked, contains('openFolder:/w/b'));
    expect(find.text('folder /w/b'), findsOneWidget);
  });

  testWidgets('a recent folder is pinned and forgotten from its menu', (WidgetTester tester) async {
    await pumpHome(tester, recents: <Map<String, Object?>>[recent('/w/b')]);

    await tester.tap(find.byTooltip(l10n.foldersActions('b')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.foldersPin));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip(l10n.foldersActions('b')));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.foldersForget));
    await tester.pumpAndSettle();

    expect(api.asked, containsAll(<String>['pinRecent:/w/b=true', 'forgetRecent:/w/b']));
  });

  testWidgets('S-143 · a refused opening says why', (WidgetTester tester) async {
    await pumpHome(tester, recents: <Map<String, Object?>>[recent('/w/b')]);
    api.failure = const ServerFailure(
      code: 'OPEN_FOLDERS_LIMIT_REACHED',
      messageKey: 'workspace.error.openFoldersLimitReached',
      traceId: 't',
      params: <String, String>{'limit': '8'},
    );

    await tester.tap(find.text('b'));
    await tester.pumpAndSettle();

    expect(find.text(l10n.foldersLimitReached('8')), findsOneWidget);
  });

  // S-150
  testWidgets('S-150 · a failure is said with a way out, and the help is one tap away', (
    WidgetTester tester,
  ) async {
    await pumpHome(tester, failure: const NetworkFailure(traceId: 'trace-5'));

    expect(find.textContaining('trace-5'), findsOneWidget);
    expect(find.text(l10n.commonActionRetry), findsOneWidget);

    await openMenu(tester);
    await tester.tap(find.text(l10n.foldersHelpOpen));
    await tester.pumpAndSettle();
    expect(find.text(l10n.foldersHelpBody(l10n.engineNameFallback)), findsOneWidget);
  });

  // D-04 of plan 03 and S-108 of plan 10, moved here with the actions — into the menu (plan 30).
  testWidgets(
    'S-09 · the rules, the address and the logs and diagnostics are in the menu; so is the picker',
    (WidgetTester tester) async {
      await pumpHome(tester);

      for (final (String label, String said) in <(String, String)>[
        (l10n.rulesOpen, 'the rules'),
        (l10n.mailScreenTitle, 'the mail'),
        (l10n.connectionTitle, 'the address'),
        (l10n.diagnosticsNavLabel, 'the health'),
      ]) {
        await openMenu(tester);
        await tester.tap(find.text(label));
        await tester.pumpAndSettle();
        expect(find.textContaining(said), findsOneWidget);
        GoRouter.of(tester.element(find.textContaining(said))).pop();
        await tester.pumpAndSettle();
      }

      await tester.tap(find.text(l10n.foldersOpenAnother));
      await tester.pumpAndSettle();
      expect(find.textContaining('picker'), findsOneWidget);
    },
  );

  // S-150 · at 200 % on a small phone the home keeps its targets, labels and contrast.
  testWidgets('S-150 · the home meets the guidelines at 200 % on 360×640', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    tester.view
      ..physicalSize = const Size(360, 640)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    await pumpHome(
      tester,
      opened: <Map<String, Object?>>[open('/w/a')],
      recents: <Map<String, Object?>>[recent('/w/b')],
    );

    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
    await expectLater(tester, meetsGuideline(textContrastGuideline));
    expect(tester.takeException(), isNull);
    semantics.dispose();
  });
}

/// Counts the sign-outs, signed in as nobody in particular.
class _CountingAuth extends AuthController {
  int signOuts = 0;

  @override
  Future<AuthSession?> build() async => null;

  @override
  Future<void> signOut() async => signOuts += 1;
}
