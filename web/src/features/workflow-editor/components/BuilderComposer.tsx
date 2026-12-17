import { useTranslation } from 'react-i18next';

import { MentionList, useFileMention } from '@/features/session';
import { Button } from '@/shared/components/ui/button';
import type { BuilderDraft } from '../lib/builder-draft';
import { useAskBox } from '../hooks/useAskBox';
import { PROMPT_MAX } from '../lib/quick-asks';
import type { Ask } from '../lib/quick-asks';
import { AskChips } from './AskChips';

/** The most files one request mentions — what the route takes (plan 41, D-03). */
export const FILES_MAX = 5;

/** The step the next request is about, and what became of one that is gone (plan 41, B-10). */
export interface StepFocus {
  readonly step: string | null;
  /** The step pointed at was deleted: said once, until the next one (S-60). */
  readonly goneStep: string | null;
  set(step: string | null): void;
}

const NO_FOCUS: StepFocus = { step: null, goneStep: null, set: () => undefined };

export interface BuilderComposerProps {
  readonly disabled: boolean;
  onSend(ask: Ask): void;
  /** The agent is answering: "Stop" interrupts its turn (S-91). */
  readonly answering?: boolean;
  onStop?(): void;
  /**
   * A request made ready elsewhere — the problems of the text (plan 39, S-93), or one the backend
   * refused, given back (plan 41, S-63): put in, never sent.
   */
  readonly draft?: BuilderDraft | null;
  /** The folder of the conversation: what an `@` lists (plan 41, B-11). */
  readonly folder?: string;
  readonly focus?: StepFocus;
}

/** What is said over the box: the step that is gone, and that no more files fit (S-60, S-62). */
function BoxNotes({
  goneStep,
  full,
}: {
  readonly goneStep: string | null;
  readonly full: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      {goneStep !== null && (
        <p role="status" className="text-ui-xs text-warning">
          {t('workflowEditor.ask.stepGone', { step: goneStep })}
        </p>
      )}
      {full && (
        <p role="status" className="text-ui-xs text-muted-foreground">
          {t('workflowEditor.ask.filesFull', { max: FILES_MAX })}
        </p>
      )}
    </>
  );
}

/** Whether a request has as many files as it takes. */
function isFull(files: readonly string[]): boolean {
  return files.length >= FILES_MAX;
}

/** Whether an `@` opens nothing: no more files fit, or there is no folder to look in. */
function noMore(files: readonly string[], folder: string): boolean {
  return isFull(files) || folder === '';
}

/** The request as it goes: its words, and what was put with it. */
function askOf(prompt: string, step: string | null, files: readonly string[]): Ask {
  return {
    prompt,
    ...(step === null ? {} : { focus: step }),
    ...(files.length === 0 ? {} : { attachments: files }),
  };
}

/** "Send" — "Send next" while the agent answers, beside "Stop", which interrupts its turn. */
function SendOrStop(props: {
  readonly stop: (() => void) | undefined;
  readonly disabled: boolean;
}): React.JSX.Element {
  const { stop, disabled } = props;
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="submit" size="sm" disabled={disabled}>
        {stop === undefined
          ? t('workflowEditor.builder.send')
          : t('workflowEditor.builder.sendNext')}
      </Button>
      {stop !== undefined && (
        <Button type="button" size="sm" variant="outline" onClick={stop}>
          {t('workflowEditor.builder.stop')}
        </Button>
      )}
      {stop !== undefined && (
        <span className="text-ui-xs text-muted-foreground">
          {t('workflowEditor.builder.sendNextHelp')}
        </span>
      )}
    </div>
  );
}

/**
 * The box of the next request (plan 38, B-13; S-67, S-68; plan 39, D-13): Enter sends, Shift+Enter
 * breaks the line; always open — while the agent answers, what is sent waits for its answer to end
 * ("Send next"), and "Stop" interrupts it. An `@` lists
 * the files of the folder, and each one chosen is a chip (plan 41, B-11); so is the step the request
 * is about (B-10).
 */
export function BuilderComposer({
  disabled,
  onSend,
  answering = false,
  onStop,
  draft = null,
  folder = '',
  focus = NO_FOCUS,
}: BuilderComposerProps): React.JSX.Element {
  const { t } = useTranslation();
  const { attach, ...box } = useAskBox(draft);
  const mention = useFileMention({
    folder,
    text: box.text,
    cursor: box.cursor,
    off: noMore(box.files, folder),
    write: box.write,
    onFile: box.addFile,
  });
  const prompt = box.text.trim();
  const blocked = disabled || prompt === '';
  const send = (): void => {
    if (!blocked) {
      onSend(askOf(prompt, focus.step, box.files));
      box.clear();
      focus.set(null);
    }
  };
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <AskChips
        step={focus.step}
        files={box.files}
        onStepOff={() => {
          focus.set(null);
        }}
        onFileOff={box.removeFile}
      />
      <BoxNotes goneStep={focus.goneStep} full={isFull(box.files)} />
      {mention.open && (
        <MentionList
          id={mention.listId}
          menu={mention.menu}
          active={mention.active}
          onPick={mention.pick}
        />
      )}
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('workflowEditor.builder.prompt')}
        <textarea
          ref={attach}
          data-builder-box
          className="max-h-[40vh] min-h-16 resize-y rounded-lg border border-border bg-background p-2 text-ui"
          value={box.text}
          maxLength={PROMPT_MAX}
          disabled={disabled}
          placeholder={t('workflowEditor.builder.promptHint')}
          aria-autocomplete="list"
          aria-controls={mention.open ? mention.listId : undefined}
          aria-activedescendant={mention.activeId ?? undefined}
          onSelect={(event) => {
            box.moved(event.currentTarget.selectionStart);
          }}
          onChange={(event) => {
            box.typed(event.target.value, event.target.selectionStart);
          }}
          onKeyDown={(event) => {
            if (!mention.keyDown(event) && event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          }}
        />
      </label>
      <SendOrStop stop={answering ? onStop : undefined} disabled={blocked} />
    </form>
  );
}
