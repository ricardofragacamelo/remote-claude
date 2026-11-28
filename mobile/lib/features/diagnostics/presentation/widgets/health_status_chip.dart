/// The state of a check, as a chip: an icon and a word — never a colour alone (plan 18, B-44).
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_texts.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The chip of [status].
class HealthStatusChip extends StatelessWidget {
  const HealthStatusChip({required this.status, super.key});

  final HealthStatus status;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final (IconData icon, Color colour) = switch (status) {
      HealthStatus.ok => (Icons.check_circle_outline, scheme.primary),
      HealthStatus.warn => (Icons.warning_amber_outlined, scheme.tertiary),
      HealthStatus.fail || HealthStatus.timeout => (Icons.error_outline, scheme.error),
      HealthStatus.skipped || HealthStatus.unknown => (Icons.help_outline, scheme.outline),
    };

    return Chip(
      avatar: Icon(icon, color: colour, size: 18),
      label: Text(statusText(AppLocalizations.of(context), status)),
      visualDensity: VisualDensity.compact,
    );
  }
}
