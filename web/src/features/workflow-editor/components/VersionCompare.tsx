import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraph, WorkflowVersion } from '@remote-claude/contracts';

import { TextDiff } from '@/features/editor';
import { FlowCanvas } from '@/features/workflow-flow';
import { ErrorState } from '@/shared/components/ErrorState';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { useVersionPair } from '../hooks/useVersionHistory';
import type { VersionPair } from '../hooks/useVersionHistory';
import { proposalDiff } from '../lib/proposal-diff';
import { EMPTY_GRAPH } from '../lib/step-reading';
import { DiffLegend } from './ProposalPreview';

/** The two tabs of a comparison. */
type CompareTab = 'text' | 'drawing';

export interface VersionCompareProps extends VersionPair {
  /** The name of the workflow, for the drawing's label. */
  readonly name: string;
}

/** One version as a side of the drawing: its text and its graph — none when it was never drawn. */
function drawn(version: WorkflowVersion): { text: string; graph: WorkflowGraph } {
  return { text: version.source, graph: version.graph ?? EMPTY_GRAPH };
}

/** The drawing of two versions: what was added, taken out and changed, with its legend. */
export function DrawingDiff({
  before,
  after,
  name,
}: {
  readonly before: WorkflowVersion;
  readonly after: WorkflowVersion;
  readonly name: string;
}): React.JSX.Element {
  const { t } = useTranslation();
  const diff = proposalDiff(drawn(before), drawn(after));
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <DiffLegend diff={diff} />
      <div className="min-h-0 flex-1">
        <FlowCanvas
          graph={diff.graph}
          label={t('workflowEditor.compare.canvas', { name })}
          selected={null}
          onSelect={() => undefined}
          marks={diff.marks}
          newLinks={diff.links}
        />
      </div>
    </div>
  );
}

/** The two versions are still read. */
function CompareLoading(): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <p role="status" className="text-ui-sm text-muted-foreground">
      {t('workflowEditor.compare.loading')}
    </p>
  );
}

/** The drawing of the change an activation reviews — the two versions read (plan 42, B-20). */
export function ActivationDrawing({
  workflowId,
  pair,
  name,
}: {
  readonly workflowId: string;
  readonly pair: readonly [number, number];
  readonly name: string;
}): React.JSX.Element {
  const versions = useVersionPair(workflowId, pair);
  if (versions.before === null || versions.after === null) {
    return <CompareLoading />;
  }
  return <DrawingDiff before={versions.before} after={versions.after} name={name} />;
}

/**
 * Two versions side by side (plan 42, B-19, D-13): the text's diff, and the drawing with what was
 * added, taken out and changed — the comparison of plan 41, with its legend. The same version twice,
 * or two that say the same, are "the same" (S-112); a side that could not be read says so (S-113).
 */
export function VersionCompare({
  before,
  after,
  error,
  name,
}: VersionCompareProps): React.JSX.Element {
  const { t } = useTranslation();
  const [tab, setTab] = useState<CompareTab>('text');
  if (error !== null) {
    return <ErrorState error={error} />;
  }
  if (before === null || after === null) {
    return <CompareLoading />;
  }
  const diff = proposalDiff(drawn(before), drawn(after));
  const labels = {
    before: t('workflowEditor.compare.version', { version: before.head.number }),
    after: t('workflowEditor.compare.version', { version: after.head.number }),
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {diff.same && before.source === after.source ? (
        <p role="status" className="text-ui-sm">
          {t('workflowEditor.compare.same')}
        </p>
      ) : null}
      <Tabs
        value={tab}
        onValueChange={(next) => {
          setTab(next as CompareTab);
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList aria-label={t('workflowEditor.compare.tabs')}>
          <TabsTrigger value="text">{t('workflowEditor.compare.text')}</TabsTrigger>
          <TabsTrigger value="drawing">{t('workflowEditor.compare.drawing')}</TabsTrigger>
        </TabsList>
        <TabsContent value="text" className="min-h-0 flex-1">
          <TextDiff
            original={before.source}
            modified={after.source}
            language="yaml"
            originalLabel={labels.before}
            modifiedLabel={labels.after}
          />
        </TabsContent>
        <TabsContent value="drawing" className="flex min-h-0 flex-1 flex-col gap-2">
          <DrawingDiff before={before} after={after} name={name} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
