import { describe, expect, it } from 'vitest';

import {
  hasToolResult,
  toolOutputText,
} from '@/features/session/components/conversation/ToolOutputView';
import type { ToolExecution } from '@/features/session';

const MARKER = '… cut here …';

describe('toolOutputText — what a tool said, as the conversation and the Output tab show it', () => {
  it('is the end tool.completed carried until the whole output arrives', () => {
    expect(toolOutputText('…the last lines', null, MARKER)).toBe('…the last lines');
    expect(toolOutputText(null, null, MARKER)).toBeNull();
  });

  it('is the whole output once it arrived, whatever the end said', () => {
    const whole = {
      text: 'total 68\nAGENTS.md\nCLAUDE.md',
      truncated: false,
      bytes: 29,
      cutAt: null,
    };

    expect(toolOutputText('…CLAUDE.md', whole, MARKER)).toBe('total 68\nAGENTS.md\nCLAUDE.md');
  });

  it('marks where the server cut it, between the start and the end it sent', () => {
    const cut = { text: 'startend', truncated: true, bytes: 9_000_000, cutAt: 5 };

    expect(toolOutputText(null, cut, MARKER)).toBe(`start\n${MARKER}\nend`);
  });

  it('marks a cut at the very start or the very end as well — the fronteiras', () => {
    expect(toolOutputText(null, { text: 'abc', truncated: true, bytes: 9, cutAt: 0 }, MARKER)).toBe(
      `\n${MARKER}\nabc`,
    );
    expect(toolOutputText(null, { text: 'abc', truncated: true, bytes: 9, cutAt: 3 }, MARKER)).toBe(
      `abc\n${MARKER}\n`,
    );
  });
});

/** A tool, as far as whether its output can be read depends on it. */
function aTool(
  status: ToolExecution['status'],
  parentToolUseId: string | null = null,
): ToolExecution {
  return { status, parentToolUseId } as ToolExecution;
}

describe('hasToolResult — whether the whole output can be asked for', () => {
  it.each([
    ['a tool that succeeded', aTool('succeeded'), true],
    ['a tool that failed — its output says why', aTool('failed'), true],
    ['a tool still running — no result yet (S-116)', aTool('running'), false],
    ['a refused tool — only the refusal', aTool('denied'), false],
    [
      'a tool of a subagent — the route reads the main chain only (S-28)',
      aTool('succeeded', 'p1'),
      false,
    ],
  ])('%s → %s', (_case, tool, expected) => {
    expect(hasToolResult(tool)).toBe(expected);
  });
});
