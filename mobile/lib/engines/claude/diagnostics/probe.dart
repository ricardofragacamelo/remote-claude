/// The active probe of Claude (plan 18, B-26, B-45, D-14): `POST /engines/claude/diagnostics/probe`
/// — one real minimal prompt, for an operator, one at a time, paced, and in the trail. It is the one
/// thing of the health screen that spends the account's quota, and only on a tap.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/network/api_client.dart';
import 'package:remote_claude/core/network/api_client_provider.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'probe.g.dart';

/// What the probe found — data of the answer, never an error.
class ProbeOutcome extends Equatable {
  const ProbeOutcome({
    required this.result,
    required this.latencyMs,
    this.model,
    this.costUsd,
    this.reason,
  });

  /// `ok`, `notLoggedIn`, `rateLimited` or `failed`.
  final String result;
  final int latencyMs;
  final String? model;
  final String? costUsd;
  final String? reason;

  @override
  List<Object?> get props => <Object?>[result, latencyMs, model, costUsd, reason];
}

/// Runs the probe over the one HTTP client.
class ProbeRepository {
  const ProbeRepository(this._api);

  final ApiClient _api;

  /// @throws [Failure] — `409` while another runs, `429` past three in ten minutes, `403` for
  ///   somebody who does not operate
  Future<ProbeOutcome> run() async {
    final Object? body = await _api.post('/engines/claude/diagnostics/probe');

    try {
      final ModelCheckOutcome outcome = ModelCheckOutcome.fromJson(body! as Map<String, Object?>);
      return ProbeOutcome(
        result: outcome.result,
        latencyMs: outcome.latencyMs,
        model: outcome.model,
        costUsd: outcome.costUsd,
        reason: outcome.reason,
      );
      // An answer of the wrong shape is the backend's to fix — never a crash of the screen.
      // ignore: avoid_catching_errors
    } on TypeError {
      throw const UnexpectedFailure(traceId: unknownTraceId);
    }
  }
}

/// The probe's edge of the backend.
@riverpod
ProbeRepository probeRepository(Ref ref) => ProbeRepository(ref.watch(apiClientProvider));

/// Where the probe stands on screen.
class ProbeState extends Equatable {
  const ProbeState({this.running = false, this.outcome, this.failure});

  final bool running;
  final ProbeOutcome? outcome;
  final Failure? failure;

  @override
  List<Object?> get props => <Object?>[running, outcome, failure];
}

/// One probe at a time from this screen — the backend holds one at a time for the whole machine.
@riverpod
class ProbeController extends _$ProbeController {
  @override
  ProbeState build() => const ProbeState();

  /// Runs the probe. A second tap while one runs does nothing.
  Future<void> run() async {
    if (state.running) {
      return;
    }
    state = const ProbeState(running: true);

    try {
      final ProbeOutcome outcome = await ref.read(probeRepositoryProvider).run();
      if (ref.mounted) {
        state = ProbeState(outcome: outcome);
      }
    } on Object catch (error) {
      if (ref.mounted) {
        state = ProbeState(failure: asFailure(error));
      }
    }
  }
}
