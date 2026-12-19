// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'mail_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The state of the mail.

@ProviderFor(mailStatus)
final mailStatusProvider = MailStatusProvider._();

/// The state of the mail.

final class MailStatusProvider
    extends $FunctionalProvider<AsyncValue<MailStatus>, MailStatus, FutureOr<MailStatus>>
    with $FutureModifier<MailStatus>, $FutureProvider<MailStatus> {
  /// The state of the mail.
  MailStatusProvider._()
    : super(
        from: null,
        argument: null,
        retry: _neverRetry,
        name: r'mailStatusProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mailStatusHash();

  @$internal
  @override
  $FutureProviderElement<MailStatus> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<MailStatus> create(Ref ref) {
    return mailStatus(ref);
  }
}

String _$mailStatusHash() => r'e0119a7f895d9de017353e7d3810862549cfe5f3';

/// The webhooks the person may call.

@ProviderFor(webhookAllowlist)
final webhookAllowlistProvider = WebhookAllowlistProvider._();

/// The webhooks the person may call.

final class WebhookAllowlistProvider
    extends
        $FunctionalProvider<
          AsyncValue<List<WebhookEntry>>,
          List<WebhookEntry>,
          FutureOr<List<WebhookEntry>>
        >
    with $FutureModifier<List<WebhookEntry>>, $FutureProvider<List<WebhookEntry>> {
  /// The webhooks the person may call.
  WebhookAllowlistProvider._()
    : super(
        from: null,
        argument: null,
        retry: _neverRetry,
        name: r'webhookAllowlistProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$webhookAllowlistHash();

  @$internal
  @override
  $FutureProviderElement<List<WebhookEntry>> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<List<WebhookEntry>> create(Ref ref) {
    return webhookAllowlist(ref);
  }
}

String _$webhookAllowlistHash() => r'883ccfc84388b15602e4bbdd71885fcb95078579';

/// The test email: one at a time, then the wait — 30 s after one taken, the server's after a
/// `RATE_LIMITED`. A refusal is decided by its `code`, never by its status.

@ProviderFor(MailTestController)
final mailTestControllerProvider = MailTestControllerProvider._();

/// The test email: one at a time, then the wait — 30 s after one taken, the server's after a
/// `RATE_LIMITED`. A refusal is decided by its `code`, never by its status.
final class MailTestControllerProvider extends $NotifierProvider<MailTestController, MailTest> {
  /// The test email: one at a time, then the wait — 30 s after one taken, the server's after a
  /// `RATE_LIMITED`. A refusal is decided by its `code`, never by its status.
  MailTestControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'mailTestControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mailTestControllerHash();

  @$internal
  @override
  MailTestController create() => MailTestController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(MailTest value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<MailTest>(value));
  }
}

String _$mailTestControllerHash() => r'c20d4e4876a7dabc1ad53dc37db36eaa97517732';

/// The test email: one at a time, then the wait — 30 s after one taken, the server's after a
/// `RATE_LIMITED`. A refusal is decided by its `code`, never by its status.

abstract class _$MailTestController extends $Notifier<MailTest> {
  MailTest build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<MailTest, MailTest>;
    final element =
        ref.element
            as $ClassProviderElement<AnyNotifier<MailTest, MailTest>, MailTest, Object?, Object?>;
    return element.handleCreate(ref, build);
  }
}
