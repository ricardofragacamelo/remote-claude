/// What somebody who does not operate the installation sees in the place of the backend's log
/// (plan 18, B-38, S-137): why the log is the operator's, how one is declared, and what to do
/// instead — no query and no follow are ever sent for them.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/content_column.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The notice.
class NotOperatorNotice extends StatelessWidget {
  const NotOperatorNotice({required this.operatorsConfigured, super.key});

  /// Somebody is declared at all — otherwise the notice says how to declare one.
  final bool operatorsConfigured;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return SingleChildScrollView(
      child: ContentColumn(
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(Icons.lock_outline, color: Theme.of(context).colorScheme.primary),
              const SizedBox(width: Tokens.spaceSm),
              Expanded(
                child: Text(
                  l10n.diagnosticsLogsNotOperatorTitle,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
            ],
          ),
          const SizedBox(height: Tokens.spaceSm),
          Text(l10n.diagnosticsLogsNotOperatorWhy),
          const SizedBox(height: Tokens.spaceSm),
          Text(
            operatorsConfigured
                ? l10n.diagnosticsLogsNotOperatorAsk
                : l10n.diagnosticsLogsNoOperatorDeclared,
          ),
        ],
      ),
    );
  }
}
