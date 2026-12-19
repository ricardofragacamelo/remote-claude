/// The words of the schedule and of a failed delivery, in both languages (plan 37, B-17, S-100,
/// S-101): each reason of a miss, each channel and outcome of a delivery — one this build does not
/// know drawn generically, never by its raw name —, and the remediation that ignores it.
library;

import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

RunError _delivery(Map<String, String> params) =>
    RunError(kind: 'deliveryFailed', params: params, open: true);

void main() {
  for (final String locale in <String>['en', 'pt']) {
    test('every reason of a miss has its own word — $locale', () async {
      final AppLocalizations l10n = await AppLocalizations.delegate.load(Locale(locale));
      final List<String> words = <String>[
        for (final String reason in <String>[
          'backendDown',
          'concurrency',
          'paused',
          'rate',
          'workspaceBusy',
        ])
          missReasonText(l10n, reason),
      ];

      expect(words.toSet(), hasLength(5));
      expect(missReasonText(l10n, 'solarFlare'), l10n.workflowMissReasonUnknown);
      expect(words, isNot(contains(l10n.workflowMissReasonUnknown)));
    });

    test('every outcome of a delivery has its own words — $locale', () async {
      final AppLocalizations l10n = await AppLocalizations.delegate.load(Locale(locale));
      final List<String> lines = <String>[
        for (final String outcome in <String>[
          'refused',
          'unreachable',
          'timeout',
          'unknown',
          'refusedByPolicy',
          'responseTooLarge',
        ])
          deliveryText(l10n, _delivery(<String, String>{'channel': 'mail', 'outcome': outcome}))!,
      ];

      expect(lines.toSet(), hasLength(6));
      expect(
        lines.every((String line) => line.startsWith('${l10n.workflowDeliveryMail}: ')),
        isTrue,
      );
    });
  }

  test('the channel, the status the server answered, and an outcome it does not know', () async {
    final AppLocalizations l10n = await AppLocalizations.delegate.load(const Locale('en'));

    expect(
      deliveryText(
        l10n,
        _delivery(<String, String>{'channel': 'webhook', 'outcome': 'status', 'status': '502'}),
      ),
      'Webhook: the server answered 502',
    );
    expect(
      deliveryText(l10n, _delivery(<String, String>{'channel': 'mail', 'outcome': 'eaten'})),
      'Email: another failure (eaten)',
    );
    expect(
      deliveryText(l10n, _delivery(<String, String>{'channel': 'pigeon', 'outcome': 'timeout'})),
      'Delivery: no answer in time',
    );
  });

  test('no line for a notice — which names its channels — nor for another error', () async {
    final AppLocalizations l10n = await AppLocalizations.delegate.load(const Locale('en'));

    expect(deliveryText(l10n, _delivery(<String, String>{'channels': '[push]'})), isNull);
    expect(
      deliveryText(
        l10n,
        const RunError(kind: 'timeout', params: <String, String>{'channel': 'mail'}),
      ),
      isNull,
    );
  });

  test('the remediation that ignores a failed delivery has its own word', () async {
    final AppLocalizations en = await AppLocalizations.delegate.load(const Locale('en'));
    final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));

    expect(remediationText(en, 'ignoreAndContinue'), 'Ignore and continue');
    expect(remediationText(pt, 'ignoreAndContinue'), 'Ignorar e continuar');
    expect(en.workflowRunErrorDeliveryFailed, 'What this step sends could not be delivered.');
    expect(
      consequenceText(en, 'ignoreAndContinue'),
      'The step ends as skipped, nothing is sent, and the run goes on to the next step.',
    );
  });
}
