import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { isFullyRecommended } from '../lib/decision-answers';
import { answerRecommended } from '../services/decision.service';
import type { BatchResult, Decision } from '../types/decision';
import { applyChange, reloadBox } from './decision-cache';

/** "Accept every recommendation" (B-15, D-14). */
export interface RecommendationBatch {
  /** The decisions it would answer: open, totally recommended, not a request of a session. */
  readonly candidates: readonly Decision[];
  readonly running: boolean;
  readonly results: readonly BatchResult[] | null;
  readonly error: AppError | null;
  run(): void;
}

/** The batch offered once two or more decisions are totally recommended (S-79). */
export function useRecommendationBatch(open: readonly Decision[]): RecommendationBatch {
  const client = useQueryClient();
  const candidates = open.filter(isFullyRecommended);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<readonly BatchResult[] | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  const run = (): void => {
    setRunning(true);
    setError(null);
    answerRecommended(candidates.map((decision) => decision.id))
      .then((done) => {
        for (const result of done) {
          if (result.decision !== null && result.decision.status !== 'open') {
            applyChange(client, 'answered', result.decision);
          }
        }
        setResults(done);
      })
      .catch((failure: unknown) => {
        setError(failure as AppError);
        reloadBox(client);
      })
      .finally(() => {
        setRunning(false);
      });
  };

  return { candidates, running, results, error, run };
}
