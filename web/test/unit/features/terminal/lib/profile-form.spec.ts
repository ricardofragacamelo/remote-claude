import { describe, expect, it } from 'vitest';

import {
  argsOf,
  inputOf,
  localErrors,
  rowsOf,
  serverErrors,
} from '@/features/terminal/lib/profile-form';

describe('the form of the shell profiles — plan 12, B-21', () => {
  it('says locally what a name, a path and a default break', () => {
    expect(
      localErrors(
        [
          { name: '', path: '', args: '' },
          { name: 'bash', path: 'bin/x', args: '' },
          { name: 'dev', path: '/bin/x', args: '-l' },
          { name: 'dev', path: '/bin/y', args: '' },
        ],
        ['bash'],
        'nope',
      ),
    ).toEqual({
      'custom[0].name': 'required',
      'custom[0].path': 'required',
      'custom[1].name': 'duplicate',
      'custom[1].path': 'notAbsolute',
      'custom[3].name': 'duplicate',
      defaultProfile: 'unknown',
    });
    expect(localErrors([{ name: 'dev', path: '/bin/x', args: '' }], ['bash'], 'dev')).toEqual({});
  });

  it('reads the server refusal by field — an argument is its profile’s arguments', () => {
    expect(
      serverErrors([
        { field: 'custom[0].path', rule: 'notExecutable' },
        { field: 'custom[1].args[2]', rule: 'tooLong' },
      ]),
    ).toEqual({ 'custom[0].path': 'notExecutable', 'custom[1].args': 'tooLong' });
  });

  it('builds the body and the rows', () => {
    expect(argsOf('  -l   -i ')).toEqual(['-l', '-i']);
    expect(inputOf([{ name: ' dev ', path: ' /bin/x ', args: '-l' }], 'dev', false)).toEqual({
      custom: [{ name: 'dev', path: '/bin/x', args: ['-l'] }],
      defaultProfile: 'dev',
      shellIntegration: false,
    });
    expect(
      rowsOf([
        { name: 'bash', path: '/bin/bash', args: [], source: 'account' },
        { name: 'dev', path: '/bin/x', args: ['-l', '-i'], source: 'custom' },
      ]),
    ).toEqual([{ name: 'dev', path: '/bin/x', args: '-l -i' }]);
  });
});
