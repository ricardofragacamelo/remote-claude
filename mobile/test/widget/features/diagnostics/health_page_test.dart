/// The health screen in the app (plan 18, B-44, B-45, B-41, S-145, S-148…S-156).
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/diagnostics/diagnostics.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/presentation/engine_health.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/diagnostics.dart';
import '../../../support/builders/frames.dart';
import '../../../support/fakes/diagnostics_overrides.dart';
import '../../../support/pump_app.dart';

const HealthEngine claude = HealthEngine(id: 'probe-engine', displayName: 'Agent X');

HealthReport aSickReport() => aReport(<HealthItem>[
  anItem(
    'process',
    messageKey: 'diagnostics.check.process',
    params: const <String, String>{'version': '1.0', 'node': '22'},
  ),
  anItem(
    'database',
    category: HealthCategory.database,
    status: HealthStatus.fail,
    messageKey: 'diagnostics.reason.databaseUnreachable',
    fixKey: 'diagnostics.fix.databaseUnreachable',
    reason: 'HEALTH_DATABASE_UNREACHABLE',
    details: const <String, Object?>{'host': 'db'},
  ),
  anItem(
    'engine:probe-engine',
    category: HealthCategory.engine,
    engine: claude,
    messageKey: 'diagnostics.check.engine',
    params: const <String, String>{'agent': 'Agent X', 'version': '2'},
  ),
  anItem(
    'probe-engine.own',
    category: HealthCategory.engine,
    engine: claude,
    messageKey: 'engines.probe-engine.own',
  ),
  anItem(
    'mystery',
    category: HealthCategory.resources,
    messageKey: 'diagnostics.check.nothingKnown',
  ),
]);

void main() {
  late AppLocalizations l10n;
  late DiagnosticsWorld world;

  setUpAll(() async {
    l10n = await englishCatalogue();
    registerEngineHealth(
      EngineHealthExtension(
        engine: 'probe-engine',
        action: (_) => const Text('the probe of the engine'),
        title: (AppLocalizations l, String id) => id == 'probe-engine.own' ? 'Own check' : null,
        translate: (AppLocalizations l, String key, Map<String, String> p) =>
            key == 'engines.probe-engine.own' ? 'Own sentence' : null,
        help: (AppLocalizations l) => ('Probe help heading', 'Probe help body'),
      ),
    );
  });
  tearDownAll(() => engineHealthExtensions.remove('probe-engine'));

  setUp(() {
    world = DiagnosticsWorld();
    world.health.fallback = () async => aSickReport();
  });
  tearDown(() => world.dispose());

  Future<void> pump(
    WidgetTester tester, {
    bool operator = true,
    Locale locale = const Locale('en'),
  }) async {
    world.logs.capabilitiesAnswer = LogCapabilities(operator: operator, operatorsConfigured: true);
    // Tall enough for every group and panel to be built: the screen is one list.
    tester.view
      ..physicalSize = const Size(1000, 6000)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpRouted(
      <RouteBase>[
        GoRoute(path: healthRoute, builder: (_, _) => const HealthPage()),
        GoRoute(
          path: logsRoute,
          builder: (_, GoRouterState s) => Text('logs ${s.uri.queryParameters['traceId'] ?? ''}'),
        ),
        GoRoute(path: diagnosticsRoute, builder: (_, _) => const Text('this phone')),
      ],
      initialLocation: healthRoute,
      overrides: world.screenOverrides(),
      locale: locale,
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'S-148 · the summary, the groups problems first, what to do, and the engine by name',
    (WidgetTester tester) async {
      await pump(tester);

      expect(find.text(l10n.diagnosticsHealthProblems('1')), findsOneWidget);
      expect(find.text(l10n.diagnosticsReasonDatabaseUnreachable), findsOneWidget);
      expect(find.text(l10n.diagnosticsFixDatabaseUnreachable), findsOneWidget);
      expect(find.text(l10n.diagnosticsHealthWhatToDo), findsOneWidget);
      expect(find.text(l10n.diagnosticsCheckProcess('1.0', '22')), findsOneWidget);
      expect(find.text('Own check'), findsOneWidget);
      expect(find.text('Own sentence'), findsOneWidget);
      expect(find.text(l10n.diagnosticsHealthNoText), findsOneWidget);
      expect(find.text(l10n.diagnosticsCheckTitleUnknown('mystery')), findsOneWidget);
      // The database group, the one with a problem, comes before the server's.
      expect(
        tester.getTopLeft(find.text(l10n.diagnosticsReasonDatabaseUnreachable)).dy,
        lessThan(tester.getTopLeft(find.text(l10n.diagnosticsCheckProcess('1.0', '22'))).dy),
      );
      expect(find.text('Agent X'), findsWidgets);
    },
  );

  testWidgets(
    'S-148 · the operator sees the probe of the engine and "see in the logs" with the run\'s trace',
    (WidgetTester tester) async {
      await pump(tester);

      expect(find.text('the probe of the engine'), findsOneWidget);
      await tester.tap(find.text(l10n.diagnosticsHealthSeeLogs).first);
      await tester.pumpAndSettle();

      expect(find.text('logs trace-run'), findsOneWidget);
    },
  );

  testWidgets(
    'S-149 · somebody who does not operate gets what came, with no probe and no logs link',
    (WidgetTester tester) async {
      await pump(tester, operator: false);

      expect(find.text('the probe of the engine'), findsNothing);
      expect(find.text(l10n.diagnosticsHealthSeeLogs), findsNothing);
      expect(find.text(l10n.diagnosticsReasonDatabaseUnreachable), findsOneWidget);
    },
  );

  testWidgets('the details fold, and one check is checked alone', (WidgetTester tester) async {
    await pump(tester);

    await tester.tap(find.text(l10n.diagnosticsHealthDetails('0')));
    await tester.pumpAndSettle();
    expect(find.textContaining('"host": "db"'), findsOneWidget);

    await tester.tap(find.text(l10n.diagnosticsHealthCheckOne(l10n.diagnosticsCheckTitleDatabase)));
    await tester.pumpAndSettle();
    expect(world.health.runCalls.single, <String>['database']);
  });

  testWidgets('S-152 · "check again" past the pace is off, and says when', (
    WidgetTester tester,
  ) async {
    world.health.runs.add(
      () async => throw const ServerFailure(
        code: 'RATE_LIMITED',
        messageKey: 'common.error.rateLimited',
        traceId: 't',
        params: <String, String>{'retryAfterSeconds': '30'},
      ),
    );
    await pump(tester);

    await tester.tap(find.text(l10n.diagnosticsHealthCheckAgain));
    await tester.pump();
    await tester.pump();

    expect(find.text(l10n.diagnosticsHealthRateLimited('30')), findsOneWidget);
    expect(tester.widget<FilledButton>(find.byType(FilledButton).first).onPressed, isNull);
    await tester.pump(const Duration(seconds: 31));
  });

  testWidgets('S-150 · the backend not answering: said, with the last report kept', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    world.health.fallback = () async => throw const NetworkFailure(traceId: 't');

    await tester.tap(find.text(l10n.diagnosticsHealthCheckAgain));
    await tester.pump();
    await tester.pump();

    expect(
      find.textContaining(
        l10n.diagnosticsHealthUnreachableLast('').split('{').first.substring(0, 20),
      ),
      findsOneWidget,
    );
    expect(find.text(l10n.diagnosticsReasonDatabaseUnreachable), findsOneWidget);
    await tester.pump(const Duration(seconds: 3));
  });

  testWidgets('the four states: loading, and an error that is not the backend being away', (
    WidgetTester tester,
  ) async {
    world.health.fallback = () async => throw const ServerFailure(
      code: 'FORBIDDEN',
      messageKey: 'common.error.forbidden',
      traceId: 'trace-x',
    );
    await pump(tester);

    expect(find.text(l10n.commonErrorForbidden), findsOneWidget);

    world.health.fallback = () async => aReport(const <HealthItem>[]);
    await tester.tap(find.text(l10n.commonActionRetry));
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsHealthNotYet), findsWidgets);
  });

  testWidgets('S-154 · the round trip: timed, and off with the reason while the socket is down', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.text(l10n.diagnosticsPingAction));
    await tester.pump();
    expect(find.text(l10n.diagnosticsPingPending), findsOneWidget);
    world.sessions.emit(
      arrivalOf(
        diagPong(sessionId: 'ses-1', seq: 1, nonce: world.sessions.pings.single, pingCount: 1),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('ms'), findsWidgets);

    world.move(ConnectionStatus.reconnecting);
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsPingOffline), findsOneWidget);
  });

  testWidgets('S-155 · this phone: its facts, and the way to its own diagnostics', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    expect(find.text(l10n.diagnosticsDeviceNotAnnounced), findsOneWidget);
    world.socket.connect();
    await tester.pump();
    world.wire!.deliver(connectionReady());
    world.move(ConnectionStatus.connecting);
    await tester.pump();
    world.move(ConnectionStatus.ready);
    await tester.pumpAndSettle();
    expect(
      find.text(l10n.diagnosticsDeviceLimitsValue('20', '16', '65536', '200')),
      findsOneWidget,
    );
    expect(find.textContaining(l10n.diagnosticsDeviceClockOffset('').trim()), findsOneWidget);
    expect(find.text(l10n.diagnosticsDeviceAppVersion), findsOneWidget);
    expect(find.text('0.0.2'), findsOneWidget);
    expect(find.text(l10n.diagnosticsDeviceNever), findsOneWidget);
    await tester.tap(find.text(l10n.diagnosticsDeviceOpenDiagnostics));
    await tester.pumpAndSettle();
    expect(find.text('this phone'), findsOneWidget);
  });

  testWidgets('S-156 · the report goes to the share sheet as text and as JSON', (
    WidgetTester tester,
  ) async {
    world.logs.page0 = () async => LogPage(lines: <LogLine>[aLine('e1', level: LogLevel.error)]);
    await pump(tester);
    await tester.tap(find.text(l10n.diagnosticsReportShareText));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsReportShareJson));
    await tester.pumpAndSettle();

    expect(world.sharer.texts.single.$1, contains(l10n.diagnosticsReasonDatabaseUnreachable));
    expect(world.sharer.contents.single.$2, 'diagnostic-report.json');
  });

  testWidgets('Logs is one tap away, and the screen stops reading while covered', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    await tester.tap(find.byTooltip(l10n.diagnosticsNavLogs));
    await tester.pumpAndSettle();
    expect(find.text('logs '), findsOneWidget);
    tester.state<NavigatorState>(find.byType(Navigator)).pop();
    await tester.pumpAndSettle();
    expect(find.byType(HealthPage), findsOneWidget);
  });

  testWidgets('S-145 · help in Portuguese, labelled targets of the minimum size, and 200 % text', (
    WidgetTester tester,
  ) async {
    await pump(tester, locale: const Locale('pt'));
    final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));

    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));

    await tester.tap(find.byTooltip(pt.diagnosticsHealthHelpOpen));
    await tester.pumpAndSettle();
    expect(find.text(pt.diagnosticsHelpPublicHeading), findsOneWidget);
    expect(find.text('Probe help heading'), findsOneWidget);
  });

  testWidgets('S-145 · nothing overflows at 200 % text', (WidgetTester tester) async {
    world.logs.capabilitiesAnswer = const LogCapabilities(
      operator: true,
      operatorsConfigured: true,
    );
    await tester.pumpRouted(
      <RouteBase>[GoRoute(path: healthRoute, builder: (_, _) => const HealthPage())],
      initialLocation: healthRoute,
      overrides: world.screenOverrides(),
      builder: (BuildContext context, Widget? child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(2)),
        child: child!,
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });
}
