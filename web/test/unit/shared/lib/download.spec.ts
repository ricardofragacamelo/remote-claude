import { afterEach, describe, expect, it, vi } from 'vitest';

import { dispositionName, saveFile } from '@/shared/lib/download';

describe('a file handed to the browser — plans 16 and 18', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('saves by a link to the blob, and lets the address go', () => {
    vi.useFakeTimers();
    const revoke = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:x', revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    saveFile(new Blob(['x']), 'usage.csv');

    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a')).toBeNull();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });

  it('reads the name of a disposition, the encoded one first', () => {
    expect(dispositionName("attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.csv")).toBe('résumé.csv');
    expect(dispositionName('attachment; filename="plain.csv"; filename*=UTF-8\'\'%E0%A4%A')).toBe(
      'plain.csv',
    );
    expect(dispositionName('attachment')).toBeNull();
    expect(dispositionName(null)).toBeNull();
  });
});
