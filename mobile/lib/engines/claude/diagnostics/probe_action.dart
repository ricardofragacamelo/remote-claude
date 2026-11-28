/// The probe of Claude on the health screen (plan 18, B-45, S-153): for an operator, its cost said
/// **before** the tap and confirmed once more; a second probe while one runs is explained, not an
/// unexpected error. Registered into the screen's registry by the app's composition — the screen
/// never imports it (D-17).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/error/failure_messages.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/confirm_dialog.dart';
import 'package:remote_claude/engines/claude/diagnostics/probe.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The probe, in the engine's group.
class ClaudeProbeAction extends ConsumerWidget {
  const ClaudeProbeAction({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ProbeState probe = ref.watch(probeControllerProvider);
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Failure? failure = probe.failure;
    final ProbeOutcome? outcome = probe.outcome;

    return Card.outlined(
      child: ListTile(
        title: Text(l10n.enginesClaudeDiagnosticsProbeTitle),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(l10n.enginesClaudeDiagnosticsProbeCost),
            const SizedBox(height: Tokens.spaceSm),
            OutlinedButton.icon(
              icon: const Icon(Icons.network_check),
              label: Text(
                probe.running
                    ? l10n.enginesClaudeDiagnosticsProbeRunning
                    : l10n.enginesClaudeDiagnosticsProbeAction,
              ),
              onPressed: probe.running ? null : () => unawaited(_confirmAndRun(context, ref, l10n)),
            ),
            if (failure != null) Text(_refusal(context, l10n, failure)),
            if (outcome != null)
              Semantics(liveRegion: true, child: Text(outcomeText(l10n, outcome))),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmAndRun(BuildContext context, WidgetRef ref, AppLocalizations l10n) async {
    final bool? go = await showDialog<bool>(
      context: context,
      builder: (BuildContext _) => ConfirmDialog(
        title: l10n.enginesClaudeDiagnosticsProbeTitle,
        body: l10n.enginesClaudeDiagnosticsProbeCost,
        keep: l10n.enginesClaudeDiagnosticsProbeKeep,
        confirm: l10n.enginesClaudeDiagnosticsProbeAction,
      ),
    );
    if (go ?? false) {
      await ref.read(probeControllerProvider.notifier).run();
    }
  }

  /// A refusal: another probe running is said by the extension, the rest by the core.
  String _refusal(BuildContext context, AppLocalizations l10n, Failure failure) =>
      failure.messageKey == 'engines.claude.diagnostics.probeInProgress'
      ? l10n.enginesClaudeDiagnosticsProbeInProgress
      : failureText(context, failure);
}

/// What the probe found, and its numbers.
String outcomeText(AppLocalizations l10n, ProbeOutcome outcome) {
  final String result = switch (outcome.result) {
    'ok' => l10n.enginesClaudeDiagnosticsProbeOk,
    'notLoggedIn' => l10n.enginesClaudeDiagnosticsProbeNotLoggedIn,
    'rateLimited' => l10n.enginesClaudeDiagnosticsProbeRateLimited,
    _ => l10n.enginesClaudeDiagnosticsProbeFailed,
  };
  final double? cost = double.tryParse(outcome.costUsd ?? '');

  return '$result ${l10n.enginesClaudeDiagnosticsProbeDetails(outcome.model ?? '—', '${outcome.latencyMs}', cost == null ? '—' : cost.toStringAsFixed(4), outcome.reason ?? '—')}';
}
