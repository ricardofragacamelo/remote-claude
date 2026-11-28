/// Claude's part of the health screen (plan 18, B-45, D-17, D-55): the probe for an operator, the
/// title of the check only Claude has, the sentences of its own keys, and its part of the help.
library;

import 'package:remote_claude/engines/claude/diagnostics/probe_action.dart';
import 'package:remote_claude/features/diagnostics/diagnostics.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The id of the check only Claude has.
const String claudeInstallationCheck = 'claude.installation';

/// The extension.
final EngineHealthExtension claudeHealth = EngineHealthExtension(
  engine: 'claude',
  action: (_) => const ClaudeProbeAction(),
  title: (AppLocalizations l10n, String checkId) =>
      checkId == claudeInstallationCheck ? l10n.enginesClaudeDiagnosticsInstallationTitle : null,
  translate: claudeHealthText,
  help: (AppLocalizations l10n) =>
      (l10n.enginesClaudeDiagnosticsProbeTitle, l10n.enginesClaudeDiagnosticsProbeHelp),
);

/// A key of Claude's namespace that a health item carries, translated — `null` for another.
String? claudeHealthText(AppLocalizations l10n, String key, Map<String, String> params) =>
    switch (key) {
      'engines.claude.health.fixInstall' => l10n.enginesClaudeHealthFixInstall,
      'engines.claude.health.fixLogin' => l10n.enginesClaudeHealthFixLogin,
      'engines.claude.health.installation' => l10n.enginesClaudeHealthInstallation(
        params['sdk'] ?? '',
        params['cli'] ?? '',
      ),
      _ => null,
    };
