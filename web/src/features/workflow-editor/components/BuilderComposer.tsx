import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import type { BuilderDraft } from '../lib/builder-draft';

/** The longest request — what the route takes (plan 38, S-04). */
export const PROMPT_MAX = 4000;

/**
 * The box of the next request (plan 38, B-13; S-67, S-68; plan 39, D-13): Enter sends, Shift+Enter
 * breaks the line; off while the agent answers, when "Stop" takes the place of "Send".
 */
export function BuilderComposer({
  disabled,
  onSend,
  answering = false,
  onStop,
  draft = null,
}: {
  readonly disabled: boolean;
  onSend(prompt: string): void;
  /** The agent is answering: "Stop" interrupts its turn (S-91). */
  readonly answering?: boolean;
  onStop?(): void;
  /** A request made ready elsewhere — the problems of the text (plan 39, S-93): put in, never sent. */
  readonly draft?: BuilderDraft | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState('');
  const [seen, setSeen] = useState<number | null>(null);
  if (draft !== null && draft.nonce !== seen) {
    setSeen(draft.nonce);
    setPrompt(draft.text.slice(0, PROMPT_MAX));
  }
  const trimmed = prompt.trim();
  const send = (): void => {
    if (trimmed === '' || disabled) {
      return;
    }
    onSend(trimmed);
    setPrompt('');
  };
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('workflowEditor.builder.prompt')}
        <textarea
          className="max-h-[40vh] min-h-16 resize-y rounded-lg border border-border bg-background p-2 text-ui"
          value={prompt}
          maxLength={PROMPT_MAX}
          disabled={disabled}
          placeholder={t('workflowEditor.builder.promptHint')}
          onChange={(event) => {
            setPrompt(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          }}
        />
      </label>
      <div className="flex gap-2">
        {answering && onStop !== undefined ? (
          <Button type="button" size="sm" variant="outline" onClick={onStop}>
            {t('workflowEditor.builder.stop')}
          </Button>
        ) : (
          <Button type="submit" size="sm" disabled={disabled || trimmed === ''}>
            {t('workflowEditor.builder.send')}
          </Button>
        )}
      </div>
    </form>
  );
}
