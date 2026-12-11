/// The screens of workflows, from the e2e's side (plans 32, 33 and 34): the way from the workflows
/// screen to the list of runs, and the state a run's screen says.
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'e2e_environment.dart';
import 'signed_in_app.dart';

/// From the workflows screen to its runs, once the button is there — the screen may still be
/// loading — and the runs screen up.
Future<void> toTheRuns(WidgetTester tester, AppLocalizations l10n) async {
  final Finder runs = find.byTooltip(l10n.workflowsRunsAction);
  await pumpUntil(tester, () => runs.evaluate().isNotEmpty, what: () => 'the workflows screen');
  await tapOnScreen(tester, runs);
  await pumpUntil(
    tester,
    () => find.text(l10n.workflowRunsTitle).evaluate().isNotEmpty,
    what: () => 'the runs screen',
  );
}

/// The state of the run on its screen says [status] — the head, not a step of the timeline.
Finder runSays(AppLocalizations l10n, String status) => find.descendant(
  of: find.widgetWithText(ListTile, l10n.workflowRunStatus),
  matching: find.text(status),
);

/// Pumps until the run on screen says [status].
Future<void> runUntil(
  WidgetTester tester,
  AppLocalizations l10n,
  String status, {
  Duration timeout = const Duration(seconds: 30),
}) => pumpUntil(
  tester,
  () => runSays(l10n, status).evaluate().isNotEmpty,
  timeout: timeout,
  what: () => 'the run saying "$status"',
);
