/// "This phone" (plan 18, B-45, S-155): what this side knows of itself and of its connection — the
/// versions, the protocol, since when it is connected and how many times it came back, the last
/// replay with a hole, the limits the server announced, the server's clock — and the way to the
/// diagnostics of this phone (05 · B-11), where its own `debug` is switched on.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/config/app_config_provider.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/network/connection_stats.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart' show protocolVersion;
import 'package:remote_claude/core/widgets/connection_line.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/round_trip_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The facts of this phone.
class ThisDevicePanel extends ConsumerWidget {
  const ThisDevicePanel({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ConnectionStats stats = ref.watch(connectionStatsProvider);
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ConnectionLimits? limits = stats.limits;
    final DateTime? since = stats.connectedSince;
    final DateTime? gap = stats.lastGapAt;
    final Duration? offset = stats.clockOffset;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        SectionHeading(l10n.diagnosticsDeviceTitle),
        Text(l10n.diagnosticsDevicePurpose),
        _Fact(l10n.diagnosticsDeviceAppVersion, ref.watch(appConfigProvider).appVersion),
        _Fact(
          l10n.diagnosticsDeviceBackendVersion,
          stats.serverVersion ?? l10n.diagnosticsDeviceUnknown,
        ),
        _Fact(l10n.diagnosticsDeviceProtocol, '$protocolVersion'),
        ListTile(
          dense: true,
          title: Text(l10n.diagnosticsDeviceStatus),
          subtitle: const ConnectionLine(),
        ),
        _Fact(
          l10n.diagnosticsDeviceConnectedSince,
          since == null ? l10n.diagnosticsDeviceUnknown : dateAndTime(context, since),
        ),
        _Fact(l10n.diagnosticsDeviceReconnections, '${stats.reconnections}'),
        _Fact(
          l10n.diagnosticsDeviceLastGap,
          gap == null ? l10n.diagnosticsDeviceNever : dateAndTime(context, gap),
        ),
        _Fact(
          l10n.diagnosticsDeviceLimits,
          limits == null
              ? l10n.diagnosticsDeviceNotAnnounced
              : l10n.diagnosticsDeviceLimitsValue(
                  '${limits.maxFramesPerSecond}',
                  '${limits.maxAttachedSessions}',
                  '${limits.maxFrameBytes}',
                  '${limits.replayBufferSize}',
                ),
        ),
        _Fact(
          l10n.diagnosticsDeviceClock,
          offset == null
              ? l10n.diagnosticsDeviceUnknown
              : l10n.diagnosticsDeviceClockOffset('${offset.inMilliseconds}'),
        ),
        _Fact(l10n.diagnosticsDeviceLanguage, Localizations.localeOf(context).toLanguageTag()),
        OutlinedButton.icon(
          icon: const Icon(Icons.bug_report_outlined),
          label: Text(l10n.diagnosticsDeviceOpenDiagnostics),
          onPressed: () => unawaited(context.push(diagnosticsRoute)),
        ),
      ],
    );
  }
}

/// One fact: what it is, and what it says.
class _Fact extends StatelessWidget {
  const _Fact(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) =>
      ListTile(dense: true, title: Text(label), subtitle: SelectableText(value));
}
