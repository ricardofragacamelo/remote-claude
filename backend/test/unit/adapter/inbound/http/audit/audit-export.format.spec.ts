import { describe, expect, it } from 'vitest';

import { csvCell, csvHeader } from '@adapter/inbound/http/audit/audit-export.format';

/** The cells of the CSV of an export — plan 14, B-31, S-130. */
describe('the CSV of an export', () => {
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx'])(
    'neutralises %j, which a spreadsheet would run as a formula — S-130',
    (value) => {
      expect(csvCell(value).replace(/^"/, '').startsWith("'")).toBe(true);
    },
  );

  it('quotes what holds a comma, a quote or a line break, doubling the quotes', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('writes a number as it is, and nothing as an empty cell', () => {
    expect(csvCell(42)).toBe('42');
    expect(csvCell(null)).toBe('');
    expect(csvCell('plain')).toBe('plain');
  });

  it('starts with its header line', () => {
    expect(csvHeader()).toBe(
      'at,id,sessionId,folder,kind,tool,decision,outcome,durationMs,exitCode,input\r\n',
    );
  });
});
