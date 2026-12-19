// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'mail_providers.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The mail's edge of the backend.

@ProviderFor(mailApiDataSource)
final mailApiDataSourceProvider = MailApiDataSourceProvider._();

/// The mail's edge of the backend.

final class MailApiDataSourceProvider
    extends $FunctionalProvider<MailApiDataSource, MailApiDataSource, MailApiDataSource>
    with $Provider<MailApiDataSource> {
  /// The mail's edge of the backend.
  MailApiDataSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'mailApiDataSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mailApiDataSourceHash();

  @$internal
  @override
  $ProviderElement<MailApiDataSource> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  MailApiDataSource create(Ref ref) {
    return mailApiDataSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(MailApiDataSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<MailApiDataSource>(value),
    );
  }
}

String _$mailApiDataSourceHash() => r'936fe1ecf3d4eb0ca9634b0035d0e67e697dab5b';

/// The mail repository.

@ProviderFor(mailRepository)
final mailRepositoryProvider = MailRepositoryProvider._();

/// The mail repository.

final class MailRepositoryProvider
    extends $FunctionalProvider<MailRepository, MailRepository, MailRepository>
    with $Provider<MailRepository> {
  /// The mail repository.
  MailRepositoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'mailRepositoryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mailRepositoryHash();

  @$internal
  @override
  $ProviderElement<MailRepository> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  MailRepository create(Ref ref) {
    return mailRepository(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(MailRepository value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<MailRepository>(value),
    );
  }
}

String _$mailRepositoryHash() => r'ed3c539f9177389d9d2c2360180f9414b3df6720';

/// Reads the state of the mail.

@ProviderFor(readMailStatus)
final readMailStatusProvider = ReadMailStatusProvider._();

/// Reads the state of the mail.

final class ReadMailStatusProvider
    extends $FunctionalProvider<ReadMailStatus, ReadMailStatus, ReadMailStatus>
    with $Provider<ReadMailStatus> {
  /// Reads the state of the mail.
  ReadMailStatusProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'readMailStatusProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$readMailStatusHash();

  @$internal
  @override
  $ProviderElement<ReadMailStatus> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ReadMailStatus create(Ref ref) {
    return readMailStatus(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ReadMailStatus value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ReadMailStatus>(value),
    );
  }
}

String _$readMailStatusHash() => r'607e26e63241e65549c512606f6702181f9b6668';

/// Sends the test email.

@ProviderFor(sendTestMail)
final sendTestMailProvider = SendTestMailProvider._();

/// Sends the test email.

final class SendTestMailProvider
    extends $FunctionalProvider<SendTestMail, SendTestMail, SendTestMail>
    with $Provider<SendTestMail> {
  /// Sends the test email.
  SendTestMailProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sendTestMailProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sendTestMailHash();

  @$internal
  @override
  $ProviderElement<SendTestMail> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  SendTestMail create(Ref ref) {
    return sendTestMail(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SendTestMail value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SendTestMail>(value),
    );
  }
}

String _$sendTestMailHash() => r'70c826c895c2249d89ddf80e2e7ace2c59eaaaab';

/// Lists the webhooks.

@ProviderFor(listWebhooks)
final listWebhooksProvider = ListWebhooksProvider._();

/// Lists the webhooks.

final class ListWebhooksProvider
    extends $FunctionalProvider<ListWebhooks, ListWebhooks, ListWebhooks>
    with $Provider<ListWebhooks> {
  /// Lists the webhooks.
  ListWebhooksProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'listWebhooksProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$listWebhooksHash();

  @$internal
  @override
  $ProviderElement<ListWebhooks> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ListWebhooks create(Ref ref) {
    return listWebhooks(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ListWebhooks value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ListWebhooks>(value),
    );
  }
}

String _$listWebhooksHash() => r'0c19658a9298df41d1a286413b4f3955689c10fb';
