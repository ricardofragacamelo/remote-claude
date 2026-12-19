/// The email screen's routes, as the app reaches them (plan 37, B-17): the state of the mail, the
/// test and the webhooks — each body read as entities, a body it cannot read an unexpected failure,
/// a refusal its own, and every request with the language of the app.
library;

import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/mail/data/datasources/mail_api_data_source.dart';
import 'package:remote_claude/features/mail/data/mappers/mail_mapper.dart';
import 'package:remote_claude/features/mail/data/repositories/mail_repository_impl.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/domain/usecases/list_webhooks.dart';
import 'package:remote_claude/features/mail/domain/usecases/read_mail_status.dart';
import 'package:remote_claude/features/mail/domain/usecases/send_test_mail.dart';

import '../../../support/fakes/fake_mail_repository.dart';
import '../../../support/fakes/http_client.dart';

void main() {
  late ScriptedHttp http;

  setUp(() => http = ScriptedHttp());
  tearDown(() => http.dispose());

  MailRepositoryImpl repository() => MailRepositoryImpl(HttpMailApiDataSource(http.client));

  String lastPath() => http.adapter.requests.last.uri.path;
  String lastMethod() => http.adapter.requests.last.method;

  group('the state of the mail', () {
    test('reads it on, with the address and the last test', () async {
      http.adapter.body = jsonEncode(<String, Object?>{
        'configured': true,
        'address': 'ana@example.com',
        'lastTestAt': '2026-12-18T09:30:00.000Z',
      });

      final MailStatus status = await repository().status();

      expect(lastMethod(), 'GET');
      expect(lastPath(), '/mail/status');
      expect(
        status,
        MailStatus(
          configured: true,
          address: 'ana@example.com',
          lastTestAt: DateTime.utc(2026, 12, 18, 9, 30),
        ),
      );
    });

    test('reads it off, with no address and never tested', () async {
      http.adapter.body = jsonEncode(<String, Object?>{
        'configured': false,
        'address': null,
        'lastTestAt': null,
      });

      expect(await repository().status(), const MailStatus(configured: false));
    });

    test('a last test that does not read is said as never', () {
      expect(
        mailStatusFrom(<String, Object?>{
          'configured': true,
          'address': 'a@b.c',
          'lastTestAt': 'yesterday',
        })?.lastTestAt,
        isNull,
      );
    });

    test('a body it cannot read is an unexpected failure', () async {
      http.adapter.body = jsonEncode(<String, Object?>{'configured': 'yes'});
      await expectLater(repository().status(), throwsA(isA<UnexpectedFailure>()));

      http.adapter.body = jsonEncode(<Object?>[]);
      await expectLater(repository().status(), throwsA(isA<UnexpectedFailure>()));
    });
  });

  group('the test email', () {
    test('posts to the test route with the language of the app, and takes the 202', () async {
      http.adapter
        ..status = 202
        ..body = '';

      await repository().sendTest();

      expect(lastMethod(), 'POST');
      expect(lastPath(), '/mail/test');
      expect(http.adapter.requests.last.headers['Accept-Language'], isNotNull);
    });

    test('a refusal arrives as its code, with its parameters', () async {
      http.adapter
        ..status = 429
        ..body = jsonEncode(<String, Object?>{
          'error': <String, Object?>{
            'code': 'RATE_LIMITED',
            'messageKey': 'common.error.rateLimited',
            'params': <String, Object?>{'retryAfterSeconds': 17},
            'traceId': 'trace-1',
          },
        });

      await expectLater(
        repository().sendTest(),
        throwsA(
          isA<Failure>()
              .having((Failure f) => f.code, 'code', 'RATE_LIMITED')
              .having((Failure f) => f.params['retryAfterSeconds'], 'retryAfterSeconds', '17'),
        ),
      );
    });
  });

  group('the webhooks', () {
    test('reads each entry with the names of its headers, and none', () async {
      http.adapter.body = jsonEncode(<String, Object?>{
        'entries': <Object?>[
          <String, Object?>{
            'label': 'CI',
            'origin': 'https://ci.example.com',
            'pathPrefix': '/hooks/',
            'headers': <String>['Authorization'],
          },
        ],
      });

      final List<WebhookEntry> entries = await repository().webhooks();

      expect(lastPath(), '/webhooks/allowlist');
      expect(entries, const <WebhookEntry>[
        WebhookEntry(
          label: 'CI',
          origin: 'https://ci.example.com',
          pathPrefix: '/hooks/',
          headers: <String>['Authorization'],
        ),
      ]);

      http.adapter.body = jsonEncode(<String, Object?>{'entries': <Object?>[]});
      expect(await repository().webhooks(), isEmpty);
    });

    test('never carries a header value, even one a server should not have sent', () {
      final List<WebhookEntry>? entries = webhooksFrom(<String, Object?>{
        'entries': <Object?>[
          <String, Object?>{
            'label': 'CI',
            'origin': 'https://ci.example.com',
            'pathPrefix': '/hooks/',
            'headers': <String>['Authorization'],
            'values': <String, Object?>{'Authorization': 'Bearer s3cret'},
          },
        ],
      });

      expect(entries!.single.headers, <String>['Authorization']);
      expect(entries.single.props.toString(), isNot(contains('s3cret')));
    });

    test('a body it cannot read is an unexpected failure', () async {
      http.adapter.body = jsonEncode(<String, Object?>{'entries': 'none'});
      await expectLater(repository().webhooks(), throwsA(isA<UnexpectedFailure>()));
    });
  });

  group('the use cases', () {
    test('each asks the repository once, and answers what it answered', () async {
      final FakeMailRepository fake = FakeMailRepository();

      expect(await ReadMailStatus(fake)(), fake.mail);
      expect(await ListWebhooks(fake)(), fake.entries);
      await SendTestMail(fake)();

      expect((fake.statusReads, fake.webhookReads, fake.tests), (1, 1, 1));
      expect(testMailIntervalSeconds, 30);
    });
  });
}
