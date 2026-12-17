import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  initialDraft,
  useSettingDraft,
} from '@/features/installation-settings/hooks/useSettingDraft';
import type { Setting } from '@/features/installation-settings/types/installation-settings';
import { aSetting } from '../../../../support/installation-settings';

describe('what the field starts with', () => {
  it('is the stored value, else the one in force, else the code default, else empty', () => {
    expect(initialDraft(aSetting({ storedValue: '', effectiveValue: '5', codeDefault: '1' }))).toBe(
      '',
    );
    expect(initialDraft(aSetting({ effectiveValue: '5', codeDefault: '1' }))).toBe('5');
    expect(initialDraft(aSetting({ codeDefault: '1' }))).toBe('1');
    expect(initialDraft(aSetting())).toBe('');
  });
});

describe('the text in a field — S-95', () => {
  const first = aSetting({ storedValue: '5', revision: '3' });

  function draftOf(setting: Setting) {
    return renderHook(({ current }: { current: Setting }) => useSettingDraft(current), {
      initialProps: { current: setting },
    });
  }

  it('is not dirty untouched, and is once the person types something else', () => {
    const { result } = draftOf(first);
    expect(result.current).toMatchObject({ value: '5', dirty: false });

    act(() => {
      result.current.set('7');
    });
    expect(result.current).toMatchObject({ value: '7', dirty: true });
  });

  it('counts blanks around the same value as no change', () => {
    const { result } = draftOf(first);
    act(() => {
      result.current.set('  5 ');
    });
    expect(result.current.dirty).toBe(false);
  });

  it('follows the variable when it changes underneath and the person typed nothing', () => {
    const { result, rerender } = draftOf(first);

    rerender({ current: { ...first, storedValue: '9', revision: '4' } });

    expect(result.current).toMatchObject({ value: '9', dirty: false });
  });

  it('keeps what the person typed when the variable changes underneath', () => {
    const { result, rerender } = draftOf(first);
    act(() => {
      result.current.set('7');
    });

    rerender({ current: { ...first, storedValue: '9', revision: '4' } });

    expect(result.current).toMatchObject({ value: '7', dirty: true });
  });

  it('stops being dirty when the value underneath becomes what was typed', () => {
    const { result, rerender } = draftOf(first);
    act(() => {
      result.current.set('7');
    });

    rerender({ current: { ...first, storedValue: '7', revision: '4' } });

    expect(result.current).toMatchObject({ value: '7', dirty: false });
  });

  it('stays as it is when only the revision changes', () => {
    const { result, rerender } = draftOf(first);
    act(() => {
      result.current.set('7');
    });
    rerender({ current: { ...first, revision: '4' } });
    expect(result.current.value).toBe('7');
  });
});
