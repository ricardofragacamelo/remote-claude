import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/shared/components/ui/resizable';
import { useTimelineSplit } from '../hooks/useTimeline';
import { Timeline } from './Timeline';

export interface TimelineSplitProps {
  /** The real path of the folder of the tab. */
  readonly folder: string;

  /** What the Timeline sits under — the tree of the Explorer. */
  readonly children: ReactNode;
}

/**
 * {@link children} over the Timeline of the folder tab.
 *
 * Closed, the Timeline is only its header, under everything else. Open, the two share the height
 * and the line between them is dragged — or moved with the arrow keys — to give one more of it; the
 * split is the tab's, kept across closing and opening the section.
 */
export function TimelineSplit({ folder, children }: TimelineSplitProps): React.JSX.Element {
  const { t } = useTranslation();
  const { open, layout, layoutChanged } = useTimelineSplit(folder);

  if (!open) {
    return (
      <>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        <Timeline folder={folder} />
      </>
    );
  }

  return (
    <ResizablePanelGroup
      orientation="vertical"
      className="min-h-0 flex-1"
      defaultLayout={layout}
      onLayoutChanged={layoutChanged}
    >
      <ResizablePanel id="above" minSize="15">
        <div className="flex h-full min-h-0 flex-col">{children}</div>
      </ResizablePanel>
      <ResizableHandle aria-label={t('fileHistory.timeline.resize')} />
      <ResizablePanel id="timeline" minSize="15" maxSize="85">
        <Timeline folder={folder} />
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
