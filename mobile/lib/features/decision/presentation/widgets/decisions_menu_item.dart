/// The entry of the decision box in the side menu, and the ☰ that lights while something waits
/// (plan 31, B-17, D-19).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/features/decision/presentation/providers/decision_box_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// "Decisions", with how many wait.
class DecisionsMenuItem extends ConsumerWidget {
  const DecisionsMenuItem({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final int count = ref.watch(decisionCountProvider);
    final AppLocalizations l10n = AppLocalizations.of(context);

    return SideMenuItem(
      icon: Badge(
        isLabelVisible: count > 0,
        label: Text('$count'),
        child: const Icon(Icons.inbox_outlined),
      ),
      label: l10n.decisionsMenuEntry,
      subtitle: count > 0 ? l10n.decisionsBadge(count) : null,
      onTap: () => unawaited(context.push(decisionsRoute)),
    );
  }
}

/// Whether the ☰ should light for the box: something waits.
bool decisionsWaiting(WidgetRef ref) => ref.watch(decisionCountProvider) > 0;
