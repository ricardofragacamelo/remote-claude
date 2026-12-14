import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorPreferences, viewOptionsOf } from '@/features/editor';
import type { CodeEditorEngine, CodeView, TextModel, ViewOptions } from '@/features/editor';

export interface TextPaneProps {
  readonly engine: CodeEditorEngine;
  readonly model: TextModel;
  readonly readOnly: boolean;
  /** Told the view once it exists, and `null` when it goes — what the selection is synced through. */
  onView?(view: CodeView | null): void;
}

/** The indentation of a workflow: YAML, two spaces — whatever the preferences of the files say. */
const YAML_INDENTATION = { size: 2, insertSpaces: true } as const;

/**
 * The text of the workflow (plan 36, B-10): the view of the editor of plan 07 — Monaco from `md` up,
 * the simplified mode below — over the one model the canvas edits too.
 */
export function TextPane({ engine, model, readOnly, onView }: TextPaneProps): React.JSX.Element {
  const { t } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<CodeView | null>(null);
  const preferences = useEditorPreferences((state) => state.preferences);
  const options: ViewOptions = {
    ...viewOptionsOf(preferences, {
      label: t('workflowEditor.text.label'),
      light: false,
      readOnly,
      indentation: YAML_INDENTATION,
    }),
    // The actions of the catalog suggested as typed, and a field explained under the mouse (D-04).
    assisted: true,
  };
  // The latest of each, read by the effect that makes the view once per engine and model — kept
  // from an effect, never written during the render.
  const latest = useRef({ options, onView });
  useEffect(() => {
    latest.current = { options, onView };
  });

  useEffect(() => {
    const element = host.current as HTMLDivElement;
    const made = engine.createView(element, latest.current.options);
    made.setModel(model);
    view.current = made;
    latest.current.onView?.(made);
    return () => {
      latest.current.onView?.(null);
      made.dispose();
      view.current = null;
    };
  }, [engine, model]);

  const optionsKey = JSON.stringify(options);
  useEffect(() => {
    view.current?.update(latest.current.options);
  }, [optionsKey]);

  return <div ref={host} data-pane="text" className="h-full min-h-0 w-full" />;
}
