/// The side menu of a screen and the start of its bar (plan 30, B-01).
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/pump_app.dart';

void main() {
  late AppLocalizations l10n;

  setUpAll(() async {
    l10n = await englishCatalogue();
  });

  /// A screen titled [title], with a menu of one item that counts its taps in [taps] — or none,
  /// when [menu] is false.
  Widget screen(String title, List<int> taps, {bool menu = true, Widget? drawerButton}) =>
      AppScreen(
        title: title,
        drawer: menu
            ? SideMenu(
                title: 'The menu',
                children: <Widget>[
                  SideMenuItem(
                    icon: const Icon(Icons.rule),
                    label: 'Count',
                    onTap: () => taps.add(taps.length + 1),
                  ),
                  const SideMenuItem(
                    icon: Icon(Icons.power_settings_new),
                    label: 'Off',
                    subtitle: 'Why it is off',
                    danger: true,
                    onTap: null,
                  ),
                ],
              )
            : null,
        drawerButton: drawerButton,
        body: Text('$title body'),
      );

  /// The root, `/`, with a button that pushes `/next`; both screens built by [build].
  Future<void> pumpStack(WidgetTester tester, Widget Function(String title) build) =>
      tester.pumpRouted(<RouteBase>[
        GoRoute(
          path: '/',
          builder: (BuildContext context, GoRouterState _) => build('Root'),
          routes: <RouteBase>[
            GoRoute(path: 'next', builder: (BuildContext _, GoRouterState _) => build('Next')),
          ],
        ),
      ]);

  Future<void> goNext(WidgetTester tester) async {
    GoRouter.of(tester.element(find.text('Root body'))).go('/next');
    await tester.pumpAndSettle();
  }

  Finder inBar(Finder finder) => find.descendant(of: find.byType(AppBar), matching: finder);

  testWidgets('S-01 · at the root the start of the bar is the ☰, with no "back"', (
    WidgetTester tester,
  ) async {
    await pumpStack(tester, (String title) => screen(title, <int>[]));

    expect(inBar(find.byTooltip(l10n.appMenuOpen)), findsOneWidget);
    expect(inBar(find.byType(BackButton)), findsNothing);
  });

  testWidgets('S-02 · stacked, "back" and then the ☰; "back" leaves the screen', (
    WidgetTester tester,
  ) async {
    await pumpStack(tester, (String title) => screen(title, <int>[]));
    await goNext(tester);

    final Offset back = tester.getCenter(inBar(find.byType(BackButton)));
    final Offset menu = tester.getCenter(inBar(find.byTooltip(l10n.appMenuOpen)));
    expect(back.dx, lessThan(menu.dx));
    expect(tester.widget<AppBar>(find.byType(AppBar).last).leadingWidth, backAndMenuWidth);

    await tester.tap(inBar(find.byType(BackButton)));
    await tester.pumpAndSettle();
    expect(find.text('Root body'), findsOneWidget);
  });

  testWidgets('S-03 · the ☰ opens the menu on the left; an item closes it and does its action', (
    WidgetTester tester,
  ) async {
    final List<int> taps = <int>[];
    await pumpStack(tester, (String title) => screen(title, taps));

    await tester.tap(find.byTooltip(l10n.appMenuOpen));
    await tester.pumpAndSettle();
    expect(find.text('The menu'), findsOneWidget);
    expect(tester.getTopLeft(find.byType(Drawer)).dx, 0);

    await tester.tap(find.text('Count'));
    await tester.pumpAndSettle();

    expect(taps, <int>[1]);
    expect(find.byType(Drawer), findsNothing);
  });

  testWidgets('S-03 · an item that is off says why, and does nothing', (WidgetTester tester) async {
    await pumpStack(tester, (String title) => screen(title, <int>[]));

    await tester.tap(find.byTooltip(l10n.appMenuOpen));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Off'), warnIfMissed: false);
    await tester.pumpAndSettle();

    expect(find.text('Why it is off'), findsOneWidget);
    expect(tester.widget<ListTile>(find.widgetWithText(ListTile, 'Off')).enabled, isFalse);
    expect(find.byType(Drawer), findsOneWidget);
  });

  testWidgets('S-04 · a swipe from the left edge does not open the menu', (
    WidgetTester tester,
  ) async {
    await pumpStack(tester, (String title) => screen(title, <int>[]));

    await tester.dragFrom(const Offset(2, 300), const Offset(300, 0));
    await tester.pumpAndSettle();

    expect(find.byType(Drawer), findsNothing);
  });

  testWidgets('S-05 · without a menu, the bar is as it was: "back" alone, no ☰', (
    WidgetTester tester,
  ) async {
    await pumpStack(tester, (String title) => screen(title, <int>[], menu: false));
    expect(find.byTooltip(l10n.appMenuOpen), findsNothing);

    await goNext(tester);
    expect(inBar(find.byType(BackButton)), findsOneWidget);
    expect(find.byTooltip(l10n.appMenuOpen), findsNothing);
  });

  testWidgets('S-06 · lit, the ☰ has its dot and says why; unlit, it says "Open the menu"', (
    WidgetTester tester,
  ) async {
    await pumpStack(
      tester,
      (String title) => screen(
        title,
        <int>[],
        drawerButton: SideMenuButton(lit: title == 'Root', litTooltip: 'Someone waits'),
      ),
    );

    expect(find.byTooltip('Someone waits'), findsOneWidget);
    expect(tester.widget<Badge>(inBar(find.byType(Badge))).isLabelVisible, isTrue);

    await goNext(tester);
    expect(find.byTooltip(l10n.appMenuOpen), findsOneWidget);
    expect(tester.widget<Badge>(inBar(find.byType(Badge)).last).isLabelVisible, isFalse);
  });

  testWidgets('S-06 · lit with nothing to say, it still says "Open the menu"', (
    WidgetTester tester,
  ) async {
    await tester.pumpApp(screen('Root', <int>[], drawerButton: const SideMenuButton(lit: true)));

    expect(find.byTooltip(l10n.appMenuOpen), findsOneWidget);
  });

  testWidgets('S-07 · two taps on an item do its action once, and the screen stays', (
    WidgetTester tester,
  ) async {
    final List<int> taps = <int>[];
    await pumpStack(tester, (String title) => screen(title, taps));
    await goNext(tester);

    await tester.tap(find.byTooltip(l10n.appMenuOpen));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Count'));
    await tester.pump(const Duration(milliseconds: 20));
    await tester.tap(find.text('Count'), warnIfMissed: false);
    await tester.pumpAndSettle();

    expect(taps, <int>[1]);
    expect(find.text('Next body'), findsOneWidget);
  });

  testWidgets('S-07 · closing with no menu around does nothing', (WidgetTester tester) async {
    final List<int> taps = <int>[];
    await tester.pumpApp(
      Builder(
        builder: (BuildContext context) => TextButton(
          onPressed: () => closeSideMenuThen(context, () => taps.add(1)),
          child: const Text('outside'),
        ),
      ),
    );

    await tester.tap(find.text('outside'));
    await tester.pump();

    expect(taps, isEmpty);
  });
}
