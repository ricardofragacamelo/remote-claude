import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { TextDiff } from '@/features/editor';
import { setEngineLoader } from '@/features/editor/lib/engine-loader';
import { createPlainEngine } from '@/features/editor/lib/plain-engine';
import type { Locale } from '@/shared/i18n';
import { render, translator } from '../../../support/render';

const t = translator('en');
const ACTIVE = 'name: review\non: manual\n';
const LATEST = 'name: review\non: schedule\n';

/** Two versions of a workflow, side by side, as a review of it shows them — plan 32, D-32. */
function diff(modified = LATEST, locale: Locale = 'en') {
  const props = {
    original: ACTIVE,
    language: 'yaml',
    originalLabel: 'Version 1',
    modifiedLabel: 'Version 2',
  };
  const view = render(<TextDiff {...props} modified={modified} />, locale);
  return {
    ...view,
    change: (next: string) => {
      view.rerender(<TextDiff {...props} modified={next} />);
    },
  };
}

/** A side of the diff, by its label. */
function side(label: string): Promise<HTMLElement> {
  return screen.findByRole('textbox', { name: label });
}

describe('the diff of two texts a feature holds — plan 32, D-32', () => {
  it('shows both texts side by side, named and read only', async () => {
    const view = diff();

    const before = await side('Version 1');
    const after = await side('Version 2');
    expect(before).toHaveValue(ACTIVE);
    expect(after).toHaveValue(LATEST);
    expect(before).toHaveAttribute('readonly');
    expect(after).toHaveAttribute('readonly');
    expect(await axe(view.container)).toHaveNoViolations();
  });

  it('draws again when a text changes', async () => {
    const view = diff();
    await side('Version 2');

    view.change('name: review\non: push\n');

    expect(await side('Version 2')).toHaveValue('name: review\non: push\n');
  });

  it('holds its place while the editor loads', () => {
    setEngineLoader('monaco', () => new Promise(() => undefined));
    diff();

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says the editor did not load, and tries again', async () => {
    const user = userEvent.setup();
    setEngineLoader(
      'monaco',
      vi
        .fn()
        .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
        .mockResolvedValue(createPlainEngine()),
    );
    diff();

    expect(await screen.findByRole('alert')).toHaveTextContent(t('editor.load.failed'));
    await user.click(screen.getByRole('button', { name: t('common.action.retry') }));

    expect(await side('Version 1')).toHaveValue(ACTIVE);
  });

  it('says so in Portuguese', async () => {
    const pt = translator('pt-BR');
    setEngineLoader('monaco', () => Promise.reject(new TypeError('offline')));
    diff(LATEST, 'pt-BR');

    expect(await screen.findByRole('alert')).toHaveTextContent(pt('editor.load.failed'));
    expect(screen.getByRole('button', { name: pt('common.action.retry') })).toBeInTheDocument();
  });
});
