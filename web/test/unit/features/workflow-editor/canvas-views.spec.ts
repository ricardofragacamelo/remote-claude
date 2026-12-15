import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkflowGraphNode } from '@remote-claude/contracts';

import { nodeFormAt, SEMANTIC_ZOOM } from '@/features/workflow-flow/types/flow';
import {
  changed,
  HISTORY_CEILING,
  openedHistory,
  stepsTo,
  TYPING_PAUSE_MS,
  versionOf,
} from '@/features/workflow-editor/lib/edit-history';
import type { HistoryState } from '@/features/workflow-editor/lib/edit-history';
import { imageLook, imageName, svgSize, svgToPng } from '@/features/workflow-editor/lib/flow-image';
import { graphSvg } from '@/features/workflow-editor/lib/graph-svg';
import { historyWords } from '@/features/workflow-editor/lib/history-words';
import { slugOf, STEP_NAME_LENGTH, stepNameOf } from '@/features/workflow-editor/lib/step-names';
import { STEP_NAME } from '@/features/workflow-editor/lib/workflow-document';
import { translator } from '../../../support/render';
import { aGraph, aNode, anEdge } from '../../../support/workflow-graph';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the names a new step is born with — plan 40, B-20, D-14', () => {
  it('is the verb of its action in the language of the person — S-94', () => {
    expect(stepNameOf(translator('pt-BR'), 'verify')).toBe('verificar');
    expect(stepNameOf(translator('en'), 'verify')).toBe('verify');
    expect(stepNameOf(translator('pt-BR'), 'session.start')).toBe('iniciar-sessao');
    expect(stepNameOf(translator('pt-BR'), 'plan.decide')).toBe('decidir-plano');
  });

  it('falls back to the action itself when no words name it', () => {
    expect(stepNameOf(translator('en'), 'something.new')).toBe('something-new');
  });

  it('writes words as ASCII with dashes, starting with a letter — S-95', () => {
    expect(slugOf('Decisão: plano?')).toBe('decisao-plano');
    expect(slugOf('  2 Já é --- hora!  ')).toBe('ja-e-hora');
  });

  it('cuts a long name at the end of a word within the ceiling — S-96', () => {
    const long = slugOf('verificar os testes de integração do projeto inteiro agora');
    expect(long.length).toBeLessThanOrEqual(STEP_NAME_LENGTH);
    expect(long).toBe('verificar-os-testes-de');
    expect(slugOf('a'.repeat(40))).toHaveLength(STEP_NAME_LENGTH);
  });

  it('always gives a name the format takes, whatever the words — S-98', () => {
    const alphabet = 'aáãçé ZÜ09-_!?#/\\.:é漢字ab';
    for (let round = 0; round < 300; round += 1) {
      const words = Array.from(
        { length: 1 + (round % 50) },
        (_, index) => alphabet[(round * 7 + index * 13) % alphabet.length],
      ).join('');
      const name = slugOf(words);
      expect(name === '' || STEP_NAME.test(name), `${words} → ${name}`).toBe(true);
    }
  });
});

const GRAPH = aGraph(
  [
    aNode('$trigger', 'trigger', { x: 0, y: 0 }),
    aNode('ask', 'human', { x: 0, y: 100 }),
    aNode('all', 'group', { x: 300, y: 0 }),
  ],
  [
    anEdge('$trigger', 'ask', 'next', {
      points: [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ],
    }),
  ],
  { notes: [{ id: 'n1', x: 50, y: 400, text: 'line <one> & "two"\nsecond' }], width: 600 },
);

const LOOK = {
  background: 'white',
  foreground: 'black',
  muted: 'gray',
  border: 'silver',
  note: 'lightyellow',
  category: () => 'blue',
  kind: (node: WorkflowGraphNode) => `kind of ${node.kind}`,
};

describe('the drawing as an image — plan 40, B-19, D-13', () => {
  it('draws every node, link and note, the text safe, the margins around — S-89', () => {
    const svg = graphSvg(GRAPH, LOOK);

    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('>ask<');
    expect(svg).toContain('kind of trigger');
    expect(svg).toContain('line &lt;one&gt; &amp; &quot;two&quot;');
    expect(svg).toContain('<polyline points="1,2 3,4"');
    expect(svg).toContain('stroke-dasharray="4 4"');
    expect(svgSize(svg)).toEqual({ width: 648, height: 648 });
  });

  it('draws the same graph the same way twice — S-93', () => {
    expect(graphSvg(GRAPH, LOOK)).toBe(graphSvg(GRAPH, LOOK));
  });

  it('names the image by the workflow and its version', () => {
    expect(imageName('Review it / now', 3, 'png')).toBe('Review-it-now-v3.png');
    expect(imageName('!!!', 1, 'svg')).toBe('workflow-v1.svg');
    expect(svgSize('<svg>')).toEqual({ width: 0, height: 0 });
  });

  it('reads the colours of the theme, with a fallback where the page has none', () => {
    const look = imageLook(() => 'kind');
    expect(look.background).toBe('#ffffff');
    expect(look.category(GRAPH.nodes[1] as WorkflowGraphNode)).toBe('#888888');
  });

  it('makes a PNG at twice the scale, or says the browser could not — S-90, S-92', async () => {
    const drawn: number[] = [];
    let fail: 'none' | 'load' | 'context' | 'blob' = 'none';
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_: string) {
        queueMicrotask(() => {
          if (fail === 'load') {
            this.onerror?.();
          } else {
            this.onload?.();
          }
        });
      }
    }
    vi.stubGlobal('Image', FakeImage);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag !== 'canvas') {
        return document.createElementNS('http://www.w3.org/1999/xhtml', tag);
      }
      return {
        width: 0,
        height: 0,
        getContext: () =>
          fail === 'context'
            ? null
            : { scale: (x: number) => drawn.push(x), drawImage: () => undefined },
        toBlob: (done: (blob: Blob | null) => void) => {
          done(fail === 'blob' ? null : new Blob(['png']));
        },
      };
    }) as typeof document.createElement);

    await expect(svgToPng('<svg/>', 10, 20)).resolves.toBeInstanceOf(Blob);
    expect(drawn).toEqual([2]);
    for (const way of ['load', 'context', 'blob'] as const) {
      fail = way;
      await expect(svgToPng('<svg/>', 10, 20)).rejects.toThrow();
    }
    vi.unstubAllGlobals();
  });
});

describe('the history of the edits — plan 40, B-17, D-12', () => {
  const edit = (state: HistoryState, version: number, key: string | null, now = 0): HistoryState =>
    changed(state, {
      version,
      words: key === null ? null : { key },
      now,
      undone: false,
    });

  it('adds an entry per gesture, with its words — S-78', () => {
    const state = edit(edit(openedHistory(1), 2, 'a'), 3, 'b');
    expect(state.entries.map((entry) => entry.words.key)).toEqual([
      'workflowEditor.history.opened',
      'a',
      'b',
    ]);
    expect(state.current).toBe(2);
  });

  it('keeps typing in one entry until a pause, then starts another — S-79', () => {
    let state = edit(openedHistory(1), 2, null, 0);
    state = edit(state, 3, null, TYPING_PAUSE_MS - 1);
    expect(state.entries).toHaveLength(2);
    state = edit(state, 4, null, TYPING_PAUSE_MS * 2);
    state = edit(state, 5, null, TYPING_PAUSE_MS * 4);
    expect(state.entries.map((entry) => entry.typing)).toEqual([false, true, true, true]);
  });

  it('moves to the entry an undo or a redo lands on — S-80', () => {
    const state = edit(edit(openedHistory(1), 2, 'a'), 3, 'b');
    const back = changed(state, { version: 2, words: null, now: 0, undone: true });
    expect(back.current).toBe(1);
    expect(stepsTo(back, 2)).toBe(1);
    expect(versionOf(back, 0)).toBe(1);
    expect(versionOf(back, 9)).toBeNull();
    // An undo inside a typing nobody listed leaves the place as it was.
    expect(changed(back, { version: 99, words: null, now: 0, undone: true })).toBe(back);
  });

  it('cuts the edits undone when a new one comes — S-81', () => {
    const state = edit(edit(openedHistory(1), 2, 'a'), 3, 'b');
    const back = changed(state, { version: 2, words: null, now: 0, undone: true });
    const again = edit(back, 4, 'c');
    expect(again.entries.map((entry) => entry.words.key)).toEqual([
      'workflowEditor.history.opened',
      'a',
      'c',
    ]);
  });

  it('keeps the first entry and the newest within the ceiling — S-84', () => {
    let state = openedHistory(0);
    for (let version = 1; version <= HISTORY_CEILING + 20; version += 1) {
      state = edit(state, version, 'x');
    }
    expect(state.entries).toHaveLength(HISTORY_CEILING);
    expect(state.entries[0]?.words.key).toBe('workflowEditor.history.opened');
    expect(state.entries.at(-1)?.versions).toEqual([HISTORY_CEILING + 20]);
  });

  it('names each operation with its params — S-82', () => {
    expect(historyWords({ kind: 'addStep', name: 'a', action: 'notify', after: null })).toEqual({
      key: 'workflowEditor.history.addStep',
      params: { step: 'a' },
    });
    expect(historyWords({ kind: 'fixAll', fixes: [] }).params).toEqual({ count: 0 });
    expect(historyWords({ kind: 'clearLayout' })).toEqual({
      key: 'workflowEditor.history.clearLayout',
    });
    expect(historyWords({ kind: 'rename', from: 'a', to: 'b' }).params).toEqual({
      from: 'a',
      to: 'b',
    });
  });
});

describe('the zoom of the drawing — plan 40, B-21, D-15', () => {
  it('draws a node whole at 0.6 and shorter just under — S-102', () => {
    expect(nodeFormAt(SEMANTIC_ZOOM.compact)).toBe('full');
    expect(nodeFormAt(0.59)).toBe('compact');
  });

  it('draws only the band and the name under 0.35 — S-103', () => {
    expect(nodeFormAt(SEMANTIC_ZOOM.strip)).toBe('compact');
    expect(nodeFormAt(0.34)).toBe('strip');
  });
});
