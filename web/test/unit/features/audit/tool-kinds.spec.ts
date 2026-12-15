import { describe, expect, it } from 'vitest';
import { CircleHelp, MessageSquareText, Plug, SquareTerminal } from 'lucide-react';

import { kindIcon, subjectAtAGlance } from '@/features/audit/lib/tool-kinds';
import { translator } from '../../../support/render';

const tr = translator('en');
const t = tr as never;

/** The tool by its kind — plan 14, B-16, S-72…S-75. */
describe('the tool of an invocation, by its kind', () => {
  it('every kind has its icon and its subject at a glance — S-72', () => {
    expect(kindIcon('shell')).toBe(SquareTerminal);
    expect(subjectAtAGlance('shell', { command: 'pnpm test' }, {}, t)).toBe('pnpm test');
    expect(subjectAtAGlance('file.edit', { paths: ['/a.ts'] }, {}, t)).toBe('/a.ts');
    expect(subjectAtAGlance('file.edit', { paths: ['/a.ts', '/b.ts', '/c.ts'] }, {}, t)).toBe(
      tr('audit.tool.morePaths', { path: '/a.ts', count: 2 }),
    );
    expect(subjectAtAGlance('search', { pattern: 'TODO' }, {}, t)).toBe('TODO');
    expect(subjectAtAGlance('web.fetch', { url: 'https://x.dev' }, {}, t)).toBe('https://x.dev');
    expect(subjectAtAGlance('web.search', { query: 'pg_trgm' }, {}, t)).toBe('pg_trgm');
    expect(subjectAtAGlance('agent', { description: 'review' }, {}, t)).toBe('review');
  });

  it('an MCP tool reads "tool, from the server", never split from its name — S-73', () => {
    expect(kindIcon('mcp')).toBe(Plug);
    expect(kindIcon('answer')).toBe(MessageSquareText);
    expect(subjectAtAGlance('mcp', { server: 'github', tool: 'create_issue' }, {}, t)).toBe(
      tr('audit.tool.mcp', { tool: 'create_issue', server: 'github' }),
    );
  });

  it('an unknown kind is the generic icon — S-74', () => {
    expect(kindIcon('teleport')).toBe(CircleHelp);
    expect(kindIcon(null)).toBe(CircleHelp);
  });

  it('a partial or empty subject shows the input summarised as JSON, never read field by field — S-75', () => {
    expect(subjectAtAGlance('mcp', { tool: 'x' }, { a: 1 }, t)).toBe('{"a":1}');
    expect(subjectAtAGlance('other', {}, { long: 'y'.repeat(300) }, t)).toMatch(/…$/);
    expect(subjectAtAGlance('file.edit', {}, { a: 1 }, t)).toBe('{"a":1}');
    expect(subjectAtAGlance('shell.output', { command: 'tail -f' }, {}, t)).toBe('tail -f');
    for (const kind of ['shell', 'shell.output', 'search', 'web.fetch', 'web.search', 'agent']) {
      expect(subjectAtAGlance(kind, {}, { b: 2 }, t)).toBe('{"b":2}');
    }
  });
});
