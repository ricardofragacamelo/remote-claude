/// The side menu of a screen: where what the screen offers seldom lives, out of the bar (plan 30).
///
/// On the left, opened by the ☰ at the start of the bar — after "back", when the screen has one
/// (D-01) — and never by a swipe: both edges are Android's "back" (plan 10, D-26). The bar keeps
/// only what is used all the time: the files.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// Closes the side menu around [context], then does [then] — once: a second tap that lands while
/// the menu is already closing does nothing, rather than doing the action twice or popping the
/// screen under it (plan 30, D-05). The scaffold still says the menu is open while it slides out, so
/// the menu itself remembers that it was asked to close; it is built anew each time it opens.
void closeSideMenuThen(BuildContext context, VoidCallback then) {
  final ScaffoldState? scaffold = Scaffold.maybeOf(context);
  final _SideMenuState? menu = context.findAncestorStateOfType<_SideMenuState>();

  if (scaffold == null || !scaffold.isDrawerOpen || (menu?._closing ?? false)) {
    return;
  }

  menu?._closing = true;
  scaffold.closeDrawer();
  then();
}

/// The menu: a `Drawer` with [children], under a [title] when there is one.
class SideMenu extends StatefulWidget {
  const SideMenu({required this.children, super.key, this.title});

  /// What the menu says it is about, already translated.
  final String? title;

  final List<Widget> children;

  @override
  State<SideMenu> createState() => _SideMenuState();
}

class _SideMenuState extends State<SideMenu> {
  /// An item already closed the menu: what it opens is on its way.
  bool _closing = false;

  @override
  Widget build(BuildContext context) {
    final String? heading = widget.title;

    return Drawer(
      child: SafeArea(
        child: ListView(
          children: <Widget>[
            if (heading != null)
              Semantics(
                header: true,
                child: Padding(
                  padding: const EdgeInsets.all(Tokens.spaceMd),
                  child: Text(heading, style: Theme.of(context).textTheme.titleMedium),
                ),
              ),
            ...widget.children,
          ],
        ),
      ),
    );
  }
}

/// The ☰ of the bar. [lit] puts a dot on it, and [litTooltip] says why — what used to light an
/// icon of the bar lights the menu now that the icon is inside it.
class SideMenuButton extends StatelessWidget {
  const SideMenuButton({super.key, this.lit = false, this.litTooltip});

  final bool lit;

  /// What the button says while lit — `null` keeps "Open the menu".
  final String? litTooltip;

  @override
  Widget build(BuildContext context) {
    final String? why = lit ? litTooltip : null;

    return IconButton(
      tooltip: why ?? AppLocalizations.of(context).appMenuOpen,
      icon: Badge(isLabelVisible: lit, child: const Icon(Icons.menu)),
      onPressed: () => Scaffold.of(context).openDrawer(),
    );
  }
}

/// One entry of the menu: closing it, then doing [onTap].
///
/// [onTap] runs after the menu is gone, so it must not need the menu's own context: what it opens
/// goes over the screen.
class SideMenuItem extends StatelessWidget {
  const SideMenuItem({
    required this.icon,
    required this.label,
    required this.onTap,
    super.key,
    this.subtitle,
    this.danger = false,
  });

  final Widget icon;

  /// What the item says, already translated.
  final String label;

  /// `null` turns the item off; [subtitle] then says why.
  final VoidCallback? onTap;

  final String? subtitle;

  /// Painted in the error colour while on — what cannot be undone.
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final VoidCallback? action = onTap;
    final String? second = subtitle;
    final Color? colour = danger && action != null ? Theme.of(context).colorScheme.error : null;

    return ListTile(
      enabled: action != null,
      leading: colour == null
          ? icon
          : IconTheme.merge(
              data: IconThemeData(color: colour),
              child: icon,
            ),
      title: Text(label, style: colour == null ? null : TextStyle(color: colour)),
      subtitle: second == null ? null : Text(second),
      onTap: action == null ? null : () => closeSideMenuThen(context, action),
    );
  }
}
