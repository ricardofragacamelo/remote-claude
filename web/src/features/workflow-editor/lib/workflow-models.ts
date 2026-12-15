import type { CodeEditorEngine, TextModel } from '@/features/editor';
import { workflowModelPath } from './catalog-schema';

/**
 * The models of the texts the editor opened, by engine and workflow (plan 36, B-10): one per workflow
 * for the life of the page, so a screen drawn twice — React's strict mode does — shares one model
 * instead of disposing the one on screen. Opening a workflow again starts from the text it was opened
 * with.
 */
const models = new Map<string, TextModel>();

/** The version each model had when its text was opened — what "not dirty" is. */
const opened = new WeakMap<TextModel, number>();

/** The model of [workflowId] in [engine], holding [source] — made the first time, then reused. */
export function workflowModel(
  engine: CodeEditorEngine,
  workflowId: string,
  source: string,
): TextModel {
  const key = `${engine.kind}:${workflowId}`;
  const kept = models.get(key);
  if (kept === undefined) {
    const made = engine.createModel({
      content: source,
      eol: 'lf',
      language: 'yaml',
      path: workflowModelPath(workflowId),
    });
    models.set(key, made);
    opened.set(made, made.version());
    return made;
  }
  if (kept.getValue() !== source) {
    kept.reload(source);
    opened.set(kept, kept.version());
  }
  return kept;
}

/** The version [model] had when its text was opened. */
export function openedVersion(model: TextModel): number {
  return opened.get(model) ?? model.version();
}

/** The text of the model of [workflowId], whatever its engine — `null` before it opened. */
export function textOfWorkflow(workflowId: string): string | null {
  for (const [key, model] of models) {
    if (key.endsWith(`:${workflowId}`)) {
      return model.getValue();
    }
  }
  return null;
}

/** Forgets every model — what a test does between two of its cases. */
export function forgetWorkflowModels(): void {
  for (const model of models.values()) {
    model.dispose();
  }
  models.clear();
}
