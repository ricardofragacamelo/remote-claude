import type { Entry, ZipFile } from 'yauzl';

/**
 * Every entry of [zip], one at a time — the next asked only once [read] settled the last — and
 * what [read] made of each, in order. A failure of the zip itself is [failed]; one of [read] is its
 * own. The archives of workflows (plan 32) and of runs (plan 33) read this way.
 */
export function eachEntry<T>(
  zip: ZipFile,
  read: (entry: Entry) => Promise<T>,
  failed: (error: Error) => Error,
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const done: T[] = [];
    zip.on('error', (error: Error) => {
      reject(failed(error));
    });
    zip.on('end', () => {
      resolve(done);
    });
    zip.on('entry', (entry: Entry) => {
      read(entry)
        .then((one) => {
          done.push(one);
          zip.readEntry();
        })
        .catch(reject);
    });
    zip.readEntry();
  });
}
