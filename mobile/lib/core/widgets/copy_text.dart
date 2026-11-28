/// Copies a text and says so — the one way the app copies: a message, a trace, a line of the log.
///
/// Three screens wrote the same four lines before the duplication gate objected (plan 18, F4).
library;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Puts [text] on the clipboard, then shows [said] — the messenger is taken before the wait, so a
/// screen that went meanwhile is not asked for one.
Future<void> copyAndSay(BuildContext context, String text, String said) async {
  final ScaffoldMessengerState? messenger = ScaffoldMessenger.maybeOf(context);
  await Clipboard.setData(ClipboardData(text: text));
  messenger?.showSnackBar(SnackBar(content: Text(said)));
}
