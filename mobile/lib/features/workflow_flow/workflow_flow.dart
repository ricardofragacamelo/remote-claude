/// The flow feature's public face (plan 36, F5): the flow of a run and the flow of a workflow, drawn
/// natively and read only.
///
/// Another feature imports **this** file and nothing deeper. The workflow feature never does — it
/// opens these screens by their routes, so the flow, which reads the run through the workflow's
/// barrel, is never imported back.
library;

export 'presentation/pages/run_flow_page.dart' show RunFlowPage;
export 'presentation/pages/workflow_flow_page.dart' show WorkflowFlowPage;
