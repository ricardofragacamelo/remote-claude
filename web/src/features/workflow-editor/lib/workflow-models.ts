import type { CodeEditorEngine, TextModel } from '@/features/editor';

/**
 * The models of the texts the editor opened, by engine and workflow (plan 36, B-10): one per workflow
 * for the life of the page, so a screen drawn twice — React's strict mode does — shares one model
 * instead of disposing the one on screen. Opening a workflow again starts from the text it was opened
 * with.
 */
const models = new Map<string, TextModel>();

/** The model of [workflowId] in [engine], holding [source] — made the first time, then reused. */
export function workflowModel(
  engine: CodeEditorEngine,
  workflowId: string,
  source: string,
): TextModel {
  const key = `${engine.kind}:${workflowId}`;
  const kept = models.get(key);
  if (kept === undefined) {
    const made = engine.createModel({ content: source, eol: 'lf', language: 'yaml' });
    models.set(key, made);
    return made;
  }
  if (kept.getValue() !== source) {
    kept.reload(source);
  }
  return kept;
}

/** Forgets every model — what a test does between two of its cases. */
export function forgetWorkflowModels(): void {
  for (const model of models.values()) {
    model.dispose();
  }
  models.clear();
}
