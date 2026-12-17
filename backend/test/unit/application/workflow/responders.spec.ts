import { describe, expect, it } from 'vitest';

import { Responders } from '@application/workflow';

describe('the responders alive in this installation — plan 35, B-14', () => {
  it('holds places up to a fixed ceiling — S-77', () => {
    const responders = new Responders(1);

    expect(responders.max).toBe(1);
    expect(responders.reserve()).toBe(true);
    expect(responders.reserve()).toBe(false);
  });

  it('reads the ceiling in force on every reservation, closing nobody — ADR-033, S-65', () => {
    let ceiling = 2;
    const responders = new Responders(() => ceiling);
    responders.reserve();
    responders.opened('session-1', 'request-1');
    responders.reserve();

    ceiling = 1;

    expect(responders.max).toBe(1);
    expect(responders.reserve()).toBe(false);
    expect(responders.isResponder('session-1')).toBe(true);

    ceiling = 3;

    expect(responders.reserve()).toBe(true);
  });
});
