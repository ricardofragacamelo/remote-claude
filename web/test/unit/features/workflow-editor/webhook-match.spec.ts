import { describe, expect, it } from 'vitest';

import { startOf, webhookOf } from '@/features/workflow-editor/lib/webhook-match';

const CI = { label: 'CI', origin: 'https://ci.example.com', pathPrefix: '/hooks/' };
const LOCAL = { label: 'Local', origin: 'http://127.0.0.1:9000', pathPrefix: '/' };

describe('which webhook an address is inside — plan 37, B-16, D-26', () => {
  it('matches the origin exactly and the path under the prefix', () => {
    expect(webhookOf('https://ci.example.com/hooks/build', [CI, LOCAL])).toBe(CI);
    expect(webhookOf('  HTTPS://CI.example.com/hooks/x?y=1  ', [CI])).toBe(CI);
    expect(webhookOf('http://127.0.0.1:9000', [CI, LOCAL])).toBe(LOCAL);
    expect(webhookOf('http://127.0.0.1:9000?x', [LOCAL])).toBe(LOCAL);
  });

  it('is none for another origin, another path, or text that is no address yet', () => {
    expect(webhookOf('https://ci.example.com/other', [CI])).toBeNull();
    expect(webhookOf('https://ci.example.com:8443/hooks/', [CI])).toBeNull();
    expect(webhookOf('ftp://ci.example.com/hooks/', [CI])).toBeNull();
    expect(webhookOf('ci.example.com/hooks', [CI])).toBeNull();
    expect(webhookOf('https://ci.example.com/hooks/', [])).toBeNull();
  });

  it('starts an address with the origin and the prefix', () => {
    expect(startOf(CI)).toBe('https://ci.example.com/hooks/');
  });
});
