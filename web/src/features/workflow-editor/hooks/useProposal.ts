import { useMemo, useState } from 'react';
import type {
  WorkflowBuilderConversation,
  WorkflowBuilderProposal,
  WorkflowGraph,
} from '@remote-claude/contracts';

import { wholeGraph } from '@/features/workflow-flow';
import { proposalDiff } from '../lib/proposal-diff';
import type { ProposalDiff } from '../lib/proposal-diff';
import { isAnswering } from './useBuilderConversation';
import type { BuilderControl } from './useBuilderConversation';
import type { WorkflowDocument } from './useWorkflowDocument';

type Turn = WorkflowBuilderConversation['turns'][number];

/** The proposal on the table: what it is to the text now, and what is done with it. */
export interface ProposalControl {
  readonly turn: Turn | null;
  readonly proposal: WorkflowBuilderProposal | null;
  /** What it changes on the drawing — `null` when it has no drawing. */
  readonly diff: ProposalDiff | null;
  /** The text changed since the request went (plan 38, S-74). */
  readonly changed: boolean;
  /** It is the text now. */
  readonly applied: boolean;
  /** The drawing shows it (plan 41, D-07). */
  readonly previewing: boolean;
  /** The drawing stopped showing it because the text changed (S-51). */
  readonly previewLost: boolean;
  preview(on: boolean): void;
  apply(): void;
  discard(): void;
}

/** The last turn of the conversation, once nothing is being answered. */
function settledTurn(builder: BuilderControl): Turn | null {
  const { conversation } = builder;
  return isAnswering(conversation) ? null : (conversation?.turns.at(-1) ?? null);
}

/** What [proposal] is to the text now: the same, or asked of another text. */
function standing(
  proposal: WorkflowBuilderProposal | null,
  sentText: string | null,
  text: string,
): { readonly applied: boolean; readonly changed: boolean } {
  const applied = proposal?.yaml === text;
  return { applied, changed: !applied && sentText !== null && sentText !== text };
}

/**
 * The last proposal of the assistant and its preview (plan 41, B-08): the card of the column and the
 * drawing act on the same one, so applying or discarding in either is the same. The preview closes by
 * itself when the text changes under it.
 */
export function useProposal(
  builder: BuilderControl,
  document: WorkflowDocument,
  graph: WorkflowGraph,
): ProposalControl {
  const [discarded, setDiscarded] = useState<string | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const turn = settledTurn(builder);
  const id = turn?.id ?? null;
  const proposal = id === discarded ? null : (turn?.proposal ?? null);
  const { text } = document;
  const { applied, changed } = standing(proposal, builder.sentText, text);

  const diff = useMemo(() => {
    const drawn = proposal?.graph ?? null;
    return proposal === null || drawn === null
      ? null
      : proposalDiff({ text, graph }, { text: proposal.yaml, graph: wholeGraph(drawn) });
  }, [proposal, text, graph]);
  // Asked for, of this proposal, and there is still something to show.
  const open = asked === id && diff !== null && !applied;

  return {
    turn,
    proposal,
    diff,
    changed,
    applied,
    previewing: open && !changed,
    previewLost: open && changed,
    preview: (on) => {
      setAsked(on ? id : null);
    },
    apply: () => {
      if (proposal !== null) {
        document.replace(proposal.yaml);
        setAsked(null);
      }
    },
    discard: () => {
      setDiscarded(id);
      setAsked(null);
    },
  };
}
