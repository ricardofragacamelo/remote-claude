import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useCodeEditorEngine } from '../hooks/useCodeEditorEngine';
import { useDiffView } from '../hooks/useDiffView';
import { usePreferences } from '../hooks/useEditor';
import { viewOptionsOf } from '../lib/view-options';
import type { CodeEditorEngine, DiffContent } from '../types/code-editor';
import { PaneError } from './PaneError';
import { PaneLoading } from './PaneLoading';

export interface TextDiffProps {
  readonly original: string;
  readonly modified: string;
  /** Monaco's language id — `yaml`, `json`, `plaintext`. */
  readonly language: string;
  /** Translated. */
  readonly originalLabel: string;
  readonly modifiedLabel: string;
}

/**
 * Two texts the caller holds, side by side in the editor's read-only diff — what a feature reviews
 * that is no file on disk: a version of a workflow against the active one (plan 32, D-32).
 */
export function TextDiff(props: TextDiffProps): React.JSX.Element {
  const { t } = useTranslation();
  const { engine, error, retry } = useCodeEditorEngine();
  const { original, modified, language, originalLabel, modifiedLabel } = props;
  const content = useMemo<DiffContent>(
    () => ({ original, modified, language, originalLabel, modifiedLabel }),
    [original, modified, language, originalLabel, modifiedLabel],
  );

  if (error !== null) {
    return <PaneError error={error} onRetry={retry} />;
  }
  if (engine === null) {
    return <PaneLoading />;
  }
  return (
    <TextDiffHost
      engine={engine}
      content={content}
      label={t('editor.diff.label', { left: originalLabel, right: modifiedLabel })}
    />
  );
}

/** The diff itself, in an element of its own — the pane of a file's diff draws with it too. */
export function TextDiffHost({
  engine,
  content,
  label,
}: {
  readonly engine: CodeEditorEngine;
  readonly content: DiffContent;
  readonly label: string;
}): React.JSX.Element {
  const { preferences } = usePreferences();
  const options = useMemo(
    () => viewOptionsOf(preferences, { label, light: false, readOnly: true, indentation: null }),
    [preferences, label],
  );
  const ref = useDiffView(engine, content, options);

  return <div ref={ref} className="size-full min-h-0" />;
}
