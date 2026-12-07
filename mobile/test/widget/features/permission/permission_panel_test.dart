/// The questions of a session, each a panel wired to the controller, the device, the connection and
/// the lock — what a person actually taps, wherever the card stands (inline in the conversation since
/// plan 10, B-20; on the screen a notification opens).
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/device/device.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_event.dart';
import 'package:remote_claude/features/permission/domain/repositories/approval_lock.dart';
import 'package:remote_claude/features/permission/permission.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/permissions.dart';
import '../../../support/builders/tools.dart';
import '../../../support/fakes/fake_permission_repository.dart';
import '../../../support/fakes/stub_device_controller.dart';
import '../../../support/pump_app.dart';

void main() {
  late AppLocalizations l10n;
  late FakePermissionRepository repository;
  late FakeApprovalLock lock;

  setUpAll(() async {
    l10n = await englishCatalogue();
  });

  Future<void> pumpQueue(
    WidgetTester tester, {
    DeviceStatus device = DeviceStatus.approved,
    ConnectionStatus connection = ConnectionStatus.ready,
    bool hasLock = true,
  }) async {
    repository = FakePermissionRepository();
    lock = FakeApprovalLock(available: hasLock);

    await tester.pumpApp(
      const SingleChildScrollView(child: _Panels()),
      overrides: <Override>[
        ...permissionOverrides(repository: repository, lock: lock, clock: () => t0),
        deviceControllerAnswering(
          AsyncValue<RegisteredDevice?>.data(aRegisteredDevice(status: device)),
        ),
        connectionStatusProvider.overrideWith(
          (Ref ref) => Stream<ConnectionStatus>.value(connection),
        ),
      ],
    );
    await tester.pumpAndSettle();
  }

  Future<void> ask(WidgetTester tester, PermissionRequest request) async {
    repository.feed.emit(asked(request));
    await tester.pumpAndSettle();
  }

  bool enabled(WidgetTester tester, String label) =>
      tester
          .widget<ButtonStyleButton>(
            find
                .ancestor(of: find.text(label), matching: find.bySubtype<ButtonStyleButton>())
                .first,
          )
          .onPressed !=
      null;

  testWidgets('nothing asked and nothing decided is nothing on screen', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);

    expect(find.byType(PermissionPanel), findsNothing);
  });

  testWidgets('a question arriving is a card, with the exact command', (WidgetTester tester) async {
    await pumpQueue(tester);

    await ask(tester, aPermissionRequest());

    expect(find.byType(PermissionPanel), findsOneWidget);
    expect(find.text('rm -rf build/'), findsOneWidget);
  });

  testWidgets('refusing sends the refusal', (WidgetTester tester) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());

    await tester.tap(find.text(l10n.permissionDeny));
    await tester.pumpAndSettle();

    expect(repository.feed.answers.single.decision, PermissionDecision.deny);
    expect(find.text(l10n.permissionSending), findsOneWidget);
  });

  // S-41, through the whole wiring: one tap arms, the second step sends.
  testWidgets('a destructive yes takes the second step, then the lock, then leaves', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());

    await tester.tap(find.text(l10n.permissionScopeOnce));
    await tester.pumpAndSettle();
    expect(repository.feed.answers, isEmpty);
    expect(find.text(l10n.permissionConfirmTitle), findsOneWidget);

    await tester.tap(find.text(l10n.permissionConfirmAction));
    await tester.pumpAndSettle();

    expect(lock.asked, <String>[l10n.permissionLockReason]);
    expect(repository.feed.answers.single.decision, PermissionDecision.allow);
  });

  // S-43 — the fingerprint was refused: nothing leaves, and the card says so.
  testWidgets('a refused fingerprint does not approve', (WidgetTester tester) async {
    await pumpQueue(tester);
    lock.verdict = LockVerdict.refused;
    await ask(tester, aPermissionRequest(riskHint: RiskHint.write));

    await tester.tap(find.text(l10n.permissionScopeOnce));
    await tester.pumpAndSettle();

    expect(repository.feed.answers, isEmpty);
    expect(find.text(l10n.permissionLockRefused), findsOneWidget);
    expect(enabled(tester, l10n.permissionScopeOnce), isTrue);
  });

  // S-44 — with no biometrics the prompt still stands between the tap and the yes: the device PIN
  // answers it, and nothing leaves without that answer.
  testWidgets('with only a PIN, the yes still waits for the prompt', (WidgetTester tester) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest(riskHint: RiskHint.write));

    await tester.tap(find.text(l10n.permissionScopeOnce));
    await tester.pumpAndSettle();

    expect(lock.asked, hasLength(1));
    expect(repository.feed.answers, hasLength(1));
  });

  // S-83 — no lock at all: the card says why, and refusing is still there.
  testWidgets('a phone with no lock refuses to approve, and says why', (WidgetTester tester) async {
    await pumpQueue(tester, hasLock: false);
    await ask(tester, aPermissionRequest(riskHint: RiskHint.write));

    expect(enabled(tester, l10n.permissionScopeOnce), isFalse);
    expect(enabled(tester, l10n.permissionDeny), isTrue);
    expect(find.text(l10n.permissionNoLockTitle), findsOneWidget);
  });

  // S-48 — two taps are one answer.
  testWidgets('a double tap sends one answer', (WidgetTester tester) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());

    await tester.tap(find.text(l10n.permissionDeny));
    await tester.tap(find.text(l10n.permissionDeny), warnIfMissed: false);
    await tester.pumpAndSettle();

    expect(repository.feed.answers, hasLength(1));
  });

  // S-87 — the answer did not leave, the card says so, and it can be tried again.
  testWidgets('an answer that did not leave says so and can be tried again', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());
    repository.feed.connected = false;

    await tester.tap(find.text(l10n.permissionDeny));
    await tester.pumpAndSettle();

    expect(find.text(l10n.permissionNotSent), findsOneWidget);
    expect(enabled(tester, l10n.permissionDeny), isTrue);
  });

  // S-49 — answered in the browser: the card goes on its own, saying where.
  testWidgets('a request answered in the browser leaves, saying so', (WidgetTester tester) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());

    repository.feed.emit(settled('request-1', origin: AnswerOrigin.web));
    await tester.pumpAndSettle();

    expect(find.text('rm -rf build/'), findsNothing);
    expect(find.text(l10n.permissionOutcomeAllowedWeb), findsOneWidget);
  });

  testWidgets('plan 23 · S-93 · a request Permitir tudo answered says so', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());

    repository.feed.emit(
      settled('request-1', auto: true, origin: AnswerOrigin.unknown, via: AnswerVia.allowAll),
    );
    await tester.pumpAndSettle();

    expect(find.text(l10n.permissionOutcomeAllowedByAllowAll), findsOneWidget);
  });

  testWidgets('plan 23 · S-93 · a rule that refused still says it was a rule', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());

    repository.feed.emit(
      settled(
        'request-1',
        decision: PermissionDecision.deny,
        auto: true,
        origin: AnswerOrigin.unknown,
        via: AnswerVia.rule,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text(l10n.permissionOutcomeRefusedByRule), findsOneWidget);
  });

  testWidgets('plan 28 · B-26 · a call the read-only mode refused says so, not a rule', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());

    repository.feed.emit(
      settled(
        'request-1',
        decision: PermissionDecision.deny,
        auto: true,
        origin: AnswerOrigin.unknown,
        via: AnswerVia.readOnly,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text(l10n.permissionRefusedReadOnly), findsOneWidget);
    expect(find.text(l10n.permissionOutcomeRefusedByRule), findsNothing);
  });

  for (final (
        String name,
        PermissionDecision decision,
        AnswerVia via,
        String Function(AppLocalizations) words,
      )
      in <(String, PermissionDecision, AnswerVia, String Function(AppLocalizations))>[
        (
          'the list of a workflow approved it',
          PermissionDecision.allow,
          AnswerVia.sessionPolicy,
          (AppLocalizations l) => l.permissionOutcomeAllowedBySessionPolicy,
        ),
        (
          'a session on rules alone refused it',
          PermissionDecision.deny,
          AnswerVia.rulesOnly,
          (AppLocalizations l) => l.permissionRefusedRulesOnly,
        ),
      ]) {
    testWidgets('plan 32 · B-27 · $name, and says so', (WidgetTester tester) async {
      await pumpQueue(tester);
      await ask(tester, aPermissionRequest());

      repository.feed.emit(
        settled(
          'request-1',
          decision: decision,
          auto: true,
          origin: AnswerOrigin.unknown,
          via: via,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(words(l10n)), findsOneWidget);
    });
  }

  testWidgets('plan 23 · S-91 · the reach chosen on the card leaves with the yes, past the lock', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);
    await ask(
      tester,
      aPermissionRequest(
        riskHint: RiskHint.write,
        description: 'git push | tail -5',
        reaches: const <RuleReach>[
          RuleReach(kind: RuleReachKind.exact, patterns: <String>['shell(git push | tail -5)']),
          RuleReach(
            kind: RuleReachKind.prefix,
            patterns: <String>['shell(git push:*)', 'shell(tail:*)'],
          ),
        ],
      ),
    );

    await tester.tap(find.text(l10n.permissionScopeSession));
    await tester.pumpAndSettle();

    expect(lock.asked, <String>[l10n.permissionLockReason]);
    expect(repository.feed.answers.single.scope, PermissionScope.session);
    expect(repository.feed.answers.single.reach, RuleReachKind.prefix);
  });

  // S-65 — more time moves the countdown; at the ceiling the action goes, with the reason.
  testWidgets('extending moves the countdown, and the ceiling takes the action away', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());

    await tester.tap(find.text(l10n.permissionExtend));
    repository.feed.emit(
      PermissionDeadlineMoved(
        requestId: 'request-1',
        expiresAt: t0.add(const Duration(minutes: 4)),
        remainingExtensions: 0,
      ),
    );
    await tester.pumpAndSettle();

    expect(repository.feed.extensions, <String>['request-1']);
    expect(find.text(l10n.permissionRemaining(240)), findsOneWidget);
    expect(find.text(l10n.permissionExtend), findsNothing);
    expect(find.text(l10n.permissionExtendExhausted), findsOneWidget);
  });

  testWidgets('an extension that could not leave says so', (WidgetTester tester) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());
    repository.feed.connected = false;

    await tester.tap(find.text(l10n.permissionExtend));
    await tester.pumpAndSettle();

    expect(find.text(l10n.permissionNotSent), findsOneWidget);
  });

  // S-66 — the refusal of an extension for something already over brings nothing back.
  testWidgets('extending something already answered does not bring the card back', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester);
    await ask(tester, aPermissionRequest());
    await tester.tap(find.text(l10n.permissionExtend));

    repository.feed
      ..emit(settled('request-1', origin: AnswerOrigin.web))
      ..emit(
        const PermissionExtensionRefused(requestId: 'request-1', refusal: ExtensionRefusal.over),
      );
    await tester.pumpAndSettle();

    expect(find.text('rm -rf build/'), findsNothing);
    expect(find.text(l10n.permissionOutcomeAllowedWeb), findsOneWidget);
  });

  // S-84 — a pending phone sees the question and cannot answer it, and is told why.
  testWidgets('a phone that is still pending sees the card, with the controls off', (
    WidgetTester tester,
  ) async {
    await pumpQueue(tester, device: DeviceStatus.pending);
    await ask(tester, aPermissionRequest());

    expect(find.text('rm -rf build/'), findsOneWidget);
    expect(enabled(tester, l10n.permissionDeny), isFalse);
    expect(find.text(l10n.permissionDeviceBlocked), findsOneWidget);
  });

  group('plan 28, B-20 · the plan is the interaction, by its kind', () {
    void tall(WidgetTester tester) {
      tester.view
        ..physicalSize = const Size(600, 2400)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
    }

    testWidgets('S-61 · an interaction of kind plan is the plan card, its markdown drawn', (
      WidgetTester tester,
    ) async {
      tall(tester);
      await pumpQueue(tester);
      // Whatever the call is, and whatever its input says: the card reads the interaction.
      await ask(
        tester,
        aPermissionRequest(
          call: aToolCall(rawInput: const <String, Object?>{'plan': 'not this'}),
          plan: const PlanInteraction(markdown: '## Steps\n1. Read', path: '/w/plan.md'),
          description: null,
          riskHint: RiskHint.read,
        ),
      );

      expect(find.text(l10n.permissionPlanTitle), findsOneWidget);
      expect(find.text('## Steps\n1. Read'), findsOneWidget);
      expect(find.textContaining('not this'), findsNothing);
    });

    testWidgets('S-61 · a call of kind plan with no plan interaction is the generic card', (
      WidgetTester tester,
    ) async {
      tall(tester);
      await pumpQueue(tester);
      await ask(
        tester,
        aPermissionRequest(
          call: planCall(rawInput: const <String, Object?>{'plan': 'raw'}),
          description: null,
          riskHint: RiskHint.read,
        ),
      );

      expect(find.text(l10n.permissionPlanTitle), findsNothing);
      expect(find.text(l10n.permissionPlanApprove), findsNothing);
    });

    // The backend sends a plan as `destructive`. Its card has no second step: one tap on approve
    // is the answer, and nothing is left armed with every button off.
    testWidgets('a destructive plan is approved in one tap, as the backend sends it', (
      WidgetTester tester,
    ) async {
      tall(tester);
      await pumpQueue(tester);
      await ask(
        tester,
        aPermissionRequest(
          call: planCall(),
          plan: const PlanInteraction(markdown: 'The plan'),
          description: null,
        ),
      );

      await tester.tap(find.text(l10n.permissionPlanApprove));
      await tester.pumpAndSettle();

      expect(repository.feed.answers.single.decision, PermissionDecision.allow);
      expect(repository.feed.answers.single.scope, PermissionScope.once);
    });

    testWidgets('a destructive plan sent back keeps planning in one tap', (
      WidgetTester tester,
    ) async {
      tall(tester);
      await pumpQueue(tester);
      await ask(
        tester,
        aPermissionRequest(
          call: planCall(),
          plan: const PlanInteraction(markdown: 'The plan'),
          description: null,
        ),
      );

      await tester.enterText(find.byType(TextField), 'split step 2');
      await tester.tap(find.text(l10n.permissionPlanKeepPlanning));
      await tester.pumpAndSettle();

      expect(repository.feed.answers.single.decision, PermissionDecision.deny);
      expect(repository.feed.answers.single.reason, 'split step 2');
    });

    testWidgets('a plan approved on a phone with no lock says why it did not leave', (
      WidgetTester tester,
    ) async {
      tall(tester);
      await pumpQueue(tester, hasLock: false);
      await ask(
        tester,
        aPermissionRequest(
          call: planCall(),
          plan: const PlanInteraction(markdown: 'The plan'),
          description: null,
          riskHint: RiskHint.read,
        ),
      );

      await tester.tap(find.text(l10n.permissionPlanApprove));
      await tester.pumpAndSettle();

      expect(find.text(l10n.permissionNoLockTitle), findsOneWidget);
      expect(repository.feed.answers, isEmpty);
    });
  });

  // S-86 — offline: nothing that needs the network can be tapped, and the card says why.
  testWidgets('offline, the answers are off and the card says why', (WidgetTester tester) async {
    await pumpQueue(tester, connection: ConnectionStatus.reconnecting);
    await ask(tester, aPermissionRequest());

    expect(enabled(tester, l10n.permissionDeny), isFalse);
    expect(enabled(tester, l10n.permissionExtend), isFalse);
    expect(find.text(l10n.permissionOffline), findsOneWidget);
  });
}

/// The open questions of `session-1`, a panel each, and how the last one ended — what the
/// conversation draws in the place of each tool.
class _Panels extends ConsumerWidget {
  const _Panels();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final PermissionQueue queue = ref.watch(permissionQueueControllerProvider('session-1'));
    final PermissionOutcome? last = queue.lastOutcome;

    return Column(
      children: <Widget>[
        for (final PermissionCard card in queue.pending)
          PermissionPanel(
            key: ValueKey<String>(card.requestId),
            sessionId: 'session-1',
            card: card,
            now: queue.asOf ?? t0,
          ),
        if (last != null) PermissionOutcomeLine(outcome: last),
      ],
    );
  }
}
