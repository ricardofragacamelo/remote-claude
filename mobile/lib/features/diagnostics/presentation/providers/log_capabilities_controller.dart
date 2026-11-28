/// Whether this person operates the installation (plan 18, B-37): the one route of the logs open to
/// everybody, and what decides whether a query or a follow is ever sent (S-137).
library;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/features/auth/auth.dart';
import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'log_capabilities_controller.g.dart';

/// The capabilities of whoever is signed in — read again when somebody else signs in.
/// Never asked again on its own: the screen says what failed and offers "try again" — Riverpod would
/// otherwise retry a failed provider by default, behind the person's back.
Duration? _neverRetry(int retryCount, Object error) => null;

@Riverpod(keepAlive: true, retry: _neverRetry)
class LogCapabilitiesController extends _$LogCapabilitiesController {
  @override
  Future<LogCapabilities> build() {
    // Another person, another answer: the role is the backend's, per `sub`, never the phone's.
    ref.watch(authControllerProvider.select((AsyncValue<AuthSession?> auth) => auth.value?.userId));
    return ref.watch(readLogsProvider).capabilities();
  }

  /// Asks again — the level and the buffer changed, or the first answer failed.
  void refresh() => ref.invalidateSelf();
}

/// Whether whoever is signed in operates the installation — `false` signed out, before the answer,
/// and when it did not come (D-54).
@riverpod
bool operatesInstallation(Ref ref) {
  final String? who = ref.watch(
    authControllerProvider.select((AsyncValue<AuthSession?> auth) => auth.value?.userId),
  );
  return who != null && (ref.watch(logCapabilitiesControllerProvider).value?.operator ?? false);
}

/// Whether the backend logs above its configured level — said to an operator only, on the entry of
/// "Logs and diagnostics", for as long as it lasts (D-06, S-143; the web's D-33).
@riverpod
bool backendLevelRaised(Ref ref) =>
    ref.watch(operatesInstallationProvider) &&
    (ref.watch(logCapabilitiesControllerProvider).value?.level?.isChanged ?? false);
