/// The side menu of a screen, from the e2e's side (plan 30, B-06): what used to be a button of the
/// bar is an item of the menu the ☰ at the start of the bar opens.
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'e2e_environment.dart';

/// The ☰ of the screen on top, unlit — once it is there to tap.
Finder sideMenuButton(AppLocalizations l10n) => find.byTooltip(l10n.appMenuOpen).hitTestable();

/// Opens the side menu of the screen on top, and taps the item that says [label] in it. Leaves the
/// pumping after the tap to the caller: what the item opens may keep animating while it loads.
Future<void> fromTheSideMenu(WidgetTester tester, AppLocalizations l10n, String label) async {
  final Finder button = sideMenuButton(l10n);
  await pumpUntil(tester, () => button.evaluate().isNotEmpty, what: () => 'the ☰ of the bar');
  await tester.tap(button.last);
  await tester.pumpAndSettle();

  final Finder item = find.descendant(of: find.byType(Drawer), matching: find.text(label));
  await pumpUntil(tester, () => item.evaluate().isNotEmpty, what: () => '"$label" in the menu');
  await tester.tap(item);
}
