// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'trace_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(logTrace)
final logTraceProvider = LogTraceFamily._();

final class LogTraceProvider
    extends $FunctionalProvider<AsyncValue<TraceChain>, TraceChain, FutureOr<TraceChain>>
    with $FutureModifier<TraceChain>, $FutureProvider<TraceChain> {
  LogTraceProvider._({required LogTraceFamily super.from, required String super.argument})
    : super(
        retry: _neverRetry,
        name: r'logTraceProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$logTraceHash();

  @override
  String toString() {
    return r'logTraceProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<TraceChain> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<TraceChain> create(Ref ref) {
    final argument = this.argument as String;
    return logTrace(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is LogTraceProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$logTraceHash() => r'79ad1b605ff11b0e53efce56f8e9db59d02c2003';

final class LogTraceFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<TraceChain>, String> {
  LogTraceFamily._()
    : super(
        retry: _neverRetry,
        name: r'logTraceProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  LogTraceProvider call(String traceId) => LogTraceProvider._(argument: traceId, from: this);

  @override
  String toString() => r'logTraceProvider';
}
