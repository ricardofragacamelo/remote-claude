import { useEffect, useRef, useState } from 'react';
import type { WorkflowGraph, WorkflowIssue, WorkflowOutline } from '@remote-claude/contracts';

import { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { readable } from '../lib/workflow-document';
import { validateWorkflowText } from '../services/workflow-editor.service';

/** How long the text rests before it is validated again (plan 36, B-13; R-04). */
export const VALIDATION_DEBOUNCE_MS = 400;

/** What the editor knows of the text it has, from the last answer of the validation. */
export interface TextCheck {
  /** The last graph that read — kept while the text does not read (S-63). */
  readonly graph: WorkflowGraph | null;
  readonly errors: readonly WorkflowIssue[];
  /** The warnings of good practice and of the installation — never keeping it from activating (plan 42, B-14). */
  readonly warnings: readonly WorkflowIssue[];
  readonly valid: boolean;
  /** The outline of the text while it is valid — the inputs the test asks for (B-21). */
  readonly outline: WorkflowOutline | null;
  /** Why the graph on screen is not the text's: it does not parse, or it does not follow the format. */
  readonly stale: 'unreadable' | 'format' | null;
  /** The validation could not be asked — offline, or the text past the ceiling (S-66, S-67). */
  readonly failure: AppError | null;
  /** A validation is in flight. */
  readonly checking: boolean;
}

/**
 * The text, validated as it changes (plan 36, B-13): after a rest, `POST /workflows/validate`, one
 * request in flight — the one before cancelled (S-64) — and an answer older than the newest asked
 * dropped by its number (S-65). The graph of the answer redraws the canvas; a text that does not read
 * keeps the last graph, greyed (S-63). Each request is logged with its size, its time and how many
 * errors — never the text.
 */
export function useWorkflowValidation(
  text: string | null,
  initial: {
    readonly graph: WorkflowGraph | null;
    readonly errors: readonly WorkflowIssue[];
    readonly warnings: readonly WorkflowIssue[];
    readonly valid: boolean;
    readonly outline: WorkflowOutline | null;
  },
): TextCheck {
  const [check, setCheck] = useState<TextCheck>({
    graph: initial.graph,
    errors: initial.errors,
    warnings: initial.warnings,
    valid: initial.valid,
    outline: initial.outline,
    stale: null,
    failure: null,
    checking: false,
  });
  const asked = useRef(0);
  const first = useRef(text);

  useEffect(() => {
    if (text === null || (text === first.current && asked.current === 0)) {
      return undefined;
    }
    const number = ++asked.current;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const started = performance.now();
      setCheck((current) => ({ ...current, checking: true }));
      validateWorkflowText(text, controller.signal).then(
        (answer) => {
          logger.debug(
            {
              op: 'workflowEditor.validate',
              bytes: text.length,
              ms: Math.round(performance.now() - started),
              errors: answer.errors.length,
              request: number,
            },
            'workflow text validated',
          );
          if (number !== asked.current) {
            return;
          }
          const graph = answer.graph ?? null;
          setCheck((current) => ({
            graph: graph ?? current.graph,
            errors: answer.errors,
            warnings: answer.warnings,
            valid: answer.valid,
            outline: answer.outline,
            stale: graph !== null ? null : readable(text) ? 'format' : 'unreadable',
            failure: null,
            checking: false,
          }));
        },
        (error: unknown) => {
          if (controller.signal.aborted || number !== asked.current) {
            return;
          }
          logger.debug(
            {
              op: 'workflowEditor.validate',
              bytes: text.length,
              outcome: 'failed',
              request: number,
            },
            'workflow text not validated',
          );
          setCheck((current) => ({
            ...current,
            failure: error instanceof AppError ? error : null,
            checking: false,
          }));
        },
      );
    }, VALIDATION_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  return check;
}
