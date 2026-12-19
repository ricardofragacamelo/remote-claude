/// Wiring of the mail feature: its composition root (plan 37, B-17).
///
/// Same reason as the auth feature's — see `auth_providers.dart`.
library;

import 'package:remote_claude/core/network/api_client_provider.dart';
import 'package:remote_claude/features/mail/data/datasources/mail_api_data_source.dart';
import 'package:remote_claude/features/mail/data/repositories/mail_repository_impl.dart';
import 'package:remote_claude/features/mail/domain/repositories/mail_repository.dart';
import 'package:remote_claude/features/mail/domain/usecases/list_webhooks.dart';
import 'package:remote_claude/features/mail/domain/usecases/read_mail_status.dart';
import 'package:remote_claude/features/mail/domain/usecases/send_test_mail.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'mail_providers.g.dart';

/// The mail's edge of the backend.
@Riverpod(keepAlive: true)
MailApiDataSource mailApiDataSource(Ref ref) => HttpMailApiDataSource(ref.watch(apiClientProvider));

/// The mail repository.
@Riverpod(keepAlive: true)
MailRepository mailRepository(Ref ref) => MailRepositoryImpl(ref.watch(mailApiDataSourceProvider));

/// Reads the state of the mail.
@Riverpod(keepAlive: true)
ReadMailStatus readMailStatus(Ref ref) => ReadMailStatus(ref.watch(mailRepositoryProvider));

/// Sends the test email.
@Riverpod(keepAlive: true)
SendTestMail sendTestMail(Ref ref) => SendTestMail(ref.watch(mailRepositoryProvider));

/// Lists the webhooks.
@Riverpod(keepAlive: true)
ListWebhooks listWebhooks(Ref ref) => ListWebhooks(ref.watch(mailRepositoryProvider));
