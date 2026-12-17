import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraph } from '@remote-claude/contracts';

import type { StepFocus } from '../components/BuilderComposer';
import type { BuilderDraft } from '../lib/builder-draft';
import type { Ask } from '../lib/quick-asks';
import { NO_AGENT } from '../lib/workflow-agent';
import { isAnswering, useBuilderConversation } from './useBuilderConversation';
import type { BuilderControl } from './useBuilderConversation';
import { useBuilderSetup } from './useBuilderSetup';
import type { BuilderSetup } from './useBuilderSetup';
import { useProposal } from './useProposal';
import type { ProposalControl } from './useProposal';
import { useStepFocus } from './useStepFocus';
import type { WorkflowDocument } from './useWorkflowDocument';

/** What the assistant of the editor opens with, when another screen says (plan 41, F3). */
export interface AssistantEntry {
  /** The conversation that wrote the workflow, to go on with (D-06). */
  readonly conversation?: string;
  /** The run that failed, to explain (D-11), and the version it ran. */
  readonly diagnose?: { readonly runId: string; readonly version: number };
}

/** The assistant of one editor: its conversation, its proposal, and what its next request is about. */
export interface EditorAssistant {
  readonly builder: BuilderControl;
  readonly setup: BuilderSetup;
  readonly proposal: ProposalControl;
  readonly focus: StepFocus;
  readonly draft: BuilderDraft | null;
  /** The run the next conversation explains — until one does. */
  readonly about: { readonly runId: string; readonly first: Ask } | undefined;
  /** What to know before the answers: the run ran another version (S-79). */
  readonly note: string | null;
  /** Puts [text] in the box, never sent (plan 39, D-19). */
  write(text: string): void;
  /** The next request is about [step] (B-10). */
  pointAt(step: string): void;
  /** Sends [ask] now when it can — else the column says what is missing (B-15). */
  askNow(ask: Ask): void;
}

/** Puts the focus in the box of the assistant once it is drawn. */
function focusBox(): void {
  requestAnimationFrame(() => {
    document.querySelector<HTMLTextAreaElement>('[data-builder-box]')?.focus();
  });
}

/** The run the next conversation explains: the one another screen asked about, until one is opened. */
function useDiagnosis(entry: AssistantEntry | null, builder: BuilderControl) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(entry?.diagnose?.runId ?? null);
  if (pending !== null && builder.conversation?.purpose === 'diagnose') {
    setPending(null);
  }
  const first: Ask = { prompt: t('workflowEditor.ask.diagnosePrompt') };
  return {
    about: pending === null ? undefined : { runId: pending, first },
    start: (yaml: string): void => {
      if (pending !== null) {
        builder.start(null, NO_AGENT, {
          purpose: 'diagnose',
          runId: pending,
          first: { ask: first, yaml },
        });
      }
    },
  };
}

/** Runs [enter] once when there is something to enter with, however many times the editor is drawn. */
function useOnce(there: boolean, enter: () => void): void {
  const entered = useRef(false);
  const latest = useRef(enter);
  useEffect(() => {
    latest.current = enter;
  });
  useEffect(() => {
    if (there && !entered.current) {
      entered.current = true;
      latest.current();
    }
  }, [there]);
}

/** What to know before the answers: the run ran another version than the one edited (S-79). */
function useVersionNote(
  entry: AssistantEntry | null,
  version: number,
  builder: BuilderControl,
): string | null {
  const { t } = useTranslation();
  const ran = entry?.diagnose?.version ?? version;
  return ran !== version && builder.conversation?.purpose === 'diagnose'
    ? t('workflowEditor.diagnose.otherVersion', { ran, version })
    : null;
}

/** Sends [ask] with [yaml]: in the conversation there is, or in one opened on the folder kept. */
function sendNow(builder: BuilderControl, setup: BuilderSetup, ask: Ask, yaml: string): void {
  const { conversation } = builder;
  if (conversation === null) {
    if (setup.folder !== undefined) {
      builder.start(setup.folder, setup.agent, { first: { ask, yaml } });
    }
    return;
  }
  if (conversation.state !== 'ended' && !isAnswering(conversation)) {
    builder.send(ask, yaml);
  }
}

/**
 * The assistant of the editor (plan 38, B-12; plan 41, F2, F3): one conversation, shared by the column,
 * the drawing and the review of an activation; opened by another screen with a conversation to go on
 * with, or with a run to explain, which starts by itself.
 */
export function useEditorAssistant({
  workflowId,
  version,
  document: text,
  graph,
  entry,
  onOpen,
}: {
  readonly workflowId: string;
  /** The version being edited. */
  readonly version: number;
  readonly document: WorkflowDocument;
  readonly graph: WorkflowGraph;
  readonly entry: AssistantEntry | null;
  /** Opens the column. */
  onOpen(): void;
}): EditorAssistant {
  const builder = useBuilderConversation(workflowId, entry?.conversation ?? null);
  const setup = useBuilderSetup(workflowId);
  const proposal = useProposal(builder, text, graph);
  const names = useMemo(
    () => graph.nodes.filter((node) => !node.id.startsWith('$')).map((node) => node.id),
    [graph],
  );
  const focus = useStepFocus(names);
  const [draft, setDraft] = useState<BuilderDraft | null>(null);
  const diagnosis = useDiagnosis(entry, builder);
  useOnce(entry !== null, () => {
    onOpen();
    diagnosis.start(text.text);
  });
  return {
    builder,
    setup,
    proposal,
    focus,
    draft,
    about: diagnosis.about,
    note: useVersionNote(entry, version, builder),
    write: (words) => {
      setDraft({ text: words, nonce: Date.now() });
    },
    pointAt: (step) => {
      focus.set(step);
      onOpen();
      focusBox();
    },
    askNow: (ask) => {
      onOpen();
      sendNow(builder, setup, ask, text.text);
    },
  };
}
