import { describe, expect, it } from 'vitest';

import { THEME_TOKENS, themeFromTokens } from '@/features/terminal/lib/terminal-theme';

describe('the colours of the terminal — plan 12, S-133', () => {
  it('reads every colour from a token of the theme', () => {
    const theme = themeFromTokens((token) => `value-of${token}`);

    expect(theme.background).toBe('value-of--background');
    expect(theme.red).toBe('value-of--destructive');
    expect(Object.keys(theme)).toEqual(Object.keys(THEME_TOKENS));
  });

  it('reads the page by default', () => {
    document.documentElement.style.setProperty('--background', ' #fff ');

    expect(themeFromTokens().background).toBe('#fff');
    document.documentElement.style.removeProperty('--background');
  });
});
