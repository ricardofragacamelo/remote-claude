/// The common error state copies its trace, and opens its lines for an operator (plan 18, B-40,
/// S-142, D-54).
library;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/widgets/error_view.dart';
import 'package:remote_claude/core/widgets/trace_link.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/pump_app.dart';

void main() {
  late AppLocalizations l10n;
  late List<MethodCall> platform;

  setUpAll(() async => l10n = await englishCatalogue());

  setUp(() {
    platform = <MethodCall>[];
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (MethodCall call) async {
        platform.add(call);
        return null;
      },
    );
    addTearDown(
      () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null),
    );
  });

  Future<void> pump(WidgetTester tester, {TraceDestination? destination, Failure? failure}) =>
      tester.pumpRouted(<RouteBase>[
        GoRoute(
          path: '/',
          builder: (_, _) => Scaffold(
            body: TraceLinkScope(
              destination: destination,
              child: ErrorView(failure: failure ?? const NetworkFailure(traceId: 'trace-7')),
            ),
          ),
        ),
        GoRoute(
          path: '/lines',
          builder: (_, GoRouterState s) => Text('lines of ${s.uri.queryParameters['t']}'),
        ),
      ]);

  testWidgets('anybody copies the trace; nobody without the way sees "see in the logs"', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    await tester.tap(find.text(l10n.commonErrorCopyTrace));
    await tester.pumpAndSettle();

    expect(
      platform.where((MethodCall c) => c.method == 'Clipboard.setData').single.arguments,
      <String, Object?>{'text': 'trace-7'},
    );
    expect(find.text(l10n.commonErrorTraceCopied), findsOneWidget);
    expect(find.text(l10n.commonErrorSeeInLogs), findsNothing);
  });

  testWidgets('an operator opens the lines of the trace', (WidgetTester tester) async {
    await pump(tester, destination: (String trace) => '/lines?t=$trace');

    await tester.tap(find.text(l10n.commonErrorSeeInLogs));
    await tester.pumpAndSettle();

    expect(find.text('lines of trace-7'), findsOneWidget);
  });

  testWidgets('a failure with no trace offers neither', (WidgetTester tester) async {
    await pump(
      tester,
      destination: (String t) => '/lines',
      failure: const UnexpectedFailure(traceId: unknownTraceId),
    );

    expect(find.text(l10n.commonErrorCopyTrace), findsNothing);
    expect(find.text(l10n.commonErrorSeeInLogs), findsNothing);
  });

  test('the scope notifies only when the way appears or goes', () {
    String a(String t) => t;
    const Widget child = SizedBox();
    final TraceLinkScope withWay = TraceLinkScope(destination: a, child: child);

    expect(withWay.updateShouldNotify(TraceLinkScope(destination: a, child: child)), isFalse);
    expect(
      withWay.updateShouldNotify(const TraceLinkScope(destination: null, child: child)),
      isTrue,
    );
  });
}
