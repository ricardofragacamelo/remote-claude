/// A line said above the flow — read only, offline —, spaced as the screen's edges are.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/note_line.dart';

/// The line [text], announced as it appears when [live].
class FlowNote extends StatelessWidget {
  const FlowNote(this.text, {super.key, this.live = false});

  final String text;
  final bool live;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceMd),
    child: Semantics(liveRegion: live, child: NoteLine(text)),
  );
}
