/// Opening a page of the web, from the app, in the phone's own browser (plan 41, B-14; D-20).
///
/// The web is served at the same origin the app talks to, so a page of it is that origin and a path —
/// no other address is kept, and the person was already asked for this one.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';
import 'package:url_launcher/url_launcher.dart';

/// The address of [path] on the web of [config] — [path] starts with `/`.
Uri webAddressOf(AppConfig config, String path) => Uri.parse(config.apiBaseUrl).resolve(path);

/// Opens [address] in the browser; says so when nothing on the phone opens it.
Future<void> openOnWeb(BuildContext context, Uri address) async {
  bool opened;
  try {
    opened = await launchUrl(address, mode: LaunchMode.externalApplication);
  } on Exception {
    opened = false;
  }
  if (!opened && context.mounted) {
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(AppLocalizations.of(context).openOnWebFailed)));
  }
}
