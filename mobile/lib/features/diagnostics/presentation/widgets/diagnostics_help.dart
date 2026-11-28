/// The `?` of the logs and the health screens: their help, in sections, in a sheet (plan 18, B-41).
///
/// The core's `HelpButton` takes one body; these two screens say more — one part per check, the
/// public `GET /health`, the report, this phone, the redaction —, each under its heading.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/message_strip.dart';

/// Opens [sections] — a heading and a body each — in a sheet. [tooltip] is how the icon is announced.
class DiagnosticsHelp extends StatelessWidget {
  const DiagnosticsHelp({required this.tooltip, required this.sections, super.key});

  final String tooltip;
  final List<(String, String)> Function(BuildContext context) sections;

  @override
  Widget build(BuildContext context) => IconButton(
    onPressed: () => unawaited(_open(context)),
    icon: const Icon(Icons.help_outline),
    tooltip: tooltip,
  );

  Future<void> _open(BuildContext context) => showSheet<void>(context, (BuildContext sheet) {
    final List<Widget> parts = <Widget>[];
    for (final (String heading, String body) in sections(sheet)) {
      parts.addAll(<Widget>[
        Semantics(header: true, child: Text(heading, style: Theme.of(sheet).textTheme.titleSmall)),
        const SizedBox(height: Tokens.spaceSm),
        Text(body),
        const SizedBox(height: Tokens.spaceMd),
      ]);
    }
    return ListView(
      shrinkWrap: true,
      padding: const EdgeInsets.all(Tokens.spaceMd),
      children: parts,
    );
  });
}
