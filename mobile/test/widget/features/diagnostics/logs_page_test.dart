/// The logs screen and the chain of a trace in the app (plan 18, B-38…B-41, S-136…S-146).
library;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/app/router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/diagnostics.dart';
import '../../../support/fakes/diagnostics_overrides.dart';
import '../../../support/pump_app.dart';

const Failure followLimit = ServerFailure(
  code: 'DIAG_LOG_FOLLOW_LIMIT',
  messageKey: 'diagnostics.error.followLimit',
  traceId: 't',
  params: <String, String>{'limit': '2'},
);

void main() {
  late AppLocalizations l10n;
  late DiagnosticsWorld world;

  setUpAll(() async => l10n = await englishCatalogue());

  setUp(() {
    // The clipboard is the platform's: a test answers it.
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (MethodCall call) async => null,
    );
    addTearDown(
      () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null),
    );
    world = DiagnosticsWorld();
    world.logs
      ..capabilitiesAnswer = LogCapabilities(
        operator: true,
        operatorsConfigured: true,
        buffer: LogBuffer(enabled: true, startedAt: DateTime.utc(2026, 11, 28, 9), evicted: 7),
      )
      ..levelAnswer = const BackendLevel(current: LogLevel.info, configured: LogLevel.info)
      ..page0 = () async => LogPage(
        lines: <LogLine>[
          aLine(
            'e1.1',
            module: 'session',
            op: 'ws.inbound',
            msg: 'frame received',
            traceId: 'tr-1',
            redacted: 2,
          ),
          aLine('e1.2', level: LogLevel.error, msg: 'boom', truncated: true, unparsed: true),
        ],
        prevCursor: 'e1.1',
        lastCursor: 'e1.2',
      );
  });
  tearDown(() => world.dispose());

  Future<void> pump(
    WidgetTester tester, {
    String location = logsRoute,
    Locale locale = const Locale('en'),
  }) async {
    tester.view
      ..physicalSize = const Size(1000, 3000)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpRouted(
      <RouteBase>[
        GoRoute(path: '/', builder: (_, _) => const Text('home')),
        ...diagnosticsPageRoutes(),
      ],
      initialLocation: location,
      overrides: world.screenOverrides(),
      locale: locale,
    );
    await tester.pumpAndSettle();
  }

  testWidgets('S-137 · somebody who does not operate is told why, and nothing is asked', (
    WidgetTester tester,
  ) async {
    world.logs.capabilitiesAnswer = const LogCapabilities(
      operator: false,
      operatorsConfigured: true,
    );
    await pump(tester);

    expect(find.text(l10n.diagnosticsLogsNotOperatorTitle), findsOneWidget);
    expect(find.text(l10n.diagnosticsLogsNotOperatorAsk), findsOneWidget);
    expect(world.logs.pageReads, isEmpty);
    expect(world.follows.follows, isEmpty);
  });

  testWidgets('S-137 · with nobody declared, it says how to declare one', (
    WidgetTester tester,
  ) async {
    world.logs.capabilitiesAnswer = const LogCapabilities(
      operator: false,
      operatorsConfigured: false,
    );
    await pump(tester);

    expect(find.text(l10n.diagnosticsLogsNoOperatorDeclared), findsOneWidget);
  });

  testWidgets('capabilities that did not come are the error state, with "try again"', (
    WidgetTester tester,
  ) async {
    world.logs.capabilitiesFailure = const NetworkFailure(traceId: 'trace-c');
    await pump(tester);
    expect(find.text(l10n.commonErrorOffline), findsOneWidget);

    world.logs.capabilitiesFailure = null;
    await tester.tap(find.text(l10n.commonActionRetry));
    await tester.pumpAndSettle();
    expect(find.text('boom'), findsOneWidget);
  });

  testWidgets('S-136 · each line, its marks, and the JSON opened with copies', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    expect(find.text('frame received'), findsOneWidget);
    expect(find.text('ws.inbound'), findsOneWidget);
    expect(find.text('error'), findsOneWidget);
    expect(find.text(l10n.diagnosticsLogsMarkRedacted), findsOneWidget);
    expect(find.text(l10n.diagnosticsLogsMarkTruncated), findsOneWidget);
    expect(find.text(l10n.diagnosticsLogsMarkUnparsed), findsOneWidget);
    expect(find.textContaining(l10n.diagnosticsLogsEvicted('7')), findsOneWidget);

    await tester.tap(find.text('frame received'));
    await tester.pumpAndSettle();
    expect(find.text('msg: frame received'), findsOneWidget);
    await tester.tap(find.byTooltip(l10n.diagnosticsLogsCopyValue('msg')));
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsLogsCopied), findsOneWidget);
    await tester.tap(find.text('fields'));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsMenuCopyLine));
    await tester.pumpAndSettle();
  });

  testWidgets('S-142 · a line\'s trace opens its chain, and the chain filters the list', (
    WidgetTester tester,
  ) async {
    world.logs.traceAnswer = () async => LogTrace(
      traceId: 'tr-1',
      lines: <LogLine>[
        aLine('e1.1', op: 'http.request'),
        aLine('e1.3', op: 'engine.input', level: LogLevel.fatal),
      ],
      pairs: const <TracePair>[
        TracePair(op: 'http.request', startCursor: 'e1.1', pending: true),
        TracePair(op: 'engine.input', startCursor: 'e1.3', durationMs: 9, pending: false),
      ],
    );
    await pump(tester);

    await tester.tap(find.text('frame received'));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsMenuOpenTrace));
    await tester.pumpAndSettle();

    expect(find.text(l10n.diagnosticsTraceTitle), findsOneWidget);
    expect(find.text(l10n.diagnosticsTracePending), findsOneWidget);
    expect(find.text(l10n.diagnosticsLogsDuration('9')), findsOneWidget);
    expect(find.text(l10n.diagnosticsTraceLayerEdge), findsOneWidget);

    await tester.tap(find.byTooltip(l10n.diagnosticsTraceFilter));
    await tester.pumpAndSettle();
    expect(world.logs.pageReads.last.$1, const LogFilter(traceId: 'tr-1'));
  });

  testWidgets('S-142 · a trace the buffer no longer holds is said', (WidgetTester tester) async {
    await pump(tester, location: logsTraceRouteFor('gone'));

    expect(find.text(l10n.diagnosticsTraceEmpty), findsOneWidget);
  });

  testWidgets('S-138 · the empty view and the buffer switched off', (WidgetTester tester) async {
    world.logs.page0 = () async => const LogPage(lines: <LogLine>[]);
    await pump(tester, location: logsRouteForTrace('t-9'));
    expect(find.text(l10n.diagnosticsLogsEmptyTitle), findsOneWidget);
    expect(world.logs.pageReads.single.$1.traceId, 't-9');

    world.logs.page0 = () async => const LogPage(lines: <LogLine>[], disabled: true);
    await tester.tap(find.byTooltip(l10n.diagnosticsLogsFilters));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsClearFilters));
    await tester.tap(find.text(l10n.diagnosticsLogsApplyFilters));
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsLogsDisabledTitle), findsOneWidget);
  });

  testWidgets('S-138 · a first page that failed offers to read again', (WidgetTester tester) async {
    world.logs.page0 = () async => throw const NetworkFailure(traceId: 't');
    await pump(tester);
    expect(find.text(l10n.commonErrorOffline), findsOneWidget);

    world.logs.page0 = () async => aPage(<String>['e2.1']);
    await tester.tap(find.text(l10n.commonActionRetry));
    await tester.pumpAndSettle();
    expect(find.text(l10n.commonErrorOffline), findsNothing);
  });

  testWidgets('S-139 · the filters: level, module and operation by facets, terms and chips', (
    WidgetTester tester,
  ) async {
    world.logs.facetsAnswer = () async => const LogFacets(
      modules: <LogFacet>[LogFacet('session', 4)],
      ops: <LogFacet>[LogFacet('engine.input', 2)],
      levels: <LogFacet>[LogFacet('warn', 3)],
    );
    await pump(
      tester,
      location: '$logsRoute?traceId=t-1&sessionId=s-1&userId=u-1&levels=error,nope&level=loud',
    );

    await tester.tap(find.byTooltip(l10n.diagnosticsLogsFilters));
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsLogsChipTrace('t-1')), findsOneWidget);
    await tester.tap(find.byTooltip(l10n.diagnosticsLogsRemoveChip('s-1')));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilterChip, 'warn'));
    await tester.tap(find.text(l10n.diagnosticsLogsPeriodLastHour));
    await tester.enterText(find.byType(TextField), 'timeout !ping');
    await tester.tap(find.text(l10n.diagnosticsLogsAllModules));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsFacetOption('session', '4')).last);
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsAllOps));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsEngineOps(l10n.engineNameFallback)).last);
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsAnyLevel));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsFacetOption('warn', '3')).last);
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.diagnosticsLogsApplyFilters));
    await tester.pumpAndSettle();

    final LogFilter applied = world.logs.pageReads.last.$1;
    expect(applied.traceId, 't-1');
    expect(applied.sessionId, isNull);
    expect(applied.userId, 'u-1');
    expect(applied.levels, <LogLevel>[LogLevel.error, LogLevel.warn]);
    expect(applied.level, LogLevel.warn);
    expect(applied.module, 'session');
    expect(applied.op, 'engine.');
    expect(applied.q, 'timeout !ping');
    expect(applied.from, isNotNull);
    expect(world.logs.facetReads.first.module, isNull);
  });

  testWidgets('S-140 · following: the bar, the lines at the end, older lines at the head', (
    WidgetTester tester,
  ) async {
    world.logs.olderAnswer = () async => aPage(<String>['e0.9']);
    await pump(tester);

    await tester.tap(find.byTooltip(l10n.diagnosticsLogsFollow));
    await tester.pump();
    expect(find.text(l10n.diagnosticsLogsTailStarting), findsOneWidget);
    world.follows.ack('l_1');
    await tester.pump();
    expect(find.text(l10n.diagnosticsLogsTailLive), findsOneWidget);
    world.follows.emit(
      LogBatchArrived(
        followId: 'l_1',
        seq: 1,
        lines: <LogLine>[aLine('e1.3', msg: 'fresh line')],
        lastCursor: 'e1.3',
        gap: 2,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('fresh line'), findsOneWidget);
    expect(find.textContaining('2'), findsWidgets);

    await tester.tap(find.text(l10n.diagnosticsLogsOlder));
    await tester.pumpAndSettle();
    expect(world.logs.pageReads.last.$2, 'e1.1');

    await tester.tap(find.byTooltip(l10n.diagnosticsLogsFollowOff));
    await tester.pump();
    expect(world.follows.unfollows, <String>['l_1']);
  });

  testWidgets('S-140 · scrolled up while following: "N new lines" brings the end back', (
    WidgetTester tester,
  ) async {
    world.logs.page0 = () async => aPage(<String>[for (int i = 0; i < 80; i += 1) 'e$i']);
    tester.view
      ..physicalSize = const Size(800, 900)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpRouted(
      <RouteBase>[...diagnosticsPageRoutes()],
      initialLocation: logsRoute,
      overrides: world.screenOverrides(),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip(l10n.diagnosticsLogsFollow));
    world.follows.ack('l_1');
    await tester.pump();

    await tester.drag(find.byType(ListView), const Offset(0, -20000));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView), const Offset(0, 400));
    await tester.pumpAndSettle();
    world.follows.emit(
      LogBatchArrived(
        followId: 'l_1',
        seq: 1,
        lines: <LogLine>[aLine('n1'), aLine('n2')],
        lastCursor: 'n2',
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text(l10n.diagnosticsLogsNewLines('2')), findsOneWidget);
    await tester.tap(find.text(l10n.diagnosticsLogsNewLines('2')));
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsLogsNewLines('2')), findsNothing);
  });

  testWidgets('S-141 · a refused follow says the ceiling, and "try again" asks once more', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    await tester.tap(find.byTooltip(l10n.diagnosticsLogsFollow));
    world.follows.emit(
      LogFollowRefused(commandId: world.follows.lastCommand, failure: followLimit),
    );
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsErrorFollowLimit('2')), findsOneWidget);

    await tester.tap(find.text(l10n.commonActionRetry));
    await tester.pump();
    expect(world.follows.follows, hasLength(2));
  });

  testWidgets('S-141 · past the ceiling of the view, the bar says what left', (
    WidgetTester tester,
  ) async {
    world.logs.page0 = () async => aPage(<String>[for (int i = 0; i < 5001; i += 1) 'c$i']);
    await pump(tester);

    expect(find.textContaining(l10n.diagnosticsLogsTrimmed('1')), findsOneWidget);
  });

  testWidgets('S-146 · the socket goes while following: the bar says it comes back by itself', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    await tester.tap(find.byTooltip(l10n.diagnosticsLogsFollow));
    world.follows.ack('l_1');
    await tester.pump();

    world.move(ConnectionStatus.reconnecting);
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsLogsTailInterrupted), findsOneWidget);

    world.move(ConnectionStatus.ready);
    await tester.pumpAndSettle();
    expect(world.follows.follows.last.$3, 'e1.2');
  });

  testWidgets('S-143 · the level: raised with since when and by whom, and back to configured', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    expect(find.text(l10n.diagnosticsLogsLevelNow('info', 'info')), findsOneWidget);

    await tester.tap(find.byTooltip(l10n.diagnosticsLogsSetLevel));
    await tester.pumpAndSettle();
    await tester.tap(find.text('debug').last);
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsStatusBackendLevel('debug')), findsOneWidget);
    expect(find.text(l10n.diagnosticsLogsLevelNoDeadline), findsOneWidget);
    expect(find.textContaining('op-1'), findsOneWidget);

    await tester.tap(find.text(l10n.diagnosticsLogsRevertLevel('info')));
    await tester.pumpAndSettle();
    expect(world.logs.levelChanges, <LogLevel?>[LogLevel.debug, null]);
    expect(find.text(l10n.diagnosticsLogsLevelNoDeadline), findsNothing);

    world.logs.failure = const ServerFailure(
      code: 'FORBIDDEN',
      messageKey: 'common.error.forbidden',
      traceId: 't',
    );
    await tester.tap(find.byTooltip(l10n.diagnosticsLogsSetLevel));
    await tester.pumpAndSettle();
    await tester.tap(find.text('trace').last);
    await tester.pumpAndSettle();
    expect(find.text(l10n.commonErrorForbidden), findsOneWidget);
  });

  testWidgets('S-144 · export goes to the share sheet; a trail that is down is said', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    await tester.tap(find.byTooltip(l10n.diagnosticsLogsExport));
    await tester.pumpAndSettle();
    expect(world.sharer.files.single.$3, 'application/x-ndjson');

    world.sharer.outcome = const ShareFailed('no sheet');
    await tester.tap(find.byTooltip(l10n.diagnosticsLogsExport));
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsShareFailed), findsOneWidget);

    world.logs.failure = const ServerFailure(
      code: 'SERVICE_UNAVAILABLE',
      messageKey: 'diagnostics.error.trailUnavailable',
      traceId: 't',
    );
    await tester.tap(find.byTooltip(l10n.diagnosticsLogsExport));
    await tester.pumpAndSettle();
    expect(find.text(l10n.diagnosticsErrorTrailUnavailable), findsOneWidget);
  });

  testWidgets('S-145 · help in Portuguese, and labelled targets of the minimum size', (
    WidgetTester tester,
  ) async {
    await pump(tester, locale: const Locale('pt'));
    final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));

    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));

    await tester.tap(find.byTooltip(pt.diagnosticsLogsHelpOpen));
    await tester.pumpAndSettle();
    expect(find.text(pt.diagnosticsLogsHelpDeviceHeading), findsOneWidget);
    expect(find.text(pt.diagnosticsLogsHelpExportBody), findsOneWidget);
  });
}
