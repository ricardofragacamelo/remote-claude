/// The email screen (plan 37, B-17, S-102) — the app has no settings screen, so the two settings of
/// the web that matter away from the desk live here: the email of the person, with the test, and
/// the webhooks their workflows may call. Both read-only; each part read, and failing, on its own,
/// in its four states.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/help_button.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/core/widgets/screen_context.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/presentation/providers/mail_controller.dart';
import 'package:remote_claude/features/mail/presentation/widgets/mail_status_card.dart';
import 'package:remote_claude/features/mail/presentation/widgets/webhook_list.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The email screen.
class MailPage extends ConsumerWidget {
  const MailPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = context.l10n;

    return AppScreen(
      title: l10n.mailScreenTitle,
      actions: <Widget>[HelpButton(tooltip: l10n.mailSettingsHelpOpen, body: _help(l10n))],
      body: ListView(
        padding: const EdgeInsets.only(bottom: Tokens.spaceLg),
        children: <Widget>[
          SectionHeading(l10n.mailSettingsTitle),
          _Purpose(l10n.mailSettingsPurpose),
          LoadedView<MailStatus>(
            value: ref.watch(mailStatusProvider),
            labels: LoadedLabels(
              loading: l10n.mailSettingsLoading,
              emptyTitle: l10n.mailSettingsLoading,
              emptyDescription: l10n.mailSettingsLoading,
            ),
            onRetry: () => ref.invalidate(mailStatusProvider),
            builder: (MailStatus status) => Padding(
              padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceMd),
              child: MailStatusCard(status: status),
            ),
          ),
          SectionHeading(l10n.webhookSettingsTitle),
          _Purpose(l10n.webhookSettingsPurpose),
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: Tokens.spaceMd),
            child: WebhookSource(),
          ),
          LoadedView<List<WebhookEntry>>(
            value: ref.watch(webhookAllowlistProvider),
            labels: LoadedLabels(
              loading: l10n.webhookSettingsLoading,
              emptyTitle: l10n.webhookSettingsEmpty,
              emptyDescription: l10n.webhookSettingsEmptyHelp,
            ),
            isEmpty: (List<WebhookEntry> entries) => entries.isEmpty,
            onRetry: () => ref.invalidate(webhookAllowlistProvider),
            builder: (List<WebhookEntry> entries) => Padding(
              padding: const EdgeInsets.all(Tokens.spaceMd),
              child: WebhookList(entries: entries),
            ),
          ),
        ],
      ),
    );
  }

  /// The help of the screen: what each part is, its states, and what is never recorded.
  String _help(AppLocalizations l10n) => <String>[
    l10n.mailSettingsTitle,
    l10n.mailSettingsHelpWhat,
    l10n.mailSettingsHelpStates,
    l10n.mailSettingsHelpNotRecorded,
    l10n.webhookSettingsTitle,
    l10n.webhookSettingsHelpWhat,
    l10n.webhookSettingsHelpStates,
    l10n.webhookSettingsHelpNotRecorded,
  ].join('\n\n');
}

/// What a part of the screen is for, under its heading.
class _Purpose extends StatelessWidget {
  const _Purpose(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(Tokens.spaceMd, 0, Tokens.spaceMd, Tokens.spaceSm),
    child: NoteLine(text),
  );
}
