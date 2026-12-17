import { vi } from 'vitest';
import type { WorkflowBuilderConversation, WorkflowGraph } from '@remote-claude/contracts';

import { BuilderPanel } from '@/features/workflow-editor/components/BuilderPanel';
import type { BuilderPanelProps } from '@/features/workflow-editor/components/BuilderPanel';
import type { BuilderControl } from '@/features/workflow-editor/hooks/useBuilderConversation';
import type { BuilderSetup } from '@/features/workflow-editor/hooks/useBuilderSetup';
import { useProposal } from '@/features/workflow-editor/hooks/useProposal';
import type { WorkflowDocument } from '@/features/workflow-editor/hooks/useWorkflowDocument';
import { aGraph } from './workflow-graph';

export type BuilderTurn = WorkflowBuilderConversation['turns'][number];

/** A conversation with the workflow assistant, ready and empty (plan 38). */
export function aConversation(
  more: Partial<WorkflowBuilderConversation> = {},
): WorkflowBuilderConversation {
  return {
    id: 'c1',
    workflowId: 'wf-1',
    sessionId: 's1',
    workspace: '/srv/app',
    model: null,
    state: 'ready',
    round: 0,
    maxRounds: 3,
    endedReason: null,
    turns: [],
    purpose: 'build',
    runId: null,
    ...more,
  };
}

/** A request answered, with no proposal. */
export function aBuilderTurn(more: Partial<BuilderTurn> = {}): BuilderTurn {
  return {
    id: 't1',
    prompt: 'a notice',
    at: '2026-12-14T10:00:00.000Z',
    status: 'answered',
    reply: 'Here is **one**.',
    proposal: null,
    failure: null,
    sent: 1,
    intent: 'build',
    focus: null,
    attachments: [],
    findings: [],
    ...more,
  };
}

/** The control of a conversation, with every gesture a spy. */
export function aBuilder(
  more: Partial<Omit<BuilderControl, 'start' | 'send' | 'end' | 'release'>> = {},
) {
  return {
    conversation: null,
    error: null,
    opening: false,
    sending: false,
    start: vi.fn<BuilderControl['start']>(),
    send: vi.fn<BuilderControl['send']>(),
    sentText: null,
    refused: null,
    end: vi.fn<BuilderControl['end']>(),
    release: vi.fn<BuilderControl['release']>(),
    gone: false,
    ...more,
  } satisfies BuilderControl;
}

/** The choices before a conversation: no folder, one model. */
export function aSetup(more: Partial<BuilderSetup> = {}) {
  return {
    folder: undefined,
    setFolder: vi.fn<BuilderSetup['setFolder']>(),
    model: null,
    setModel: vi.fn<BuilderSetup['setModel']>(),
    models: [{ value: 'big', displayName: 'Big model' }],
    ...more,
  } satisfies BuilderSetup;
}

/** A document whose text is [text], with every gesture a spy. */
export function aDocument(text: string) {
  return {
    model: null,
    text,
    dirty: false,
    apply: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    canUndo: false,
    canRedo: false,
    saved: vi.fn(),
    reload: vi.fn(),
    replace: vi.fn<(next: string) => void>(),
    history: { entries: [], current: 0 },
    go: vi.fn(),
  } satisfies WorkflowDocument;
}

/** The column of the assistant with its proposal, as the editor puts them together. */
export function Panel({
  graph = aGraph([], []),
  ...props
}: Omit<BuilderPanelProps, 'proposal'> & { readonly graph?: WorkflowGraph }): React.JSX.Element {
  const proposal = useProposal(props.builder, props.document, graph);
  return <BuilderPanel {...props} proposal={proposal} />;
}
