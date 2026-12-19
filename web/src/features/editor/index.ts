/**
 * Public surface of the `editor` feature (plan 07, F5): the code editor of the editor area — its tabs
 * and groups, saving and the conflict, the changes on disk, the diff tab, the preferences.
 *
 * Importing it puts the editor in the places of the workbench it fills (`./register`), at load,
 * before any folder tab is made. The explorer opens files, diffs and "Open editors" through here;
 * the local history (`file-history`) its diffs of a version, and what a restore needs of a file.
 */
import './register';

export { EditorLocation } from './components/EditorLocation';
export { TextDiff } from './components/TextDiff';
export type { TextDiffProps } from './components/TextDiff';
export type { EditorLocationProps } from './components/EditorLocation';
export { OpenEditors } from './components/OpenEditors';
export { heldFile, reloadFromDisk as reloadFile } from './hooks/documents';
export type { HeldFile } from './hooks/documents';
export {
  activeFile,
  entryMoved,
  openAndRecentFiles,
  openDiff,
  openFile,
  openFiles,
  openPreview,
} from './hooks/tabs';
export { activeSelections, activeSelectionText, activeView, focusEditor } from './hooks/views';
export { insertBlocker, insertIntoEditor } from './hooks/insert';
export type { InsertBlocker } from './hooks/insert';
export { colorizeCode, languageOfFence } from './lib/highlight';
export type { CodeToken } from './lib/highlight';
export { useInsertBlocker } from './hooks/useInsertBlocker';
export { canPreview } from './lib/preview-kinds';
export { formatBytes, offsetAt, withEol } from './lib/text';
export { fileIsDirty, useActiveFile, useFileDirty } from './hooks/useEditor';
export { diffSources } from './store/diff-sources';
export { editorContextActions } from './store/context-actions';
export type { EditorContextActionEntry } from './store/context-actions';
export { fileChrome } from './store/file-chrome';
export type {
  DiffSide,
  DiffSource,
  FileChrome,
  FileChromeProps,
  OpenFileOptions,
  ProvidedSide,
} from './types/editor';
export { createFile, readFile } from './services/files.service';
// The text of a workflow in the editor of plan 36 (B-10): the engine, the preferences and the views.
export { useCodeEditorEngine } from './hooks/useCodeEditorEngine';
export { useEditorPreferences } from './store/preferences.store';
export { viewOptionsOf } from './lib/view-options';
export type {
  CodeEditorEngine,
  TemplateCompleter,
  TemplateSuggestion,
  CodeView,
  TextMarker,
  TextModel,
  ViewOptions,
} from './types/code-editor';
export type { ReadResult, TextWrite, WrittenFile } from './services/files.service';
