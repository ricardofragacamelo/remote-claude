/// "Open on the web" of a run that failed (plan 41, B-14): where it shows, where it leads, what it
/// says when nothing opens it — in both languages, and big enough to touch.
library;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/core/config/app_config_provider.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/run_on_web.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';
import 'package:url_launcher_platform_interface/url_launcher_platform_interface.dart';

import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/fakes/recording_launcher.dart';
import '../../../support/pump_app.dart';

const AppConfig _config = AppConfig(
  apiBaseUrl: 'https://remote.example/api',
  wsUrl: 'wss://remote.example/ws',
  oidcIssuer: 'https://remote.example/realms/x',
  oidcClientId: 'app',
  oidcScopes: 'openid',
  oidcRedirectUrl: 'app://callback',
  appVersion: '1.0.0',
);

const RunStep _broken = RunStep(
  seq: 1,
  step: 'check',
  status: StepStatus.failed,
  error: RunError(kind: 'verificationFailed'),
);

void main() {
  late RecordingLauncher launcher;

  setUp(() {
    launcher = RecordingLauncher();
    UrlLauncherPlatform.instance = launcher;
  });

  Future<AppLocalizations> pump(
    WidgetTester tester,
    WorkflowRun run, {
    Locale locale = const Locale('en'),
  }) async {
    await tester.pumpApp(
      Scaffold(body: RunOnWeb(run: run)),
      overrides: <Override>[appConfigProvider.overrideWithValue(_config)],
      locale: locale,
    );
    await tester.pumpAndSettle();
    return AppLocalizations.of(tester.element(find.byType(RunOnWeb)));
  }

  testWidgets('S-81 · opens the panel of the run, in the browser, at the address of the app', (
    WidgetTester tester,
  ) async {
    final AppLocalizations l10n = await pump(
      tester,
      aRun(status: RunStatus.failed, steps: const <RunStep>[_broken]),
    );
    await tester.tap(find.text(l10n.workflowRunOpenOnWeb));
    await tester.pumpAndSettle();

    expect(launcher.launched, <String>['https://remote.example/workflows/runs/run-1']);
    expect(launcher.modes, <PreferredLaunchMode>[PreferredLaunchMode.externalApplication]);
    expect(find.byType(SnackBar), findsNothing);
  });

  testWidgets('S-81 · shows only on a run of here that failed, or stopped with an error', (
    WidgetTester tester,
  ) async {
    final Map<WorkflowRun, Matcher> shown = <WorkflowRun, Matcher>{
      aRun(status: RunStatus.failed): findsOneWidget,
      aRun(status: RunStatus.stopped, steps: const <RunStep>[_broken]): findsOneWidget,
      aRun(status: RunStatus.interrupted, steps: const <RunStep>[_broken]): findsOneWidget,
      aRun(status: RunStatus.stopped): findsNothing,
      aRun(status: RunStatus.succeeded): findsNothing,
      aRun(steps: const <RunStep>[_broken]): findsNothing,
      aRun(status: RunStatus.failed, imported: true): findsNothing,
    };
    for (final MapEntry<WorkflowRun, Matcher>(key: WorkflowRun run, :Matcher value)
        in shown.entries) {
      await pump(tester, run);
      expect(find.byType(OutlinedButton), value, reason: '${run.summary.status}');
    }
  });

  testWidgets('S-81 · says so when nothing opens it, refused or thrown', (
    WidgetTester tester,
  ) async {
    for (final LaunchAnswer answer in <LaunchAnswer>[
      () async => false,
      () async => throw PlatformException(code: 'none'),
    ]) {
      launcher.answer = answer;
      final AppLocalizations l10n = await pump(tester, aRun(status: RunStatus.failed));
      await tester.tap(find.text(l10n.workflowRunOpenOnWeb));
      await tester.pumpAndSettle();
      expect(find.text(l10n.openOnWebFailed), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    }
  });

  testWidgets('S-82 · speaks both languages, and is a labelled target big enough to touch', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    for (final (Locale locale, String label) in <(Locale, String)>[
      (const Locale('en'), 'Open on the web'),
      (const Locale('pt'), 'Abrir no web'),
    ]) {
      await pump(tester, aRun(status: RunStatus.failed), locale: locale);
      expect(find.text(label), findsOneWidget);
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      await expectLater(tester, meetsGuideline(textContrastGuideline));
    }
    semantics.dispose();
  });
}
