/// The email of the person (plan 37, B-17, S-102): whether the server sends mail, the address it
/// goes to — read-only, theirs and nobody else's —, the last test, and the test itself.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/core/widgets/failure_line.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/core/widgets/screen_context.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/presentation/providers/mail_controller.dart';
import 'package:remote_claude/features/mail/presentation/widgets/setting_fact.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The state of the mail, then the test.
class MailStatusCard extends StatelessWidget {
  const MailStatusCard({required this.status, super.key});

  final MailStatus status;

  @override
  Widget build(BuildContext context) {
    final String? address = status.address;
    final AppLocalizations l10n = context.l10n;
    final TextTheme text = context.theme.textTheme;
    final DateTime? lastTest = status.lastTestAt;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        SettingFact(
          label: l10n.mailSettingsStateLabel,
          tip: l10n.mailSettingsStateTip,
          value: _State(on: status.configured),
          below: <Widget>[
            NoteLine(status.configured ? l10n.mailSettingsOnHelp : l10n.mailSettingsMissingServer),
          ],
        ),
        SettingFact(
          label: l10n.mailSettingsAddressLabel,
          tip: l10n.mailSettingsAddressTip,
          value: address == null
              ? Text(l10n.mailSettingsNoAddress, style: text.bodyLarge)
              : SelectableText(
                  address,
                  key: const ValueKey<String>('mail-address'),
                  style: text.bodyLarge,
                ),
          below: <Widget>[
            if (address == null) NoteLine(l10n.mailSettingsMissingAddress),
            NoteLine(l10n.mailSettingsOnlyDestination),
          ],
        ),
        SettingFact(
          label: l10n.mailSettingsLastTestLabel,
          tip: l10n.mailSettingsLastTestTip,
          value: Text(
            lastTest == null ? l10n.mailSettingsNeverTested : dateAndTime(context, lastTest),
            key: const ValueKey<String>('mail-last-test'),
            style: text.bodyLarge,
          ),
        ),
        MailTestPanel(enabled: status.configured),
      ],
    );
  }
}

/// "On" or "Off", in words, icon and colour — never in colour alone.
class _State extends StatelessWidget {
  const _State({required this.on});

  final bool on;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ColorScheme colors = Theme.of(context).colorScheme;
    final Color color = on ? colors.primary : colors.error;

    return Row(
      key: const ValueKey<String>('mail-state'),
      spacing: Tokens.spaceSm,
      children: <Widget>[
        Icon(on ? Icons.check_circle_outline : Icons.cancel_outlined, color: color),
        Text(
          on ? l10n.mailSettingsOn : l10n.mailSettingsOff,
          style: Theme.of(context).textTheme.bodyLarge?.copyWith(color: color),
        ),
      ],
    );
  }
}

/// "Send a test email", what it came to, and the wait before another (S-102). Held while the server
/// has no mail server: what it would answer is already said above.
class MailTestPanel extends ConsumerWidget {
  const MailTestPanel({required this.enabled, super.key});

  final bool enabled;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final MailTest test = ref.watch(mailTestControllerProvider);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Semantics(
          hint: l10n.mailSettingsTestTip,
          child: FilledButton.icon(
            key: const ValueKey<String>('mail-test-send'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)),
            icon: const Icon(Icons.send_outlined),
            label: Text(_buttonText(l10n, test)),
            onPressed: enabled && test.canSend
                ? () => unawaited(ref.read(mailTestControllerProvider.notifier).send())
                : null,
          ),
        ),
        NoteLine(l10n.mailSettingsTestTip),
        _Outcome(test: test),
      ],
    );
  }

  String _buttonText(AppLocalizations l10n, MailTest test) {
    if (test.sending) {
      return l10n.mailSettingsTestSending;
    }
    return test.wait > 0 ? l10n.mailSettingsTestWait('${test.wait}') : l10n.mailSettingsTestSend;
  }
}

/// What the last test came to — taken, to wait for, or refused in the server's words.
class _Outcome extends StatelessWidget {
  const _Outcome({required this.test});

  final MailTest test;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? sentTo = test.sentTo;

    return KeyedSubtree(
      key: const ValueKey<String>('mail-test-result'),
      child: switch (test) {
        MailTest(:final failure?) => FailureLine(failure: failure),
        MailTest(rateLimited: true) => Semantics(
          liveRegion: true,
          child: NoteLine(l10n.mailSettingsTestRateLimited('${test.wait}')),
        ),
        _ when sentTo != null => Semantics(
          liveRegion: true,
          child: NoteLine(l10n.mailSettingsTestSent(sentTo)),
        ),
        _ => const SizedBox.shrink(),
      },
    );
  }
}
