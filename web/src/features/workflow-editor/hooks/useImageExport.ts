import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraph } from '@remote-claude/contracts';

import { KIND_LOOKS } from '@/features/workflow-flow';
import { logger } from '@/shared/logging/logger';
import { saveFile } from '@/shared/lib/download';
import { imageLook, imageName, svgSize, svgToPng } from '../lib/flow-image';
import { graphSvg } from '../lib/graph-svg';

/**
 * The drawing of a workflow as an image (plan 40, B-19; D-13): an SVG drawn from the graph, or a PNG of
 * it at twice the scale, named by the workflow and its version. A browser that cannot draw the PNG is
 * logged and told in words — the text never changes.
 */
export function useImageExport(input: {
  readonly graph: WorkflowGraph;
  readonly name: string;
  readonly version: number;
  onFailed(message: string): void;
}): (format: 'svg' | 'png') => Promise<void> {
  const { t } = useTranslation();
  const { graph, name, version, onFailed } = input;
  return useCallback(
    async (format) => {
      const svg = graphSvg(
        graph,
        imageLook((node) => t(KIND_LOOKS[node.kind].key)),
      );
      const file = imageName(name, version, format);
      logger.debug(
        { op: 'workflowEditor.export', format, nodes: graph.nodes.length },
        'drawing exported',
      );
      if (format === 'svg') {
        saveFile(new Blob([svg], { type: 'image/svg+xml' }), file);
        return;
      }
      try {
        const size = svgSize(svg);
        saveFile(await svgToPng(svg, size.width, size.height), file);
      } catch (error) {
        logger.warn(
          { op: 'workflowEditor.export', err: error },
          'the browser did not draw the PNG',
        );
        onFailed(t('workflowEditor.flow.exportFailed'));
      }
    },
    [graph, name, version, onFailed, t],
  );
}
