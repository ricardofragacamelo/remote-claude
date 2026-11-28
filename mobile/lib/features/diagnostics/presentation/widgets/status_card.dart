/// A card of the health with a state: a title and its chip on top, then what it says (plan 18,
/// B-44) — the summary and every item, one shape.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_status_chip.dart';

/// [title] with the chip of [status] — none while there is no state — over [children].
class StatusCard extends StatelessWidget {
  const StatusCard({required this.title, required this.children, super.key, this.status});

  final Widget title;
  final HealthStatus? status;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final HealthStatus? shown = status;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(Tokens.spaceMd),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Wrap(
              spacing: Tokens.spaceSm,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: <Widget>[
                title,
                if (shown != null) HealthStatusChip(status: shown),
              ],
            ),
            ...children,
          ],
        ),
      ),
    );
  }
}
