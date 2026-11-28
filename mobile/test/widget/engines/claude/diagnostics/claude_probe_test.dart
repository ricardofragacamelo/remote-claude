/// Claude's part of the health screen in the app (plan 18, B-45, S-153): the probe, its cost said
/// before the tap, the refusal of a second one explained, and the sentences of its own keys.
library;

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/network/api_client_provider.dart';
import 'package:remote_claude/engines/claude/diagnostics/claude_health.dart';
import 'package:remote_claude/engines/claude/diagnostics/probe.dart';
import 'package:remote_claude/engines/claude/diagnostics/probe_action.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../../support/fakes/http_client.dart';
import '../../../../support/pump_app.dart';

void main() {
  late AppLocalizations l10n;
  late ScriptedHttp http;

  setUpAll(() async => l10n = await englishCatalogue());
  setUp(() => http = ScriptedHttp());
  tearDown(() => http.dispose());

  List<Override> overrides() => <Override>[apiClientProvider.overrideWithValue(http.client)];

  String outcome({String result = 'ok', String? cost = '0.0123'}) => jsonEncode(<String, Object?>{
    'result': result,
    'model': 'model-a',
    'latencyMs': 812,
    'costUsd': cost,
    'reason': null,
    'at': '2026-11-28T12:00:00.000Z',
  });

  testWidgets('S-153 · the cost is said before the tap, confirmed, and the answer shown', (
    WidgetTester tester,
  ) async {
    http.adapter.body = outcome();
    await tester.pumpApp(const ClaudeProbeAction(), overrides: overrides());

    expect(find.text(l10n.enginesClaudeDiagnosticsProbeCost), findsOneWidget);
    await tester.tap(find.text(l10n.enginesClaudeDiagnosticsProbeAction));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsOneWidget);
    await tester.tap(find.text(l10n.enginesClaudeDiagnosticsProbeKeep));
    await tester.pumpAndSettle();
    expect(http.adapter.requests, isEmpty);

    await tester.tap(find.text(l10n.enginesClaudeDiagnosticsProbeAction));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.enginesClaudeDiagnosticsProbeAction).last);
    await tester.pumpAndSettle();

    expect(http.adapter.requests.single.uri.path, '/engines/claude/diagnostics/probe');
    expect(find.textContaining(l10n.enginesClaudeDiagnosticsProbeOk), findsOneWidget);
    expect(find.textContaining('0.0123'), findsOneWidget);
  });

  testWidgets('S-153 · a second probe while one runs is explained, not an unexpected error', (
    WidgetTester tester,
  ) async {
    http.adapter
      ..status = 409
      ..body =
          '{"error":{"code":"CONFLICT","messageKey":"engines.claude.diagnostics.probeInProgress","traceId":"t"}}';
    await tester.pumpApp(const ClaudeProbeAction(), overrides: overrides());

    await tester.tap(find.text(l10n.enginesClaudeDiagnosticsProbeAction));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.enginesClaudeDiagnosticsProbeAction).last);
    await tester.pumpAndSettle();

    expect(find.text(l10n.enginesClaudeDiagnosticsProbeInProgress), findsOneWidget);
  });

  testWidgets('a refusal of another kind is the core\'s sentence', (WidgetTester tester) async {
    http.adapter
      ..status = 429
      ..body =
          '{"error":{"code":"RATE_LIMITED","messageKey":"common.error.rateLimited","traceId":"t"}}';
    await tester.pumpApp(const ClaudeProbeAction(), overrides: overrides());

    await tester.tap(find.text(l10n.enginesClaudeDiagnosticsProbeAction));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.enginesClaudeDiagnosticsProbeAction).last);
    await tester.pumpAndSettle();

    expect(find.text(l10n.commonErrorRateLimited), findsOneWidget);
  });

  test('what the probe found, each result in words', () {
    for (final (String result, String said) in <(String, String)>[
      ('notLoggedIn', l10n.enginesClaudeDiagnosticsProbeNotLoggedIn),
      ('rateLimited', l10n.enginesClaudeDiagnosticsProbeRateLimited),
      ('failed', l10n.enginesClaudeDiagnosticsProbeFailed),
    ]) {
      expect(outcomeText(l10n, ProbeOutcome(result: result, latencyMs: 1)), startsWith(said));
    }
    expect(outcomeText(l10n, const ProbeOutcome(result: 'ok', latencyMs: 1)), contains('—'));
  });

  test(
    'an answer of the wrong shape is the unexpected failure; a second run waits for the first',
    () async {
      http.adapter.body = '{"result":"ok"}';
      final ProviderContainer container = ProviderContainer(overrides: overrides());
      addTearDown(container.dispose);

      await expectLater(
        container.read(probeRepositoryProvider).run(),
        throwsA(isA<UnexpectedFailure>()),
      );

      final ProviderSubscription<ProbeState> held = container.listen(
        probeControllerProvider,
        (_, _) {},
      );
      addTearDown(held.close);
      http.adapter.body = outcome();
      final Future<void> first = container.read(probeControllerProvider.notifier).run();
      await container.read(probeControllerProvider.notifier).run();
      await first;
      expect(http.adapter.requests, hasLength(2));
    },
  );

  test('the extension: its check\'s title, its sentences and its help', () {
    expect(claudeHealth.engine, 'claude');
    expect(
      claudeHealth.title!(l10n, claudeInstallationCheck),
      l10n.enginesClaudeDiagnosticsInstallationTitle,
    );
    expect(claudeHealth.title!(l10n, 'other'), isNull);
    expect(
      claudeHealthText(l10n, 'engines.claude.health.fixInstall', const <String, String>{}),
      l10n.enginesClaudeHealthFixInstall,
    );
    expect(
      claudeHealthText(l10n, 'engines.claude.health.fixLogin', const <String, String>{}),
      l10n.enginesClaudeHealthFixLogin,
    );
    expect(
      claudeHealthText(l10n, 'engines.claude.health.installation', const <String, String>{
        'sdk': '1',
        'cli': '2',
      }),
      l10n.enginesClaudeHealthInstallation('1', '2'),
    );
    expect(
      claudeHealthText(l10n, 'engines.claude.health.unknown', const <String, String>{}),
      isNull,
    );
    expect(claudeHealth.help!(l10n).$2, l10n.enginesClaudeDiagnosticsProbeHelp);
    expect(claudeHealth.action, isNotNull);
  });
}
