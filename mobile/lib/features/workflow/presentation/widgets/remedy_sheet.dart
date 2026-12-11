/// The text a remediation asks for before it applies (plan 34, B-35, S-203): the guidance of
/// `retryWithGuidance`, started from the diagnosis's, or the rule of `grantRuleAndRetry`, drafted
/// from the refusal — kept as it is written, so a reconnection loses none of it (S-207).
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/owned_text.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// Asks the text of remediation [action] on the error [errorSeq] of run [runId]: what was written
/// before, if anything, else [draft]. `null` when the person let it go.
Future<String?> askRemedyText(
  BuildContext context, {
  required String runId,
  required int errorSeq,
  required String action,
  required String draft,
}) => showModalBottomSheet<String>(
  context: context,
  isScrollControlled: true,
  builder: (BuildContext _) =>
      RemedySheet(runId: runId, errorSeq: errorSeq, action: action, draft: draft),
);

/// The sheet: the field, and "Apply" — held while the text is blank.
class RemedySheet extends ConsumerStatefulWidget {
  const RemedySheet({
    required this.runId,
    required this.errorSeq,
    required this.action,
    required this.draft,
    super.key,
  });

  final String runId;
  final int errorSeq;
  final String action;
  final String draft;

  @override
  ConsumerState<RemedySheet> createState() => _RemedySheetState();
}

class _RemedySheetState extends ConsumerState<RemedySheet> with OwnedText<RemedySheet> {
  late final String _key = remedyDraftKey(widget.runId, widget.errorSeq);

  @override
  String get initialText => ref.read(remedyDraftsProvider)[_key] ?? widget.draft;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool guidance = widget.action == 'retryWithGuidance';
    // Above the keyboard: its height is added under the sheet.
    final EdgeInsets keyboard = EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom);
    return Padding(
      padding: keyboard + const EdgeInsets.all(Tokens.spaceMd),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: Tokens.spaceSm,
        children: <Widget>[
          Text(
            remediationText(l10n, widget.action),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          if (consequenceText(l10n, widget.action) case final String consequence) Text(consequence),
          TextField(
            controller: text,
            minLines: guidance ? 3 : 1,
            maxLines: guidance ? 8 : 2,
            maxLength: guidance ? 4000 : 4096,
            style: guidance ? null : const TextStyle(fontFamily: 'monospace'),
            decoration: InputDecoration(
              labelText: guidance ? l10n.workflowRemedyGuidance : l10n.workflowRemedyPattern,
              border: const OutlineInputBorder(),
            ),
            onChanged: (String text) {
              ref.read(remedyDraftsProvider.notifier).save(_key, text);
              setState(() {});
            },
          ),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
            onPressed: text.text.trim().isEmpty
                ? null
                : () {
                    ref.read(remedyDraftsProvider.notifier).drop(_key);
                    Navigator.of(context).pop(text.text.trim());
                  },
            child: Text(l10n.workflowRemedyApply),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: Text(l10n.workflowRemedyCancel),
          ),
        ],
      ),
    );
  }
}
