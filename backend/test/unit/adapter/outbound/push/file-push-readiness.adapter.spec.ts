import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { CredentialFilePushReadiness } from '@adapter/outbound/push/file-push-readiness.adapter';
import type { AppConfig } from '@infra/config/environment';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/** A credentials file with `contents`, in a directory of its own — or the path of none. */
function credentials(contents: string | null): string {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'rc-push-ready-')), 'credentials.json');
  if (contents !== null) {
    writeFileSync(file, contents, 'utf8');
  }
  return file;
}

const readiness = (file: string, logger = new RecordingLogger()) =>
  new CredentialFilePushReadiness({ push: { credentialsFile: file } } as AppConfig, logger.logger);

/** Whether a push can go out at all — plan 17, D-05, S-24. */
describe('CredentialFilePushReadiness', () => {
  it('says configured when the credential file is there and reads', async () => {
    const file = credentials(
      JSON.stringify({
        client_email: 'push@service.invalid',
        private_key: 'not-a-real-signing-key',
        token_uri: 'https://exchange.invalid/token',
      }),
    );

    expect(await readiness(file).isConfigured()).toBe(true);
  });

  // S-24: a missing credential is an answer, not an error — the server goes on.
  it.each([
    ['missing', null],
    ['not JSON', 'not json'],
    ['missing a field', JSON.stringify({ client_email: 'x' })],
  ])(
    'says not configured when the file is %s, and logs why at debug — S-24',
    async (_, contents) => {
      const logger = new RecordingLogger();

      expect(await readiness(credentials(contents), logger).isConfigured()).toBe(false);
      expect(logger.withOp('push.readiness').map((line) => line['level'])).toEqual([
        'debug',
        'debug',
      ]);
    },
  );

  it('never logs the contents of the file', async () => {
    const logger = new RecordingLogger();
    const file = credentials(JSON.stringify({ private_key: 'secret-marker-9f2c' }));

    await readiness(file, logger).isConfigured();

    expect(JSON.stringify(logger.lines)).not.toContain('secret-marker-9f2c');
  });
});
