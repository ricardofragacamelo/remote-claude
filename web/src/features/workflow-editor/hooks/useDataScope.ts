import { useEffect, useState } from 'react';
import type { WorkflowScopeItem } from '@remote-claude/contracts';

import { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { fetchDataScope } from '../services/workflow-editor.service';

/** How long the text rests before its scope is asked again (S-65). */
export const SCOPE_PAUSE_MS = 400;

/** What a step may read, as far as the backend said (plan 42, B-09). */
export interface DataScope {
  /** The values, `null` before the first answer — or while a step is chosen anew. */
  readonly items: readonly WorkflowScopeItem[] | null;
  /** The scope could not be read; the fields go on with what they had. */
  readonly error: AppError | null;
  readonly loading: boolean;
}

const NONE: DataScope = { items: null, error: null, loading: false };

/**
 * The data scope of [step] in [text] (plan 42, B-09, D-03): asked after the text rests — editing fast
 * asks once (S-65) —, the request before cancelled, and logged with the step and the count, never
 * the text. `enabled` off — the text does not read — asks nothing.
 */
export function useDataScope(text: string, step: string | null, enabled: boolean): DataScope {
  const [scope, setScope] = useState<DataScope>(NONE);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setScope((current) => ({ ...current, loading: true }));
      fetchDataScope(text, step, controller.signal).then(
        (answer) => {
          logger.debug(
            { op: 'workflowEditor.scope', step, count: answer.items.length, sketch: answer.sketch },
            'data scope read',
          );
          setScope({ items: answer.items, error: null, loading: false });
        },
        (failure: unknown) => {
          if (controller.signal.aborted) {
            return;
          }
          setScope({
            items: null,
            error:
              failure instanceof AppError
                ? failure
                : new AppError('INTERNAL', 'common.error.unexpected', 'unknown'),
            loading: false,
          });
        },
      );
    }, SCOPE_PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, step, enabled]);

  return enabled ? scope : NONE;
}
