import { describe, expect, it } from 'vitest';

import {
  listTerminalsSchema,
  saveTerminalProfilesSchema,
} from '@adapter/inbound/http/terminal/terminal.dto';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { ZodPipe } from '@shared/validation/zod.pipe';

describe('listTerminalsSchema — GET /terminals', () => {
  it('accepts an absolute folder', () => {
    expect(new ZodPipe(listTerminalsSchema).transform({ folder: '/srv/projects/app' })).toEqual({
      folder: '/srv/projects/app',
    });
  });

  it('refuses a relative folder', () => {
    expect(() => new ZodPipe(listTerminalsSchema).transform({ folder: 'app' })).toThrow(
      InputValidationError,
    );
  });

  it('refuses a missing folder', () => {
    expect(() => new ZodPipe(listTerminalsSchema).transform({})).toThrow(InputValidationError);
  });
});

describe('saveTerminalProfilesSchema — PUT /terminals/profiles', () => {
  const pipe = new ZodPipe(saveTerminalProfilesSchema);
  const valid = {
    custom: [{ name: 'nu', path: '/opt/nu', args: ['-l'] }],
    defaultProfile: null,
    shellIntegration: true,
  };

  it('accepts the three fields', () => {
    expect(pipe.transform(valid)).toEqual(valid);
  });

  it('refuses environment variables on a profile — D-13', () => {
    expect(() =>
      pipe.transform({ ...valid, custom: [{ ...valid.custom[0], env: { RC_X: '1' } }] }),
    ).toThrow(InputValidationError);
  });

  it('refuses a field it does not know, and a missing one', () => {
    expect(() => pipe.transform({ ...valid, extra: 1 })).toThrow(InputValidationError);
    expect(() => pipe.transform({ custom: [], defaultProfile: null })).toThrow(
      InputValidationError,
    );
  });
});
