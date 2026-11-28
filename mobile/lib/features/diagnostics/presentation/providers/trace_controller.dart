/// The chain of one `traceId`, for the trace screen (plan 18, B-40, S-142).
library;

import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/trace_chain.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'trace_controller.g.dart';

/// Every line the buffer holds of [traceId], by layer — empty for one nobody knows.
/// Never asked again on its own: the screen says what failed and offers "try again" — Riverpod would
/// otherwise retry a failed provider by default, behind the person's back.
Duration? _neverRetry(int retryCount, Object error) => null;

@Riverpod(retry: _neverRetry)
Future<TraceChain> logTrace(Ref ref, String traceId) async =>
    TraceChain.of(await ref.watch(readLogsProvider).trace(traceId));
