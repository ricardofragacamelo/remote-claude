/// The entry of the workflows in the side menu (plan 32, B-41).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// "Workflows".
class WorkflowsMenuItem extends StatelessWidget {
  const WorkflowsMenuItem({super.key});

  @override
  Widget build(BuildContext context) => SideMenuItem(
    icon: const Icon(Icons.account_tree_outlined),
    label: AppLocalizations.of(context).workflowsMenuEntry,
    onTap: () => unawaited(context.push(workflowsRoute)),
  );
}
