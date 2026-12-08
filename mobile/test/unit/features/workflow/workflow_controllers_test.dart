/// The workflows and the runs, live on the phone (plan 32, B-40…B-42): read from the routes, kept by
/// the watch without reading again (S-208), read again on a lost frame and back from the background
/// (S-209), and what the phone does to them — the refusals said and the screen read again (S-216).
library;

import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_context.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow/presentation/providers/manual_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_list_controller.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_run_controller.dart';
import 'package:remote_claude/features/workflow/workflow_providers.dart';

import '../../../support/fakes/fake_workflow_feed.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/fakes/recording_writer.dart';

Future<void> _settle() async {
  for (int i = 0; i < 5; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

void main() {
  late FakeWorkflowRepository repo;
  late FakeWorkflowFeed feed;
  late RecordingWriter recorder;
  late ProviderContainer container;

  setUp(() {
    repo = FakeWorkflowRepository();
    feed = FakeWorkflowFeed();
    recorder = RecordingWriter();
    container = ProviderContainer(
      overrides: <Override>[
        workflowRepositoryProvider.overrideWithValue(repo),
        workflowWsDataSourceProvider.overrideWithValue(feed),
        appLoggerProvider.overrideWithValue(
          AppLogger(
            context: const LogContext(appVersion: '1.0.0', platform: 'android'),
            writer: recorder.writer,
          ),
        ),
      ],
    );
  });

  tearDown(() => container.dispose());

  /// Opens the watch the controllers hold, and acknowledges it.
  Future<void> watching() async {
    await _settle();
    feed.watching('w1');
    await _settle();
  }

  group('the list', () {
    setUp(() => container.listen(workflowListControllerProvider, (_, _) {}));

    Future<WorkflowList> list() => container.read(workflowListControllerProvider.future);
    WorkflowListController notifier() => container.read(workflowListControllerProvider.notifier);

    test('reads the list and holds the watch while it lives', () async {
      expect((await list()).items.single.id, 'wf-1');
      await watching();
      expect(feed.watches, 1);
    });

    test('a workflow changed, or the switch moved on the web, reads it again — S-212', () async {
      await list();
      await watching();
      repo.workflows = const WorkflowList(items: <WorkflowItem>[], paused: true, held: 4);
      feed
        ..receive(const DefinitionChanged(watchId: 'w1', seq: 1))
        ..receive(RunChanged(watchId: 'w1', seq: 2, run: aRunSummary()));
      await _settle();

      expect((await list()).paused, isTrue);
      expect(repo.listReads, 2);
    });

    test('a lost frame and the return from the background read it again — S-209', () async {
      await list();
      await watching();
      feed.receive(const DefinitionChanged(watchId: 'w1', seq: 3));
      await _settle();
      expect(repo.listReads, 2);

      notifier().lifecycleChanged(AppLifecycleState.paused);
      await _settle();
      expect(repo.listReads, 2);
      notifier().lifecycleChanged(AppLifecycleState.resumed);
      await _settle();
      expect(repo.listReads, 3);
    });

    test(
      'turns one off and the version that ran on again, then reads again — S-210, S-211',
      () async {
        await list();
        expect(await notifier().deactivate('wf-1'), isNull);
        expect(
          await notifier().reactivate(
            'wf-1',
            const WorkflowActivation(version: 2, contentHash: 'hash-2'),
          ),
          isNull,
        );
        expect(repo.calls, <String>['deactivate wf-1', 'activate wf-1 2 hash-2']);
        expect(repo.listReads, 3);
        expect(
          recorder.lines.where((String line) => line.contains('"op":"workflow.change"')),
          hasLength(2),
        );
      },
    );

    test('a refusal is answered, logged by its code, and the list read again', () async {
      await list();
      repo.changeFailure = const ServerFailure(
        code: 'WORKFLOW_ACTIVATION_STALE',
        messageKey: 'workflow.error.activationStale',
        traceId: 't',
      );
      final Failure? failure = await notifier().reactivate(
        'wf-1',
        const WorkflowActivation(version: 1, contentHash: 'old'),
      );
      expect(failure?.code, 'WORKFLOW_ACTIVATION_STALE');
      expect(recorder.lines.last, contains('WORKFLOW_ACTIVATION_STALE'));
      expect(repo.listReads, 2);

      repo.changeFailure = StateError('boom');
      expect((await notifier().deactivate('wf-1'))?.code, 'INTERNAL_ERROR');
    });

    test('the global switch pauses and resumes, as the server answers — S-212', () async {
      await list();
      expect(await notifier().setPaused(paused: true), isNull);
      expect((await list()).paused, isTrue);
      expect((await list()).held, 2);
      expect(await notifier().setPaused(paused: false), isNull);
      expect((await list()).paused, isFalse);

      repo.changeFailure = const NetworkFailure(traceId: 't');
      expect(await notifier().setPaused(paused: true), isA<NetworkFailure>());
    });

    test('a failed read is the error; refreshing reads it again', () async {
      await list();
      repo.readFailure = const NetworkFailure(traceId: 't');
      await notifier().refresh();
      expect(container.read(workflowListControllerProvider).error, isA<NetworkFailure>());
      expect(await notifier().setPaused(paused: true), isNull);
      repo.readFailure = null;
      await notifier().refresh();
      expect((await list()).items, hasLength(1));
    });

    test('one workflow is read whole for its sheet', () async {
      repo.details['wf-1'] = const WorkflowDetail(
        id: 'wf-1',
        name: 'nightly',
        latestVersion: 1,
        latestValid: true,
      );
      expect((await container.read(workflowDetailProvider('wf-1').future)).name, 'nightly');
    });
  });

  group('the runs', () {
    Future<List<RunSummary>> runs() {
      container.listen(workflowRunsControllerProvider, (_, _) {});
      return container.read(workflowRunsControllerProvider.future);
    }

    test('the active ones first, a new one on top, a known one in its place — S-213', () async {
      repo.runList = <RunSummary>[
        aRunSummary(id: 'old', status: RunStatus.succeeded),
        aRunSummary(id: 'run-1'),
      ];
      expect((await runs()).map((RunSummary run) => run.id), <String>['run-1', 'old']);
      await watching();

      feed
        ..receive(
          RunChanged(
            watchId: 'w1',
            seq: 1,
            run: aRunSummary(
              id: 'new',
              status: RunStatus.queued,
              startedAt: DateTime.utc(2026, 12, 8),
            ),
          ),
        )
        ..receive(
          RunChanged(
            watchId: 'w1',
            seq: 2,
            run: aRunSummary(status: RunStatus.failed),
          ),
        )
        ..receive(const DefinitionChanged(watchId: 'w1', seq: 3));
      await _settle();

      final List<RunSummary> now = await runs();
      expect(now.map((RunSummary run) => run.id), <String>['new', 'run-1', 'old']);
      expect(now[1].status, RunStatus.failed);
      expect(repo.runsReads, 1);
    });

    test('a lost frame and the return from the background read them again — S-209', () async {
      await runs();
      await watching();
      feed.receive(const DefinitionChanged(watchId: 'w1', seq: 2));
      await _settle();
      expect(repo.runsReads, 2);
      container
          .read(workflowRunsControllerProvider.notifier)
          .lifecycleChanged(AppLifecycleState.resumed);
      await _settle();
      expect(repo.runsReads, 3);
      container
          .read(workflowRunsControllerProvider.notifier)
          .lifecycleChanged(AppLifecycleState.inactive);
      await _settle();
      expect(repo.runsReads, 3);
    });
  });

  group('one run', () {
    setUp(() => container.listen(workflowRunControllerProvider('run-1'), (_, _) {}));

    Future<WorkflowRun> run() => container.read(workflowRunControllerProvider('run-1').future);
    WorkflowRunController notifier() =>
        container.read(workflowRunControllerProvider('run-1').notifier);

    test('applies every event of its run, and none of another — S-208', () async {
      await run();
      await watching();
      const RunError error = RunError(kind: 'timeout', remediations: <String>['retry'], open: true);
      const RunRemediation retry = RunRemediation(at: 't1', action: 'retry', errorSeq: 2);
      feed
        ..receive(
          RunChanged(
            watchId: 'w1',
            seq: 1,
            run: aRunSummary(status: RunStatus.paused),
          ),
        )
        ..receive(
          const StepChanged(
            watchId: 'w1',
            seq: 2,
            runId: 'run-1',
            step: RunStep(seq: 2, step: 'ship', status: StepStatus.failed),
          ),
        )
        ..receive(
          const StepChanged(
            watchId: 'w1',
            seq: 3,
            runId: 'run-1',
            step: RunStep(seq: 1, step: 'review', status: StepStatus.running),
          ),
        )
        ..receive(
          const ErrorRaised(watchId: 'w1', seq: 4, runId: 'run-1', stepSeq: 2, error: error),
        )
        ..receive(
          const RemediationApplied(watchId: 'w1', seq: 5, runId: 'run-1', remediation: retry),
        )
        ..receive(
          const RemediationApplied(watchId: 'w1', seq: 6, runId: 'run-1', remediation: retry),
        )
        ..receive(
          RunChanged(
            watchId: 'w1',
            seq: 7,
            run: aRunSummary(id: 'other'),
          ),
        )
        ..receive(
          const StepChanged(
            watchId: 'w1',
            seq: 8,
            runId: 'other',
            step: RunStep(seq: 9, step: 'x', status: StepStatus.failed),
          ),
        )
        ..receive(const UnreadWorkflowEvent(watchId: 'w1', seq: 9));
      await _settle();

      final WorkflowRun now = await run();
      expect(now.summary.status, RunStatus.paused);
      expect(now.steps.map((RunStep step) => (step.seq, step.status)), <(int, StepStatus)>[
        (1, StepStatus.running),
        (2, StepStatus.failed),
      ]);
      expect(now.steps.last.error, error);
      expect(now.failed.single.seq, 2);
      expect(now.appliedTo(2), retry);
      expect(now.appliedTo(1), isNull);
      expect(now.remediations, hasLength(1));
      expect(repo.runReads, 1);
    });

    test('a lost frame and the return from the background read it again — S-209', () async {
      await run();
      await watching();
      feed.receive(const DefinitionChanged(watchId: 'w1', seq: 5));
      await _settle();
      expect(repo.runReads, 2);
      notifier().lifecycleChanged(AppLifecycleState.resumed);
      await _settle();
      expect(repo.runReads, 3);
      notifier().lifecycleChanged(AppLifecycleState.hidden);
      await _settle();
      expect(repo.runReads, 3);
    });

    test(
      'a read the watch announced a step during is read again, never landing over it — D-80',
      () async {
        await run();
        await watching();
        repo.gate = Completer<void>();
        final Future<void> reading = notifier().refresh();
        await _settle();

        // The step moves while the read — the one a control asks for (D-72) — is on its way.
        const RunStep waits = RunStep(seq: 2, step: 'wait', status: StepStatus.waiting);
        repo.runById['run-1'] = aRun(
          steps: const <RunStep>[
            RunStep(seq: 1, step: 'review', status: StepStatus.succeeded),
            waits,
          ],
        );
        feed.receive(const StepChanged(watchId: 'w1', seq: 1, runId: 'run-1', step: waits));
        await _settle();
        repo.gate!.complete();
        await reading;

        expect((await run()).steps.last.status, StepStatus.waiting);
        expect(repo.runReads, 3);
      },
    );

    test('an event heard while the first read is on its way reads it again — D-80', () async {
      repo
        ..gate = Completer<void>()
        ..runById['run-2'] = aRun();
      final ProviderSubscription<AsyncValue<WorkflowRun>> other = container.listen(
        workflowRunControllerProvider('run-2'),
        (_, _) {},
      );
      await watching();
      repo.runById['run-2'] = aRun(status: RunStatus.paused);
      feed.receive(
        RunChanged(
          watchId: 'w1',
          seq: 1,
          run: aRunSummary(id: 'run-2'),
        ),
      );
      await _settle();
      repo.gate!.complete();

      expect(
        (await container.read(workflowRunControllerProvider('run-2').future)).summary.status,
        RunStatus.paused,
      );
      other.close();
    });

    test('a control applies the head it answers and reads the run again — S-214', () async {
      await run();
      expect(await notifier().control(RunControl.pause), isNull);
      expect(repo.calls, <String>['control run-1 pause']);
      expect(repo.runReads, 2);
    });

    test('the 409 of a remediation another screen applied is answered, and the run read again '
        '— S-216', () async {
      await run();
      repo
        ..changeFailure = remediationStale
        ..runById['run-1'] = aRun(
          remediations: const <RunRemediation>[
            RunRemediation(at: 't', action: 'retry', errorSeq: 1, from: 'web'),
          ],
        );
      final Failure? failure = await notifier().remedy(1, 'retry');

      expect(failure?.code, 'WORKFLOW_REMEDIATION_STALE');
      expect(repo.calls, <String>['remedy run-1 1 retry']);
      expect((await run()).appliedTo(1)?.from, 'web');
    });

    test('a run gone is the error; reading it again once it is back draws it', () async {
      await run();
      repo.runById.clear();
      await notifier().refresh();
      expect(container.read(workflowRunControllerProvider('run-1')).error, isA<ServerFailure>());
      repo.runById['run-1'] = aRun();
      await notifier().refresh();
      expect((await run()).id, 'run-1');
    });

    test('the name of the workflow that opened a run — S-218', () async {
      expect(await container.read(workflowRunNameProvider('run-1').future), 'nightly');
    });
  });

  group('a run by hand', () {
    test('the form is the inputs of the active version, never a newer one — S-215', () async {
      repo
        ..details['wf-1'] = const WorkflowDetail(
          id: 'wf-1',
          name: 'nightly',
          latestVersion: 3,
          latestValid: true,
          active: WorkflowActivation(version: 2, contentHash: 'h'),
        )
        ..inputs = const <RunInput>[RunInput(name: 'a', type: RunInputType.text, label: 'A')];
      final RunForm form = await container.read(runFormProvider('wf-1').future);
      expect(form.name, 'nightly');
      expect(form.inputs.single.name, 'a');
      expect(repo.calls, <String>['inputs wf-1 2']);
    });

    test('a workflow with nothing active has no form', () async {
      repo.details['wf-1'] = const WorkflowDetail(
        id: 'wf-1',
        name: 'nightly',
        latestVersion: 1,
        latestValid: true,
      );
      final ProviderSubscription<AsyncValue<RunForm>> form = container.listen(
        runFormProvider('wf-1'),
        (_, _) {},
      );
      await _settle();
      expect(form.read().error, notActive);
    });

    test('starts once at a time, and says the fields the server refused — S-215', () async {
      final ProviderSubscription<RunStarting> starting = container.listen(
        manualRunControllerProvider('wf-1'),
        (_, _) {},
      );
      final ManualRunController controller = container.read(
        manualRunControllerProvider('wf-1').notifier,
      );
      repo.gate = Completer<void>();
      final Future<void> first = controller.start(const <RunInput>[], const <String, String>{
        'a': '1',
      });
      expect(starting.read().sending, isTrue);
      await controller.start(const <RunInput>[], const <String, String>{});
      repo.gate!.complete();
      repo.gate = null;
      await first;
      expect(repo.calls, <String>['start wf-1 a=1']);
      expect(starting.read().started?.runId, 'run-9');

      repo.changeFailure = const ServerFailure(
        code: 'VALIDATION_FAILED',
        messageKey: 'workflow.error.inputsInvalid',
        traceId: 't',
        details: <FailureDetail>[FailureDetail(field: 'a', rule: 'required')],
      );
      await controller.start(const <RunInput>[], const <String, String>{});
      expect(starting.read().problems, <String, String>{'a': 'required'});
      expect(starting.read().started, isNull);
    });
  });
}
