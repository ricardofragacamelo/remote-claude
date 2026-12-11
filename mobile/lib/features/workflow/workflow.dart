/// The workflow feature's public face (plan 32, F8): the screens of the workflows and their runs,
/// the run by hand, the entry of the side menu and what a session a run opened shows.
///
/// Another feature imports **this** file and nothing deeper.
library;

export 'presentation/pages/manual_run_page.dart' show ManualRunPage;
export 'presentation/pages/templates_page.dart' show EditableItems, TemplatesPage;
export 'presentation/widgets/run_evidence.dart' show openRunEvidence;
export 'presentation/workflow_words.dart' show keyedText;
export 'presentation/pages/workflow_run_page.dart' show WorkflowRunPage;
export 'presentation/pages/workflow_runs_page.dart' show WorkflowRunsPage;
export 'presentation/pages/workflows_page.dart' show WorkflowsPage;
export 'presentation/widgets/workflow_session_badge.dart';
export 'presentation/widgets/workflows_menu_item.dart';
