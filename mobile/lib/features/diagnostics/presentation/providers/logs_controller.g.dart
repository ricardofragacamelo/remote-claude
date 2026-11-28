// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'logs_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The view of the backend's log, starting at [initial] — the filter the address carried.

@ProviderFor(LogsController)
final logsControllerProvider = LogsControllerFamily._();

/// The view of the backend's log, starting at [initial] — the filter the address carried.
final class LogsControllerProvider extends $NotifierProvider<LogsController, LogsBoard> {
  /// The view of the backend's log, starting at [initial] — the filter the address carried.
  LogsControllerProvider._({
    required LogsControllerFamily super.from,
    required LogFilter super.argument,
  }) : super(
         retry: null,
         name: r'logsControllerProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$logsControllerHash();

  @override
  String toString() {
    return r'logsControllerProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  LogsController create() => LogsController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(LogsBoard value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<LogsBoard>(value));
  }

  @override
  bool operator ==(Object other) {
    return other is LogsControllerProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$logsControllerHash() => r'50b5daed3eefd20b71904c1f6152546b903bc002';

/// The view of the backend's log, starting at [initial] — the filter the address carried.

final class LogsControllerFamily extends $Family
    with $ClassFamilyOverride<LogsController, LogsBoard, LogsBoard, LogsBoard, LogFilter> {
  LogsControllerFamily._()
    : super(
        retry: null,
        name: r'logsControllerProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The view of the backend's log, starting at [initial] — the filter the address carried.

  LogsControllerProvider call(LogFilter initial) =>
      LogsControllerProvider._(argument: initial, from: this);

  @override
  String toString() => r'logsControllerProvider';
}

/// The view of the backend's log, starting at [initial] — the filter the address carried.

abstract class _$LogsController extends $Notifier<LogsBoard> {
  late final _$args = ref.$arg as LogFilter;
  LogFilter get initial => _$args;

  LogsBoard build(LogFilter initial);
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<LogsBoard, LogsBoard>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<LogsBoard, LogsBoard>,
              LogsBoard,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, () => build(_$args));
  }
}

@ProviderFor(logFacets)
final logFacetsProvider = LogFacetsFamily._();

final class LogFacetsProvider
    extends $FunctionalProvider<AsyncValue<LogFacets>, LogFacets, FutureOr<LogFacets>>
    with $FutureModifier<LogFacets>, $FutureProvider<LogFacets> {
  LogFacetsProvider._({required LogFacetsFamily super.from, required LogFilter super.argument})
    : super(
        retry: _neverRetry,
        name: r'logFacetsProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$logFacetsHash();

  @override
  String toString() {
    return r'logFacetsProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<LogFacets> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<LogFacets> create(Ref ref) {
    final argument = this.argument as LogFilter;
    return logFacets(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is LogFacetsProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$logFacetsHash() => r'8db6f1c82863a78d721d8fb47e6eda2ab09184ec';

final class LogFacetsFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<LogFacets>, LogFilter> {
  LogFacetsFamily._()
    : super(
        retry: _neverRetry,
        name: r'logFacetsProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  LogFacetsProvider call(LogFilter filter) => LogFacetsProvider._(argument: filter, from: this);

  @override
  String toString() => r'logFacetsProvider';
}
