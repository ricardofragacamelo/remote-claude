import { describe, expect, it } from 'vitest';

import { YazlRunArchiveWriter } from '@adapter/outbound/workflow/yazl.run-archive-writer';

async function* failing(): AsyncIterable<Uint8Array> {
  yield new Uint8Array([1]);
  throw new Error('gone mid-way');
}

describe('the archive of an export — plan 33, B-07', () => {
  it('is cut with the error of an entry that fails', async () => {
    const written = new YazlRunArchiveWriter().write(
      [{ name: 'logs/a.log', compress: true, content: failing }],
      new Date('2026-12-08T00:00:00.000Z'),
    );

    await expect(
      (async () => {
        for await (const chunk of written) {
          expect(chunk).toBeInstanceOf(Uint8Array);
        }
      })(),
    ).rejects.toThrow('gone mid-way');
  });
});
