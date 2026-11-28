/// Puts "see in the logs" in the common error state of the whole app — only for an operator (plan
/// 18, B-40, D-54, S-142).
///
/// Asked only with somebody signed in — before that the backend would refuse it —, and while the
/// answer is not "operator", or did not come, an error only copies its trace.
library;

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/trace_link.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/log_capabilities_controller.dart';

/// [child], under the way to a trace's lines when the person operates the installation.
class OperatorTraceLinks extends ConsumerWidget {
  const OperatorTraceLinks({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) => TraceLinkScope(
    destination: ref.watch(operatesInstallationProvider) ? logsRouteForTrace : null,
    child: child,
  );
}
