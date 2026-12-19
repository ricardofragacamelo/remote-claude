/// The mail repository: the state of the mail, the test, and the webhooks, as entities.
library;

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/mail/data/datasources/mail_api_data_source.dart';
import 'package:remote_claude/features/mail/data/mappers/mail_mapper.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/domain/repositories/mail_repository.dart';

/// [MailRepository] over the backend's HTTP API.
class MailRepositoryImpl implements MailRepository {
  const MailRepositoryImpl(this._api);

  final MailApiDataSource _api;

  @override
  Future<MailStatus> status() async =>
      mailStatusFrom(await _api.status()) ??
      (throw const UnexpectedFailure(traceId: unknownTraceId));

  @override
  Future<void> sendTest() async {
    await _api.sendTest();
  }

  @override
  Future<List<WebhookEntry>> webhooks() async =>
      webhooksFrom(await _api.webhooks()) ??
      (throw const UnexpectedFailure(traceId: unknownTraceId));
}
