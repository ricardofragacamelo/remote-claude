/// The round trip as an item of the health (plan 18, B-45, S-154): the time it took and the last
/// ones; with the socket down, the button says why it is off before anybody taps it (D-45).
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/round_trip_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The ping, and its history.
class RoundTripPanel extends ConsumerWidget {
  const RoundTripPanel({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final RoundTripBoard board = ref.watch(roundTripControllerProvider);
    final bool ready = ref.watch(socketReadyProvider);
    final AppLocalizations l10n = AppLocalizations.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        SectionHeading(l10n.diagnosticsPingTitle),
        Text(l10n.diagnosticsPingDescription),
        const SizedBox(height: Tokens.spaceSm),
        FilledButton.tonal(
          onPressed: ready && !board.sending
              ? () => ref.read(roundTripControllerProvider.notifier).ping()
              : null,
          child: Text(l10n.diagnosticsPingAction),
        ),
        if (!ready || board.notSent) Text(l10n.diagnosticsPingOffline),
        if (board.trips.isEmpty)
          ListTile(
            title: Text(l10n.diagnosticsPingEmptyTitle),
            subtitle: Text(l10n.diagnosticsPingEmpty),
          ),
        for (final RoundTrip trip in board.trips)
          ListTile(
            dense: true,
            title: Text(
              trip.took == null
                  ? l10n.diagnosticsPingPending
                  : l10n.diagnosticsPingRoundTrip('${trip.took!.inMilliseconds}'),
            ),
            subtitle: trip.pingCount == null
                ? null
                : Text(
                    l10n.diagnosticsPingResult(
                      '${trip.pingCount}',
                      dateAndTime(context, trip.sentAt),
                    ),
                  ),
          ),
      ],
    );
  }
}
