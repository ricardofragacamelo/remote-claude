// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'diagnostics_providers.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The routes of `/diagnostics/*`.

@ProviderFor(diagnosticsApiDataSource)
final diagnosticsApiDataSourceProvider = DiagnosticsApiDataSourceProvider._();

/// The routes of `/diagnostics/*`.

final class DiagnosticsApiDataSourceProvider
    extends
        $FunctionalProvider<
          DiagnosticsApiDataSource,
          DiagnosticsApiDataSource,
          DiagnosticsApiDataSource
        >
    with $Provider<DiagnosticsApiDataSource> {
  /// The routes of `/diagnostics/*`.
  DiagnosticsApiDataSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'diagnosticsApiDataSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$diagnosticsApiDataSourceHash();

  @$internal
  @override
  $ProviderElement<DiagnosticsApiDataSource> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DiagnosticsApiDataSource create(Ref ref) {
    return diagnosticsApiDataSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DiagnosticsApiDataSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DiagnosticsApiDataSource>(value),
    );
  }
}

String _$diagnosticsApiDataSourceHash() => r'7901ac9e04cc8073e31c8ac8919d4ff796f13063';

/// Where a file waits for the share sheet.

@ProviderFor(shareFolder)
final shareFolderProvider = ShareFolderProvider._();

/// Where a file waits for the share sheet.

final class ShareFolderProvider extends $FunctionalProvider<ShareFolder, ShareFolder, ShareFolder>
    with $Provider<ShareFolder> {
  /// Where a file waits for the share sheet.
  ShareFolderProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'shareFolderProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$shareFolderHash();

  @$internal
  @override
  $ProviderElement<ShareFolder> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ShareFolder create(Ref ref) {
    return shareFolder(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ShareFolder value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ShareFolder>(value),
    );
  }
}

String _$shareFolderHash() => r'd6c75746b19b564ec8b50009783bd785f9618624';

/// The log routes.

@ProviderFor(logsRepository)
final logsRepositoryProvider = LogsRepositoryProvider._();

/// The log routes.

final class LogsRepositoryProvider
    extends $FunctionalProvider<LogsRepository, LogsRepository, LogsRepository>
    with $Provider<LogsRepository> {
  /// The log routes.
  LogsRepositoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'logsRepositoryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$logsRepositoryHash();

  @$internal
  @override
  $ProviderElement<LogsRepository> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  LogsRepository create(Ref ref) {
    return logsRepository(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(LogsRepository value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<LogsRepository>(value),
    );
  }
}

String _$logsRepositoryHash() => r'20e00c442212307d3fb584211fd82bbbfcdee6b4';

/// The health routes.

@ProviderFor(healthRepository)
final healthRepositoryProvider = HealthRepositoryProvider._();

/// The health routes.

final class HealthRepositoryProvider
    extends $FunctionalProvider<HealthRepository, HealthRepository, HealthRepository>
    with $Provider<HealthRepository> {
  /// The health routes.
  HealthRepositoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'healthRepositoryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$healthRepositoryHash();

  @$internal
  @override
  $ProviderElement<HealthRepository> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  HealthRepository create(Ref ref) {
    return healthRepository(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(HealthRepository value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<HealthRepository>(value),
    );
  }
}

String _$healthRepositoryHash() => r'004f7d220d751153f46de48b38438ea22aff12ca';

/// The socket's edge for following the log.

@ProviderFor(logFollowWsDataSource)
final logFollowWsDataSourceProvider = LogFollowWsDataSourceProvider._();

/// The socket's edge for following the log.

final class LogFollowWsDataSourceProvider
    extends $FunctionalProvider<LogFollowWsDataSource, LogFollowWsDataSource, LogFollowWsDataSource>
    with $Provider<LogFollowWsDataSource> {
  /// The socket's edge for following the log.
  LogFollowWsDataSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'logFollowWsDataSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$logFollowWsDataSourceHash();

  @$internal
  @override
  $ProviderElement<LogFollowWsDataSource> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  LogFollowWsDataSource create(Ref ref) {
    return logFollowWsDataSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(LogFollowWsDataSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<LogFollowWsDataSource>(value),
    );
  }
}

String _$logFollowWsDataSourceHash() => r'9de5f0b4bcf64eaab51954f7865a654b502b896e';

/// The follow repository.

@ProviderFor(logFollowRepository)
final logFollowRepositoryProvider = LogFollowRepositoryProvider._();

/// The follow repository.

final class LogFollowRepositoryProvider
    extends $FunctionalProvider<LogFollowRepository, LogFollowRepository, LogFollowRepository>
    with $Provider<LogFollowRepository> {
  /// The follow repository.
  LogFollowRepositoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'logFollowRepositoryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$logFollowRepositoryHash();

  @$internal
  @override
  $ProviderElement<LogFollowRepository> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  LogFollowRepository create(Ref ref) {
    return logFollowRepository(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(LogFollowRepository value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<LogFollowRepository>(value),
    );
  }
}

String _$logFollowRepositoryHash() => r'5bee56b9086f2ecf4e97988b083f74aafdc69be6';

/// The system's share sheet.

@ProviderFor(sharer)
final sharerProvider = SharerProvider._();

/// The system's share sheet.

final class SharerProvider extends $FunctionalProvider<Sharer, Sharer, Sharer>
    with $Provider<Sharer> {
  /// The system's share sheet.
  SharerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sharerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sharerHash();

  @$internal
  @override
  $ProviderElement<Sharer> $createElement($ProviderPointer pointer) => $ProviderElement(pointer);

  @override
  Sharer create(Ref ref) {
    return sharer(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(Sharer value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<Sharer>(value));
  }
}

String _$sharerHash() => r'b94e9a4a7071cfaed335c6740f5d67c6dafdb410';

/// Reads the log, and steers its level.

@ProviderFor(readLogs)
final readLogsProvider = ReadLogsProvider._();

/// Reads the log, and steers its level.

final class ReadLogsProvider extends $FunctionalProvider<ReadLogs, ReadLogs, ReadLogs>
    with $Provider<ReadLogs> {
  /// Reads the log, and steers its level.
  ReadLogsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'readLogsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$readLogsHash();

  @$internal
  @override
  $ProviderElement<ReadLogs> $createElement($ProviderPointer pointer) => $ProviderElement(pointer);

  @override
  ReadLogs create(Ref ref) {
    return readLogs(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ReadLogs value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<ReadLogs>(value));
  }
}

String _$readLogsHash() => r'e8c8064fd724e4613054d865e6823b3c9d628aa0';

/// Follows the log live.

@ProviderFor(followLogs)
final followLogsProvider = FollowLogsProvider._();

/// Follows the log live.

final class FollowLogsProvider extends $FunctionalProvider<FollowLogs, FollowLogs, FollowLogs>
    with $Provider<FollowLogs> {
  /// Follows the log live.
  FollowLogsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'followLogsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$followLogsHash();

  @$internal
  @override
  $ProviderElement<FollowLogs> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  FollowLogs create(Ref ref) {
    return followLogs(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(FollowLogs value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<FollowLogs>(value));
  }
}

String _$followLogsHash() => r'17dd98cc829248ab56dc15fea69c84ce63e67638';

/// Reads the health, or checks again.

@ProviderFor(checkHealth)
final checkHealthProvider = CheckHealthProvider._();

/// Reads the health, or checks again.

final class CheckHealthProvider extends $FunctionalProvider<CheckHealth, CheckHealth, CheckHealth>
    with $Provider<CheckHealth> {
  /// Reads the health, or checks again.
  CheckHealthProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'checkHealthProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$checkHealthHash();

  @$internal
  @override
  $ProviderElement<CheckHealth> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  CheckHealth create(Ref ref) {
    return checkHealth(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(CheckHealth value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<CheckHealth>(value),
    );
  }
}

String _$checkHealthHash() => r'80b0b41b9121efad8b8c68fbdb9f8ebe76f71add';
