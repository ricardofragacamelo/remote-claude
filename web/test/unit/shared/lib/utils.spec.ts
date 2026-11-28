import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { cn } from '@/shared/lib/utils';
import { newTraceId } from '@/shared/lib/trace';

const CSS = fs.readFileSync(
  path.resolve(import.meta.dirname, '../../../../src/styles/globals.css'),
  'utf8',
);

describe('cn', () => {
  it('joins class names', () => {
    expect(cn('a', 'b')).toBe('a b');
  });

  it.each([
    ['a condition that is false', false],
    ['undefined', undefined],
    ['null', null],
  ])('drops %s', (_case, value) => {
    expect(cn('a', value)).toBe('a');
  });

  it('resolves a Tailwind conflict in favour of the last one, which is what a reader expects', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
  });
});

/** The names one prefix of the scale's `@theme` block declares — `--text-ui-sm:` is `ui-sm`. */
function scaleTokens(prefix: string): string[] {
  const start = CSS.indexOf('@theme {');
  const body = CSS.slice(start, CSS.indexOf('}', start));

  return [...body.matchAll(new RegExp(`^\\s*--${prefix}-([a-z0-9-]+?):`, 'gm'))]
    .map((match) => String(match[1]))
    .filter((name) => !name.includes('--'));
}

/** The font families of the scale — `--font-ui`, not `--font-weight-ui`. */
const FAMILIES = scaleTokens('font').filter((name) => !name.startsWith('weight-'));

describe('cn over the scale of globals.css', () => {
  it('keeps a size of the scale next to a color — the tabs of the workbench lost theirs', () => {
    expect(cn('text-ui-sm text-muted-foreground', 'data-[state=active]:text-foreground')).toBe(
      'text-ui-sm text-muted-foreground data-[state=active]:text-foreground',
    );
    expect(cn('text-ui-xs', 'text-destructive')).toBe('text-ui-xs text-destructive');
  });

  it('resolves two sizes of the scale in favour of the last one', () => {
    expect(cn('text-ui-sm', 'text-ui')).toBe('text-ui');
  });

  it('keeps a weight of the scale beside a family of it, and lets a later weight win', () => {
    expect(cn('font-ui-strong', 'font-code')).toBe('font-ui-strong font-code');
    expect(cn('font-ui-strong', 'font-bold')).toBe('font-bold');
  });

  it('resolves a spacing of the scale like any other, per breakpoint', () => {
    expect(cn('h-header', 'h-4')).toBe('h-4');
    expect(cn('min-h-touch', 'md:min-h-0')).toBe('min-h-touch md:min-h-0');
  });

  it.each(scaleTokens('text'))('knows the size text-%s', (name) => {
    expect(cn(`text-${name}`, 'text-[1px]')).toBe('text-[1px]');
  });

  it.each(scaleTokens('spacing'))('knows the spacing %s', (name) => {
    expect(cn(`h-${name}`, 'h-[1px]')).toBe('h-[1px]');
  });

  it.each(FAMILIES)('knows the family font-%s', (name) => {
    expect(cn(`font-${name}`, 'font-mono')).toBe('font-mono');
  });

  // Tailwind reads `font-ui` as the family: `--font-*` is looked up before `--font-weight-*`.
  it.each(scaleTokens('font-weight').filter((name) => !FAMILIES.includes(name)))(
    'knows the weight font-%s',
    (name) => {
      expect(cn(`font-${name}`, 'font-[300]')).toBe('font-[300]');
    },
  );

  it('reads the scale it guards — an empty list would pass anything', () => {
    expect(scaleTokens('text')).toEqual(['ui', 'ui-sm', 'ui-xs', 'code']);
    expect(FAMILIES).toEqual(['ui', 'code']);
    expect(scaleTokens('font-weight')).toEqual(['ui', 'ui-strong']);
  });
});

describe('newTraceId', () => {
  it('produces a distinct trace every time', () => {
    expect(newTraceId()).not.toBe(newTraceId());
  });

  it('produces a UUID, which is what the backend echoes back', () => {
    expect(newTraceId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
});
