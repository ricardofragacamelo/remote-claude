/// The frame every workflow screen shares (plan 32, B-41, B-42): the bar with its help — naming the
/// agent by `{agent}`, never an engine —, the four states of what it reads, and the reading again
/// when the app comes back from the background (S-209).
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/agent_names.dart';
import 'package:remote_claude/core/widgets/app_screen.dart';
import 'package:remote_claude/core/widgets/failure_line.dart';
import 'package:remote_claude/core/widgets/help_button.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// A workflow screen showing [value].
class WorkflowScreen<T> extends StatefulWidget {
  const WorkflowScreen({
    required this.title,
    required this.help,
    required this.value,
    required this.labels,
    required this.builder,
    super.key,
    this.actions = const <Widget>[],
    this.isEmpty,
    this.onRetry,
    this.onLifecycle,
  });

  final String title;

  /// The help of the screen, with the agent's name.
  final String Function(String agent) help;

  /// What the bar offers before the help.
  final List<Widget> actions;
  final AsyncValue<T> value;
  final LoadedLabels labels;
  final Widget Function(T value) builder;
  final bool Function(T value)? isEmpty;
  final VoidCallback? onRetry;

  /// Told of each move of the app in its lifecycle — what reads the screen again on return.
  final ValueChanged<AppLifecycleState>? onLifecycle;

  @override
  State<WorkflowScreen<T>> createState() => _WorkflowScreenState<T>();
}

class _WorkflowScreenState<T> extends State<WorkflowScreen<T>> {
  late final AppLifecycleListener _lifecycle;

  @override
  Widget build(BuildContext context) => AppScreen(
    title: widget.title,
    actions: <Widget>[
      ...widget.actions,
      HelpButton(
        tooltip: AppLocalizations.of(context).workflowsHelpOpen,
        body: widget.help(agentNameIn(context)),
      ),
    ],
    body: LoadedView<T>(
      value: widget.value,
      labels: widget.labels,
      isEmpty: widget.isEmpty,
      onRetry: widget.onRetry,
      builder: widget.builder,
    ),
  );

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onStateChange: (AppLifecycleState lifecycle) => widget.onLifecycle?.call(lifecycle),
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }
}

/// The last change the server refused, in words, under what it was about — nothing while there is none.
class RefusalLine extends StatelessWidget {
  const RefusalLine({required this.failure, super.key});

  final Failure? failure;

  @override
  Widget build(BuildContext context) {
    final Failure? refused = failure;
    return refused == null
        ? const SizedBox.shrink()
        : Padding(
            padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceMd),
            child: FailureLine(failure: refused),
          );
  }
}
