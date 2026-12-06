/// The decision box on the phone (plan 31, B-17): everything that waits for the person, from every
/// session, in the order of the server, grouped by what it holds. A request of a session opens the
/// session's own card (D-20); every other decision opens its card here.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/agent_names.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/help_button.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/presentation/providers/decision_box_controller.dart';
import 'package:remote_claude/features/decision/presentation/widgets/decision_row.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The box screen.
class DecisionInboxPage extends ConsumerWidget {
  const DecisionInboxPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<DecisionBox> box = ref.watch(decisionBoxControllerProvider);
    final AppLocalizations l10n = AppLocalizations.of(context);

    return AppScreen(
      title: l10n.decisionsTitle,
      actions: <Widget>[
        HelpButton(
          tooltip: l10n.decisionsHelpOpen,
          body: l10n.decisionsHelpBody(agentNameIn(context)),
        ),
      ],
      body: LoadedView<DecisionBox>(
        value: box,
        labels: LoadedLabels(
          loading: l10n.decisionsLoading,
          emptyTitle: l10n.decisionsEmptyTitle,
          emptyDescription: l10n.decisionsEmptyBody,
        ),
        isEmpty: (DecisionBox box) => box.items.isEmpty,
        onRetry: () => unawaited(ref.read(decisionBoxControllerProvider.notifier).refresh()),
        builder: (DecisionBox box) => _Groups(items: box.items),
      ),
    );
  }
}

/// The box in its groups, keeping the server's order inside each.
class _Groups extends StatelessWidget {
  const _Groups({required this.items});

  final List<DecisionItem> items;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<Widget> children = <Widget>[];

    for (final String? group in decisionGroups) {
      final List<DecisionItem> inGroup = <DecisionItem>[
        for (final DecisionItem item in items)
          if (decisionGroups[groupRank(item)] == group) item,
      ];
      if (inGroup.isEmpty) {
        continue;
      }
      children.add(
        Semantics(
          header: true,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Tokens.spaceMd, Tokens.spaceMd, Tokens.spaceMd, 0),
            child: Text(
              groupTitle(l10n, group, inGroup.length),
              style: Theme.of(context).textTheme.titleSmall,
            ),
          ),
        ),
      );
      children.addAll(inGroup.map((DecisionItem item) => DecisionRow(decision: item)));
    }

    return ListView(children: children);
  }
}

/// The title of a group.
String groupTitle(AppLocalizations l10n, String? group, int count) => switch (group) {
  'run' => l10n.decisionsGroupRun(count),
  'session' => l10n.decisionsGroupSession(count),
  'item' => l10n.decisionsGroupItem(count),
  _ => l10n.decisionsGroupOther(count),
};
