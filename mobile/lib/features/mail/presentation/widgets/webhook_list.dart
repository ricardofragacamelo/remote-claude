/// The webhooks the person's workflows may call (plan 37, B-17): read-only — the allowlist file of
/// the machine is where they change —, each with its name, origin, path prefix and the **names** of
/// its fixed headers. A header's value never reaches the app.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/content_column.dart';
import 'package:remote_claude/core/widgets/help_button.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// Where the list comes from, and that it cannot be changed here.
class WebhookSource extends StatelessWidget {
  const WebhookSource({super.key});

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Row(
          children: <Widget>[
            Chip(
              key: const ValueKey<String>('webhooks-read-only'),
              avatar: const Icon(Icons.lock_outline, size: 18),
              label: Text(l10n.webhookSettingsReadOnly),
            ),
            HelpButton(
              tooltip: l10n.webhookSettingsReadOnly,
              body: l10n.webhookSettingsReadOnlyTip,
            ),
          ],
        ),
        NoteLine(l10n.webhookSettingsSource),
      ],
    );
  }
}

/// The entries, under how many they are.
class WebhookList extends StatelessWidget {
  const WebhookList({required this.entries, super.key});

  final List<WebhookEntry> entries;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return Column(
      key: const ValueKey<String>('webhooks-list'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(
          '${l10n.webhookSettingsCaption} · ${l10n.webhookSettingsCount(entries.length)}',
          style: Theme.of(context).textTheme.labelLarge,
        ),
        for (final (int index, WebhookEntry entry) in entries.indexed)
          _WebhookCard(key: ValueKey<String>('webhook-$index'), entry: entry),
      ],
    );
  }
}

/// One entry: its name, then each of its facts with its help.
class _WebhookCard extends StatelessWidget {
  const _WebhookCard({required this.entry, super.key});

  final WebhookEntry entry;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return Card.outlined(
      margin: const EdgeInsets.symmetric(vertical: Tokens.spaceSm),
      child: ContentColumn(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            spacing: Tokens.spaceSm,
            children: <Widget>[
              const Icon(Icons.webhook),
              Expanded(child: Text(entry.label, style: Theme.of(context).textTheme.titleMedium)),
              HelpButton(tooltip: l10n.webhookSettingsLabel, body: l10n.webhookSettingsLabelTip),
            ],
          ),
          _Fact(l10n.webhookSettingsOrigin, l10n.webhookSettingsOriginTip, entry.origin),
          _Fact(
            l10n.webhookSettingsPathPrefix,
            l10n.webhookSettingsPathPrefixTip,
            entry.pathPrefix,
          ),
          _Fact(
            l10n.webhookSettingsHeaders,
            l10n.webhookSettingsHeadersTip,
            entry.headers.isEmpty ? l10n.webhookSettingsNoHeaders : entry.headers.join(', '),
          ),
        ],
      ),
    );
  }
}

/// One fact of an entry: its label with its help, and its value — selectable, to copy an address.
class _Fact extends StatelessWidget {
  const _Fact(this.label, this.tip, this.value);

  final String label;
  final String tip;
  final String value;

  @override
  Widget build(BuildContext context) {
    final TextTheme text = Theme.of(context).textTheme;

    return Row(
      children: <Widget>[
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(label, style: text.labelMedium),
              SelectableText(value, style: text.bodyMedium?.copyWith(fontFamily: 'monospace')),
            ],
          ),
        ),
        HelpButton(tooltip: label, body: tip),
      ],
    );
  }
}
