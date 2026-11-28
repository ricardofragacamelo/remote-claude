/// The backend's level in execution, for an operator (plan 18, B-40, D-06, S-143).
///
/// No deadline: a raised level stays until somebody puts it back or the backend restarts — the
/// screen says so, permanently, while it is raised. Every change is the backend's to put in the trail.
library;

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/log_capabilities_controller.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'backend_level_controller.g.dart';

/// The level now, and the way to change it.
/// Never asked again on its own: the screen says what failed and offers "try again" — Riverpod would
/// otherwise retry a failed provider by default, behind the person's back.
Duration? _neverRetry(int retryCount, Object error) => null;

@Riverpod(retry: _neverRetry)
class BackendLevelController extends _$BackendLevelController {
  @override
  Future<BackendLevel> build() => ref.watch(readLogsProvider).level();

  /// The backend at [level]. Answers why it did not change, or `null` when it did.
  Future<Failure?> raise(LogLevel level) =>
      _change(() => ref.read(readLogsProvider).setLevel(level));

  /// The backend back at `LOG_LEVEL`.
  Future<Failure?> revert() => _change(() => ref.read(readLogsProvider).revertLevel());

  Future<Failure?> _change(Future<BackendLevel> Function() change) async {
    try {
      final BackendLevel level = await change();
      if (ref.mounted) {
        state = AsyncValue<BackendLevel>.data(level);
        // The capabilities carry the level too — the badge of the entry reads them.
        ref.read(logCapabilitiesControllerProvider.notifier).refresh();
      }
      return null;
    } on Object catch (error) {
      return asFailure(error);
    }
  }
}
