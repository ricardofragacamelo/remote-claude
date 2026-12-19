/// One fact of the email screen: what it is, with its help one tap away, and what it says now —
/// the web's tooltip, as the phone says it: a sheet, and the name a screen reader reads (plan 37,
/// B-17).
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/help_button.dart';

/// [label] with its [tip], then [value] and, under it, what it means.
class SettingFact extends StatelessWidget {
  const SettingFact({
    required this.label,
    required this.tip,
    required this.value,
    super.key,
    this.below = const <Widget>[],
  });

  final String label;

  /// What the fact is, opened from the `?` beside its label.
  final String tip;

  final Widget value;

  /// What goes under the value — the explanation of the state it is in.
  final List<Widget> below;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    mainAxisSize: MainAxisSize.min,
    children: <Widget>[
      Row(
        children: <Widget>[
          Expanded(child: Text(label, style: Theme.of(context).textTheme.labelLarge)),
          HelpButton(tooltip: label, body: tip),
        ],
      ),
      value,
      ...below,
      const SizedBox(height: Tokens.spaceSm),
    ],
  );
}
