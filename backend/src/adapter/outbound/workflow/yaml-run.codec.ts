import { Document, isMap, isSeq } from 'yaml';

import type { WorkflowRun } from '@remote-claude/contracts';
import type { WorkflowExchangeCodec } from '@application/workflow';

/** `HH:MM:SS` of an ISO instant — what a person reads of when a step ran. */
function clock(iso: string): string {
  return iso.slice(11, 19);
}

/** How long, as `1h02m03s`, `3m28s`, `12s`. */
function lasting(ms: number): string {
  const seconds = Math.round(ms / 1_000);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const rest = seconds % 60;
  const parts = [
    hours > 0 ? `${String(hours)}h` : '',
    hours > 0 || minutes > 0 ? `${String(minutes).padStart(hours > 0 ? 2 : 1, '0')}m` : '',
    `${String(rest).padStart(hours > 0 || minutes > 0 ? 2 : 1, '0')}s`,
  ];
  return parts.join('');
}

/** When one step ran, as a person reads it: `14:02:12 → 14:03:40 (1m28s)`, or since when. */
export function whenRan(step: WorkflowRun['steps'][number]): string | null {
  if (step.startedAt === null) {
    return null;
  }
  if (step.finishedAt === null) {
    return `${clock(step.startedAt)} →`;
  }
  const duration = step.durationMs === null ? '' : ` (${lasting(step.durationMs)})`;
  return `${clock(step.startedAt)} → ${clock(step.finishedAt)}${duration}`;
}

/**
 * The record of a run as `run@1` YAML (plan 32, B-31): the same record `GET /workflow-runs/:id`
 * answers — it validates in `run.schema.json` (S-159) —, written by the `yaml` library, the steps in
 * the order of `seq` with when each ran in a comment. No header: that is plan 33's (D-29).
 */
export class YamlRunCodec implements WorkflowExchangeCodec {
  runText(record: WorkflowRun): string {
    const steps = [...record.steps].sort((a, b) => a.seq - b.seq);
    const document = new Document({ ...record, steps }, { aliasDuplicateObjects: false });
    const nodes = document.get('steps', true);
    if (isSeq(nodes)) {
      nodes.items.forEach((node, index) => {
        const step = steps[index];
        const when = step === undefined ? null : whenRan(step);
        if (isMap(node) && when !== null) {
          node.commentBefore = ` ${when}`;
        }
      });
    }
    return document.toString({ lineWidth: 0 });
  }
}
