import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FailureMark } from '@/features/workflow-flow';
import { failureMarks } from '../lib/failure-marks';
import { STATS_RUNS, useStepStats } from './useStepStats';

/** The versions the layer counts: all of them, or the one on (D-17). */
export type LayerVersion = 'all' | 'active';

/** "Where it fails most" (plan 42, B-16): on or off, its filters, and the marks of the steps. */
export interface FailureLayer {
  readonly on: boolean;
  toggle(): void;
  readonly version: LayerVersion;
  setVersion(version: LayerVersion): void;
  /** A trigger's `on`, or `all`. */
  readonly trigger: string;
  setTrigger(trigger: string): void;
  /** How many runs the history counted — `null` while it is read. */
  readonly runs: number | null;
  /** The marks of the steps — `undefined` with the layer off, or its history not read yet. */
  readonly marks: ReadonlyMap<string, FailureMark> | undefined;
}

/**
 * The layer "where it fails most" of the drawing (plan 42, B-16, D-06, D-17): off until the person
 * turns it on — only then the history is read —, by every version or the one on, by any trigger or one.
 */
export function useFailureLayer(workflowId: string, steps: readonly string[]): FailureLayer {
  const { t, i18n } = useTranslation();
  const [on, setOn] = useState(false);
  const [version, setVersion] = useState<LayerVersion>('all');
  const [trigger, setTrigger] = useState('all');
  const stats = useStepStats(workflowId, { runs: STATS_RUNS, version, trigger }, on);
  const data = on ? stats.data : undefined;
  return {
    on,
    toggle: () => {
      setOn((current) => !current);
    },
    version,
    setVersion,
    trigger,
    setTrigger,
    runs: data?.runs ?? null,
    marks:
      data === undefined ? undefined : failureMarks(steps, data, { t, language: i18n.language }),
  };
}
