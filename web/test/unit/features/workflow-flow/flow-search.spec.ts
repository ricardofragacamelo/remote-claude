import { describe, expect, it } from 'vitest';
import type { WorkflowGraphNode } from '@remote-claude/contracts';

import { plainText, searchSteps, stepThrough } from '@/features/workflow-flow/lib/flow-search';

function node(id: string, kind: string, description: string | null = null): WorkflowGraphNode {
  return {
    id,
    name: id.startsWith('$') ? '' : id,
    kind: kind as WorkflowGraphNode['kind'],
    action: id.startsWith('$') ? null : 'notify',
    group: null,
    params: {},
    capabilities: [],
    position: { x: 0, y: 0, width: 220, height: 64, source: 'auto' },
    errors: [],
    lines: null,
    unreachable: false,
    description,
  };
}

const NODES = [
  node('$trigger', 'trigger'),
  node('rodar-testes', 'check'),
  node('avisar', 'notify', 'Diz ao time que os TESTES passaram.'),
  node('decidir', 'human'),
  node('$end', 'end'),
];

const LABELS: Readonly<Record<string, string>> = {
  check: 'Verificação',
  notify: 'Aviso',
  human: 'Decisão',
};

const labelOf = (each: WorkflowGraphNode): string => LABELS[each.kind] ?? '';

describe('finding a step on the drawing — plan 40, B-11, D-10', () => {
  it('finds by the name and by the description, without case or accent — S-54', () => {
    expect(searchSteps(NODES, 'TESTE', labelOf)).toEqual(['rodar-testes', 'avisar']);
    expect(searchSteps(NODES, 'decisao', labelOf)).toEqual(['decidir']);
    expect(searchSteps(NODES, 'verificacao', labelOf)).toEqual(['rodar-testes']);
  });

  it('finds nothing for an empty search, a search of spaces, or what no step has — S-56', () => {
    expect(searchSteps(NODES, '', labelOf)).toEqual([]);
    expect(searchSteps(NODES, '   ', labelOf)).toEqual([]);
    expect(searchSteps(NODES, 'xyz', labelOf)).toEqual([]);
  });

  it('never finds the reserved nodes, whatever their label', () => {
    expect(searchSteps(NODES, 'trigger', (each) => each.kind)).toEqual([]);
    expect(searchSteps(NODES, 'end', (each) => each.kind)).toEqual([]);
  });

  it('goes to the next and the one before, round at both ends — S-55', () => {
    expect(stepThrough(['a', 'b', 'c'], 0, 1)).toBe(1);
    expect(stepThrough(['a', 'b', 'c'], 2, 1)).toBe(0);
    expect(stepThrough(['a', 'b', 'c'], 0, -1)).toBe(2);
    expect(stepThrough([], 0, 1)).toBe(-1);
    // From none chosen yet: forward is the first, back the last.
    expect(stepThrough(['a', 'b', 'c'], -1, 1)).toBe(0);
    expect(stepThrough(['a', 'b', 'c'], -1, -1)).toBe(2);
  });

  it('compares plain text', () => {
    expect(plainText('Decisão ÁGIL')).toBe('decisao agil');
  });
});
