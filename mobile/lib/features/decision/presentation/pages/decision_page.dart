/// One decision by its link (plan 31, B-19): read from the server before anything is drawn — open,
/// its card; answered, how; withdrawn, "withdrawn"; gone, the not-found state.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/features/device/device.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/presentation/providers/decision_link_controller.dart';
import 'package:remote_claude/features/decision/presentation/widgets/decision_card.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The screen of [decisionId].
class DecisionPage extends ConsumerWidget {
  const DecisionPage({required this.decisionId, super.key});

  final String decisionId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool canDecide = ref.watch(deviceControllerProvider).value?.canDecide ?? false;

    return AppScreen(
      title: l10n.decisionsTitle,
      body: LoadedView<DecisionItem>(
        value: ref.watch(decisionLinkProvider(decisionId)),
        labels: LoadedLabels(
          loading: l10n.decisionsLoading,
          emptyTitle: l10n.decisionsMissingTitle,
          emptyDescription: l10n.decisionsMissingBody,
        ),
        onRetry: () => ref.invalidate(decisionLinkProvider(decisionId)),
        builder: (DecisionItem decision) => ListView(
          padding: const EdgeInsets.all(Tokens.spaceMd),
          children: <Widget>[
            DecisionCard(
              decision: decision,
              canDecide: canDecide,
              onOpenSession: (String sessionId) =>
                  unawaited(context.push(sessionRouteFor(sessionId))),
            ),
          ],
        ),
      ),
    );
  }
}
