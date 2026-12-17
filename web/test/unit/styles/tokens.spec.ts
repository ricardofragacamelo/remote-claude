import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = fs.readFileSync(
  path.resolve(import.meta.dirname, '../../../src/styles/globals.css'),
  'utf8',
);

/** The custom properties declared inside the first block that opens with `selector {`. */
function declaredIn(css: string, selector: string): Set<string> {
  const start = css.indexOf(`${selector} {`);

  if (start === -1) {
    return new Set();
  }

  const body = css.slice(start, css.indexOf('}', start));
  return new Set([...body.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => String(match[1])));
}

/** The variables a block reads with `var(--…)`. */
function readIn(css: string, selector: string): Set<string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  return new Set([...body.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((match) => String(match[1])));
}

/** Every variable declared in one theme and not in the other — what the test fails on. */
function unpaired(css: string): string[] {
  const light = declaredIn(css, ':root');
  const dark = declaredIn(css, '.dark');

  return [
    ...[...light].filter((name) => !dark.has(name)).map((name) => `${name} only in light`),
    ...[...dark].filter((name) => !light.has(name)).map((name) => `${name} only in dark`),
  ];
}

describe('the theme tokens — plan 06, S-88', () => {
  it('define every variable in the light theme and in the dark one', () => {
    expect(declaredIn(CSS, ':root').size).toBeGreaterThan(10);
    expect(unpaired(CSS)).toEqual([]);
  });

  it('give every colour the utilities read a value in both themes', () => {
    const light = declaredIn(CSS, ':root');

    const missing = [...readIn(CSS, '@theme inline')].filter((name) => !light.has(name));

    expect(missing).toEqual([]);
  });

  it('would fail a variable that exists only under .dark — the check itself', () => {
    const broken = ':root { --a: 1; }\n.dark { --a: 2; --b: 3; }';

    expect(unpaired(broken)).toEqual(['--b only in dark']);
  });

  it('would fail a variable the dark theme forgot', () => {
    const broken = ':root { --a: 1; --b: 2; }\n.dark { --a: 2; }';

    expect(unpaired(broken)).toEqual(['--b only in light']);
  });
});

describe('the densities — plan 06, D-32', () => {
  it('changes only tokens of the scale, each of which exists in the default density', () => {
    const scale = declaredIn(CSS, '@theme');
    const comfortable = declaredIn(CSS, ":root[data-density='comfortable']");

    expect(comfortable.size).toBeGreaterThan(0);
    expect([...comfortable].filter((name) => !scale.has(name))).toEqual([]);
  });

  it('never changes the touch target, the same in both densities', () => {
    expect(declaredIn(CSS, ":root[data-density='comfortable']").has('--spacing-touch')).toBe(false);
  });
});

/** The value of [name] in the block that opens with `selector {`, as `[L, C, H]` of an `oklch()`. */
function oklchOf(css: string, selector: string, name: string): [number, number, number] {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  const found = new RegExp(`${name}:\\s*oklch\\(([\\d.]+)% ([\\d.]+) ([\\d.]+)\\)`).exec(body);
  if (found === null) {
    throw new Error(`${name} is not an oklch() in ${selector}`);
  }
  return [Number(found[1]) / 100, Number(found[2]), Number(found[3])];
}

/** OKLCH → OKLab. */
function lab([l, c, h]: [number, number, number]): [number, number, number] {
  const angle = (h * Math.PI) / 180;
  return [l, c * Math.cos(angle), c * Math.sin(angle)];
}

/** OKLab → linear sRGB, clamped to the gamut. */
function linear([l, a, b]: [number, number, number]): [number, number, number] {
  const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return [
    clamp(4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1),
    clamp(-1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1),
    clamp(-0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1),
  ];
}

/** The relative luminance of WCAG, from linear sRGB. */
function luminance(oklab: [number, number, number]): number {
  const [r, g, b] = linear(oklab);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: [number, number, number], other: [number, number, number]): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}

/** [share] of [color] over [base], mixed in OKLab — what `color-mix(in oklab, …)` draws. */
function mix(
  color: [number, number, number],
  base: [number, number, number],
  share: number,
): [number, number, number] {
  return [0, 1, 2].map((index) => color[index]! * share + base[index]! * (1 - share)) as [
    number,
    number,
    number,
  ];
}

const FLOW = ['agent', 'human', 'control', 'notify', 'end', 'fail'] as const;

describe('the colours of the steps of a workflow — plan 39, B-04', () => {
  for (const theme of [':root', '.dark'] as const) {
    it(`stand at 3:1 over the card and the background in ${theme} — S-11`, () => {
      for (const name of FLOW) {
        const color = lab(oklchOf(CSS, theme, `--flow-${name}`));
        for (const ground of ['--card', '--background']) {
          const against = lab(oklchOf(CSS, theme, ground));
          expect(contrast(color, against), `${name} on ${ground}`).toBeGreaterThanOrEqual(3);
        }
      }
    });

    it(`keep the text of a node readable on its tinted tile in ${theme} — S-11`, () => {
      const card = lab(oklchOf(CSS, theme, '--card'));
      const text = lab(oklchOf(CSS, theme, '--card-foreground'));
      for (const name of FLOW) {
        const tile = mix(lab(oklchOf(CSS, theme, `--flow-${name}`)), card, 0.15);
        expect(contrast(text, tile), name).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('would fail a colour as light as the card — the check itself', () => {
    const card = lab([1, 0, 0]);
    expect(contrast(lab([0.97, 0.02, 265]), card)).toBeLessThan(3);
  });
});

describe('the marks of a comparison on the drawing — plan 41, B-08', () => {
  for (const theme of [':root', '.dark'] as const) {
    it(`keep their word readable on a node in ${theme} — S-52`, () => {
      for (const name of ['success', 'destructive', 'warning']) {
        const mark = lab(oklchOf(CSS, theme, `--${name}`));
        for (const ground of ['--card', '--background']) {
          const against = lab(oklchOf(CSS, theme, ground));
          expect(contrast(mark, against), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }
});
