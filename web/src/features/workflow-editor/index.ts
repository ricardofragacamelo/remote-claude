/**
 * Public surface of the `workflow-editor` feature (plan 36, B-08; ADR-029): the editor of a workflow —
 * the canvas, the text and the form of a node, in the layout of the proposal (§16.1).
 */
export { WorkflowEditor } from './components/WorkflowEditor';
export type { WorkflowEditorProps } from './components/WorkflowEditor';
export type { ResumeEditing } from './components/ResumeBanner';
export type { AssistantEntry } from './hooks/useEditorAssistant';
// The assistant outside the editor (plan 41, F3): the list of workflows draws them through the app.
export { ListActivationReview } from './components/ActivationReview';
export { DescribeWorkflow } from './components/DescribeWorkflow';
export type { DescribeWorkflowProps } from './components/DescribeWorkflow';
