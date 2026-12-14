import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { useCanvas } from '../hooks/useCanvas';
import type { WorkflowGraphViewProps } from '../types/flow';

/**
 * The canvas of a flow, loaded on demand (plan 36, B-04, S-07): a word while its chunk comes, "try
 * again" when it did not — never a blank area.
 */
export function FlowCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  const { t } = useTranslation();
  const { Canvas, error, retry } = useCanvas();

  if (error !== null) {
    return (
      <div role="alert" className="grid h-full place-items-center gap-2 p-4 text-center">
        <p>{t(error.messageKey)}</p>
        <Button variant="outline" onClick={retry}>
          {t('workflowFlow.canvas.retry')}
        </Button>
      </div>
    );
  }
  if (Canvas === null) {
    return (
      <p role="status" className="grid h-full place-items-center text-muted-foreground">
        {t('workflowFlow.canvas.loading')}
      </p>
    );
  }
  return <Canvas {...props} />;
}
