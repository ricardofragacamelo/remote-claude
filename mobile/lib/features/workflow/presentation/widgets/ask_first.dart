/// The question before something a workflow screen changes for good — turning one off, pausing them
/// all, stopping or aborting a run (S-210, S-214).
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/widgets/confirm_dialog.dart';

/// Asks [title] and [body]; `true` only when the person chose [confirm].
Future<bool> askFirst(
  BuildContext context, {
  required String title,
  required String body,
  required String keep,
  required String confirm,
  bool destructive = true,
}) async =>
    await showDialog<bool>(
      context: context,
      builder: (BuildContext _) => ConfirmDialog(
        title: title,
        body: body,
        keep: keep,
        confirm: confirm,
        destructive: destructive,
      ),
    ) ??
    false;
