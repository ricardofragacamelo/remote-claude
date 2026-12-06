/// The icon of the "Logs and diagnostics" entry (plan 18, D-08, S-143): with a mark, and a word for a
/// screen reader, while the backend logs above its configured level — for an operator only.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/log_capabilities_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The entry's icon.
class DiagnosticsEntryIcon extends ConsumerWidget {
  const DiagnosticsEntryIcon({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bool raised = ref.watch(backendLevelRaisedProvider);

    return Semantics(
      label: raised ? AppLocalizations.of(context).diagnosticsStatusBadgeBackend : null,
      child: Badge(isLabelVisible: raised, child: const Icon(Icons.monitor_heart_outlined)),
    );
  }
}

/// The ☰ of a screen whose menu holds the entry: lit by the same mark, since the entry's icon is
/// out of sight while the menu is closed (plan 30, S-10).
class DiagnosticsMenuButton extends ConsumerWidget {
  const DiagnosticsMenuButton({super.key, this.alsoLit});

  /// Another reason for the mark, from another entry of the same menu — the decisions waiting
  /// (plan 31, D-19). The tooltip stays the diagnostics' when they lit it.
  final bool Function(WidgetRef ref)? alsoLit;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bool raised = ref.watch(backendLevelRaisedProvider);
    final bool other = alsoLit?.call(ref) ?? false;

    return SideMenuButton(
      lit: raised || other,
      litTooltip: raised ? AppLocalizations.of(context).diagnosticsStatusBadgeBackend : null,
    );
  }
}
