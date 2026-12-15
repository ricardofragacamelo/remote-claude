import { useState } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraphNote } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';

/** The ceiling of a note's text — the format's (plan 40, D-01). */
export const NOTE_TEXT_CEILING = 2000;

/** From how many characters the field of a note shows how many are left. */
const NEAR_CEILING = 1800;

/** What a note of the canvas carries: the note, and the gestures on it. */
export interface FlowNoteData extends Record<string, unknown> {
  readonly note: WorkflowGraphNote;
  /** Absent in a run: the note is read, never edited there. */
  onEdit?(id: string, text: string): void;
  onRemove?(id: string): void;
}

export type FlowNoteType = Node<FlowNoteData, 'note'>;

/** The prefix of the id a note is drawn under — no step's name begins so (plan 40, D-01). */
export const NOTE_PREFIX = 'note:';

/**
 * A note of the canvas (plan 40, B-12; D-01): free text, moved like a step, edited in place by a
 * double click — up to its ceiling, with what is left near it —, taken out by its ×. Never a step:
 * no handle, no search, no state.
 */
export function FlowNoteNode({ data }: NodeProps<FlowNoteType>): React.JSX.Element {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.note.text);
  const { note } = data;
  const edit = data.onEdit;
  const remove = data.onRemove;
  const give = (): void => {
    setEditing(false);
    // Editing is reached only where the note can be edited.
    if (draft !== note.text) {
      (edit as NonNullable<typeof edit>)(note.id, draft);
    }
  };
  return (
    <div
      role="note"
      aria-label={t('workflowFlow.note.label', { text: note.text })}
      data-note={note.id}
      onDoubleClick={() => {
        if (edit !== undefined) {
          setDraft(note.text);
          setEditing(true);
        }
      }}
      className={cn(
        'group relative flex h-full w-full flex-col rounded-md border border-warning/40',
        'bg-warning/10 p-2 text-ui-sm text-foreground shadow-sm',
      )}
    >
      {remove !== undefined && (
        <button
          type="button"
          aria-label={t('workflowFlow.note.remove')}
          onClick={() => {
            remove(note.id);
          }}
          className="nodrag absolute top-1 right-1 rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent focus-visible:opacity-100 group-hover:opacity-100"
        >
          <X aria-hidden className="size-3" />
        </button>
      )}
      {editing ? (
        <>
          <textarea
            // eslint-disable-next-line jsx-a11y/no-autofocus -- a double click on the note asks to write in it
            autoFocus
            value={draft}
            maxLength={NOTE_TEXT_CEILING}
            aria-label={t('workflowFlow.note.edit')}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Escape') {
                setEditing(false);
              }
            }}
            onBlur={give}
            className="nodrag nowheel min-h-0 flex-1 resize-none bg-transparent outline-none"
          />
          {draft.length >= NEAR_CEILING && (
            <span className="text-right text-ui-xs text-muted-foreground">
              {t('workflowFlow.note.left', { count: NOTE_TEXT_CEILING - draft.length })}
            </span>
          )}
        </>
      ) : (
        <p className="line-clamp-6 whitespace-pre-wrap break-words">
          {note.text === '' ? (
            <span className="text-muted-foreground">{t('workflowFlow.note.empty')}</span>
          ) : (
            note.text
          )}
        </p>
      )}
    </div>
  );
}
