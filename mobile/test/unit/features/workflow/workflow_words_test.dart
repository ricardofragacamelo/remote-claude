/// The words of the workflows, in both languages (plan 32, S-217), and the reading of a workflow and
/// a run the screens draw by (S-210, S-211, S-213, S-214).
library;

import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_workflow_repository.dart';

void main() {
  group('S-217 · every word in both languages', () {
    for (final String locale in <String>['en', 'pt']) {
      test(locale, () async {
        final AppLocalizations l10n = await AppLocalizations.delegate.load(Locale(locale));
        final Set<String> words = <String>{
          for (final WorkflowItem item in <WorkflowItem>[
            aWorkflow(),
            aWorkflow(latestVersion: 2),
            aWorkflow(activeVersion: null),
            aWorkflow(activeVersion: null, valid: false),
          ])
            workflowStateText(l10n, item),
          for (final RunStatus status in RunStatus.values) runStatusText(l10n, status),
          for (final StepStatus status in StepStatus.values) stepStatusText(l10n, status),
          for (final RunControl control in RunControl.values) controlText(l10n, control),
          for (final String action in <String>[
            'retry',
            'stop',
            'raiseLimitAndContinue',
            'resumeConversation',
            'resumeWithOldVersion',
            'future',
          ])
            remediationText(l10n, action),
        };
        // Four states, nine statuses (the step's repeat some of them), five controls, six remedies.
        expect(words.length, greaterThanOrEqualTo(4 + 9 + 5 + 6));
        expect(words.every((String word) => word.isNotEmpty), isTrue);

        final Set<String> errors = <String>{
          for (final String kind in <String>[
            'sessionFailed',
            'invalidOutput',
            'permissionDenied',
            'limitExceeded',
            'timeout',
            'interrupted',
            'noCapacity',
            'deliveryFailed',
            'definitionChanged',
            'verificationFailed',
            'noProgress',
            'invalidAnswer',
            'future',
          ])
            runErrorText(
              l10n,
              RunError(
                kind: kind,
                params: const <String, String>{
                  'limit': 'cost',
                  'max': '2',
                  'action': 'mcp',
                  'exitCode': '137',
                },
              ),
            ),
        };
        expect(errors, hasLength(13));
        // Plan 34, F2: the exit code of a verification is said, not its output.
        expect(errors.where((String text) => text.contains('137')), hasLength(1));
        expect(
          errors.where((String text) => text.contains('cost') && text.contains('2')),
          hasLength(1),
        );
        expect(errors.where((String text) => text.contains('mcp')), hasLength(1));
      });
    }
  });

  test('durations and costs read as a person reads them', () async {
    final AppLocalizations l10n = await AppLocalizations.delegate.load(const Locale('en'));
    expect(durationText(l10n, null), '');
    expect(durationText(l10n, 12000), '12s');
    expect(durationText(l10n, 185000), '3m 05s');
    expect(durationText(l10n, 3723000), '1h 02m');
    expect(costText(l10n, const RunCost(amount: '0.5', unit: 'USD')), '0.5 USD');
    expect(costText(l10n, aCost), '0.10 of 1.00 USD');

    final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));
    expect(costText(pt, aCost), '0.10 de 1.00 USD');
  });

  group('a workflow', () {
    test('S-210 · its state is the web\'s reading', () {
      expect(aWorkflow().state, WorkflowState.active);
      expect(aWorkflow(latestVersion: 2).state, WorkflowState.pending);
      expect(aWorkflow(latestVersion: 2, valid: false).state, WorkflowState.active);
      expect(aWorkflow(activeVersion: null).state, WorkflowState.inactive);
      expect(aWorkflow(activeVersion: null, valid: false).state, WorkflowState.invalid);
    });

    test('S-211 · only the version that ran is turned on again; never one never active (D-34)', () {
      const WorkflowActivation one = WorkflowActivation(version: 1, contentHash: 'h1');
      const WorkflowActivation two = WorkflowActivation(version: 2, contentHash: 'h2');
      WorkflowDetail detail({
        WorkflowActivation? active,
        WorkflowActivation? last,
        int latest = 2,
      }) => WorkflowDetail(
        id: 'wf-1',
        name: 'n',
        latestVersion: latest,
        latestValid: true,
        active: active,
        lastActivation: last,
      );

      expect(detail(last: one).reactivatable, one);
      expect(detail(last: one).reviewWaits, isTrue);
      expect(detail(last: two).reviewWaits, isFalse);
      expect(detail().reactivatable, isNull);
      expect(detail().reviewWaits, isTrue);
      expect(detail(active: two, last: two).reactivatable, isNull);
      expect(detail(active: two, last: two).reviewWaits, isFalse);
      expect(detail(active: one, last: one).reviewWaits, isTrue);
    });
  });

  test('the entities compare by what they hold', () {
    expect(aWorkflow(), aWorkflow());
    expect(aWorkflow(), isNot(aWorkflow(name: 'other')));
    const WorkflowDetail detail = WorkflowDetail(
      id: 'wf-1',
      name: 'n',
      latestVersion: 1,
      latestValid: true,
    );
    expect(
      detail,
      const WorkflowDetail(id: 'wf-1', name: 'n', latestVersion: 1, latestValid: true),
    );
    const RunInput input = RunInput(name: 'a', type: RunInputType.text, label: 'A');
    expect(input, const RunInput(name: 'a', type: RunInputType.text, label: 'A'));
    expect(
      const RunForm(workflowId: 'wf-1', name: 'n', inputs: <RunInput>[input]),
      const RunForm(workflowId: 'wf-1', name: 'n', inputs: <RunInput>[input]),
    );
    // A hash reads what it holds too — the const ones above are the same instance.
    expect(<int>{
      input.hashCode,
      detail.hashCode,
      const RunForm(workflowId: 'wf-1', name: 'n', inputs: <RunInput>[]).hashCode,
    }, hasLength(3));
  });

  group('a run', () {
    test('S-214 · the controls follow its state, a pause asked holding the resume', () {
      List<RunControl> of(RunStatus status, {String? hold}) =>
          controlsOf(aRunSummary(status: status, holdKind: hold));
      expect(of(RunStatus.running), <RunControl>[
        RunControl.pause,
        RunControl.stop,
        RunControl.abort,
      ]);
      expect(of(RunStatus.running, hold: 'pause'), <RunControl>[
        RunControl.resume,
        RunControl.stop,
        RunControl.abort,
      ]);
      expect(of(RunStatus.paused).first, RunControl.resume);
      expect(of(RunStatus.queued), <RunControl>[RunControl.stop]);
      expect(of(RunStatus.stopped), <RunControl>[RunControl.proceed]);
      expect(of(RunStatus.succeeded), isEmpty);
      expect(of(RunStatus.unknown), isEmpty);
      expect(RunControl.proceed.wire, 'continue');
      expect(RunControl.values.where((RunControl c) => c.destructive), <RunControl>[
        RunControl.stop,
        RunControl.abort,
      ]);
    });

    test('S-213 · the active ones first, then the newest, one never started last', () {
      final List<RunSummary> sorted = activeFirst(<RunSummary>[
        aRunSummary(id: 'done', status: RunStatus.succeeded, startedAt: DateTime.utc(2026, 12, 9)),
        aRunSummary(id: 'older', startedAt: DateTime.utc(2026, 12, 1)),
        aRunSummary(id: 'newer', status: RunStatus.waiting, startedAt: DateTime.utc(2026, 12, 5)),
        const RunSummary(id: 'never', workflowName: 'n', status: RunStatus.failed, cost: aCost),
      ]);
      expect(sorted.map((RunSummary run) => run.id), <String>['newer', 'older', 'done', 'never']);
      expect(runStatusNamed('paused'), RunStatus.paused);
      expect(runStatusNamed('nope'), RunStatus.unknown);
    });

    test('an error raised on an entry it does not have yet changes nothing', () {
      final WorkflowRun run = aRun();
      expect(run.withError(9, const RunError(kind: 'timeout')), run);
      expect(run.waiting, 0);
      expect(
        aRun(
          decisions: const <RunDecision>[
            RunDecision(id: 'a', title: 'A', answered: false),
            RunDecision(id: 'b', title: 'B', answered: true),
          ],
        ).waiting,
        1,
      );
    });
  });
}
