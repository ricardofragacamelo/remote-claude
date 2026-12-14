import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';

/** The longest request — what the route takes (plan 38, S-04). */
export const PROMPT_MAX = 4000;

/**
 * The box of the next request (plan 38, B-13; S-67, S-68): Enter sends, Shift+Enter breaks the
 * line; off while the agent answers. "Encerrar" ends the conversation and its session.
 */
export function BuilderComposer({
  disabled,
  onSend,
  onEnd,
}: {
  readonly disabled: boolean;
  onSend(prompt: string): void;
  onEnd(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState('');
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
          className="min-h-20 rounded-lg border border-border bg-transparent p-2 text-ui"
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
        <Button type="submit" disabled={disabled || trimmed === ''}>
          {t('workflowEditor.builder.send')}
        </Button>
        <Button type="button" variant="outline" onClick={onEnd}>
          {t('workflowEditor.builder.end')}
        </Button>
      </div>
    </form>
  );
}
