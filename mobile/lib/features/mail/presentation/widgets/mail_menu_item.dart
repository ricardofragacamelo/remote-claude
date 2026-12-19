/// The entry of the email screen in the side menu (plan 37, B-17).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// "Email and webhooks".
class MailMenuItem extends StatelessWidget {
  const MailMenuItem({super.key});

  @override
  Widget build(BuildContext context) => SideMenuItem(
    icon: const Icon(Icons.mail_outline),
    label: AppLocalizations.of(context).mailScreenTitle,
    onTap: () => unawaited(context.push(mailRoute)),
  );
}
