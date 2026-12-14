import { AppError } from '@/shared/api/errors';
import { newTraceId } from '@/shared/lib/trace';
import { logger } from '@/shared/logging/logger';
import type { WorkflowGraphViewProps } from '../types/flow';

/** The canvas as its chunk gives it. */
export type CanvasComponent = (props: WorkflowGraphViewProps) => React.JSX.Element;

/** How the chunk of the canvas is reached — a test stands another in. */
export type CanvasLoader = () => Promise<CanvasComponent>;

/**
 * React Flow is a chunk of its own, reached only by this `import()` — never the first page's
 * (plan 36, B-04, S-06; ADR-029).
 */
const DEFAULT_LOADER: CanvasLoader = () =>
  import('../components/WorkflowGraphView').then((module) => module.default);

let loader: CanvasLoader = DEFAULT_LOADER;
let loading: Promise<CanvasComponent> | null = null;

/**
 * The canvas — loaded once per page, however many screens ask (S-07). A load that fails is forgotten,
 * so "try again" really tries again.
 *
 * @throws {AppError} `NETWORK_UNREACHABLE` — the chunk did not arrive
 */
export function loadCanvas(): Promise<CanvasComponent> {
  if (loading !== null) {
    return loading;
  }
  logger.debug({ op: 'workflowFlow.load' }, 'canvas loading');
  const started = loader().then(
    (component) => {
      logger.debug({ op: 'workflowFlow.load', outcome: 'loaded' }, 'canvas loaded');
      return component;
    },
    (error: unknown) => {
      loading = null;
      logger.warn(
        { op: 'workflowFlow.load', outcome: 'failed', err: String(error) },
        'canvas failed to load',
      );
      throw new AppError('NETWORK_UNREACHABLE', 'workflowFlow.canvas.loadFailed', newTraceId());
    },
  );
  loading = started;
  return started;
}

/** Stands another loader in — what jsdom tests do — or, with none, puts the default back. */
export function setCanvasLoader(next?: CanvasLoader): void {
  loader = next ?? DEFAULT_LOADER;
  loading = null;
}
