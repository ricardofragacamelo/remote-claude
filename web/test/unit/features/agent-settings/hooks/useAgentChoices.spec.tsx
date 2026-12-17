import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

import { useAgentChoices } from '@/features/agent-settings';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { DEFAULTS, MODELS } from '../../../../support/claude-settings';
import { providers } from '../../../../support/render';

const EFFECTIVE = {
  ...DEFAULTS,
  effective: {
    ...DEFAULTS.effective,
    model: { value: 'sonnet', from: 'user' },
    effort: { value: 'high', from: 'folder', folder: '/srv/app' },
  },
};

const failure = () => new AppError('INTERNAL', 'error.internal', 'trace-1');

/** The backend: the models and the defaults of each engine, or a failure for either. */
function backend({ models = true, defaults = true } = {}) {
  return vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path.endsWith('/models')) {
      return models ? Promise.resolve({ models: MODELS }) : Promise.reject(failure());
    }
    if (path.endsWith('/defaults')) {
      return defaults ? Promise.resolve(EFFECTIVE) : Promise.reject(failure());
    }
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('what a form chooses a model and an effort among — plan 42, useAgentChoices', () => {
  it('asks nothing while the engine is not known, and says nothing is loading', () => {
    const get = backend();
    for (const engine of [null, '']) {
      const { result } = renderHook(() => useAgentChoices(engine), { wrapper: providers() });
      expect(result.current).toEqual({
        models: [],
        defaultModel: null,
        defaultEffort: null,
        isLoading: false,
        failed: false,
      });
    }
    expect(get).not.toHaveBeenCalled();
  });

  it('reads the models and the defaults of the engine, with where each default comes from', async () => {
    const get = backend();
    const { result } = renderHook(() => useAgentChoices('claude'), { wrapper: providers() });
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.models.map((model) => model.value)).toEqual(['sonnet', 'haiku']);
    expect(result.current.defaultModel).toEqual({ value: 'sonnet', from: 'user' });
    expect(result.current.defaultEffort).toEqual({
      value: 'high',
      from: 'folder',
      folder: '/srv/app',
    });
    expect(result.current.failed).toBe(false);
    expect(get).toHaveBeenCalledWith('/engines/claude/models');
    expect(get).toHaveBeenCalledWith('/engines/claude/defaults');
  });

  it('says the models failed, so the form takes a name as written', async () => {
    backend({ models: false });
    const { result } = renderHook(() => useAgentChoices('claude'), { wrapper: providers() });
    await waitFor(() => {
      expect(result.current.failed).toBe(true);
    });
    expect(result.current.models).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  it('keeps the models when only the defaults fail — no default named, nothing failed', async () => {
    backend({ defaults: false });
    const { result } = renderHook(() => useAgentChoices('claude'), { wrapper: providers() });
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.models).toHaveLength(2);
    expect(result.current.defaultModel).toBeNull();
    expect(result.current.defaultEffort).toBeNull();
    expect(result.current.failed).toBe(false);
  });

  it('starts asking once the engine becomes known', async () => {
    const get = backend();
    const { result, rerender } = renderHook(
      ({ engine }: { engine: string | null }) => useAgentChoices(engine),
      { wrapper: providers(), initialProps: { engine: null as string | null } },
    );
    expect(get).not.toHaveBeenCalled();
    rerender({ engine: 'claude' });
    await waitFor(() => {
      expect(result.current.models).toHaveLength(2);
    });
  });
});
