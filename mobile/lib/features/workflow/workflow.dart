/// The workflow feature's public face (plan 32, F8): the screens of the workflows and their runs,
/// the run by hand, the entry of the side menu and what a session a run opened shows.
///
/// Another feature imports **this** file and nothing deeper — the flow of a run (plan 36, F5) reads
/// the run, its watch and its remediations through it.
library;

export 'presentation/pages/manual_run_page.dart' show ManualRunPage;
export 'presentation/pages/templates_page.dart' show EditableItems, TemplatesPage;
export 'presentation/widgets/run_evidence.dart' show openRunEvidence;
export 'domain/entities/run_batch.dart' show ItemStatus, itemStatusNamed;
export 'domain/entities/workflow_run.dart'
    show RunError, RunRemediation, RunStep, StepStatus, WorkflowRun;
export 'domain/repositories/workflow_feed.dart'
    show ErrorRaised, ItemChanged, RemediationApplied, RunChanged, StepChanged, WorkflowEvent;
export 'presentation/providers/live_read.dart' show neverRetry;
export 'presentation/providers/workflow_run_controller.dart'
    show WorkflowRunController, workflowRunControllerProvider;
export 'presentation/providers/workflow_watch.dart'
    show WorkflowApplied, WorkflowSignal, WorkflowStale, holdWatch;
export 'presentation/widgets/remedy_sheet.dart' show askRemedyText;
export 'presentation/widgets/run_sections.dart'
    show RunStepTile, remedyChoices, webOnlyRemediations;
export 'presentation/widgets/workflow_screen.dart' show RefusalLine, WorkflowScreen;
export 'presentation/workflow_words.dart'
    show
        answeredText,
        appliedText,
        consequenceText,
        durationText,
        itemStatusText,
        keyedText,
        remedyDraftOf,
        remediationText,
        runErrorText,
        stepStatusText;
export 'presentation/pages/workflow_run_page.dart' show WorkflowRunPage;
export 'presentation/pages/workflow_runs_page.dart' show WorkflowRunsPage;
export 'presentation/pages/workflows_page.dart' show WorkflowsPage;
export 'presentation/widgets/workflow_session_badge.dart';
export 'presentation/widgets/workflows_menu_item.dart';
