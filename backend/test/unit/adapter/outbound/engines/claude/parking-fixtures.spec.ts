import { describe, expect, it } from 'vitest';

import {
  historicalEvents,
  SdkMessageMapper,
} from '@adapter/outbound/engines/claude/sdk-message.mapper';
import { asRecords } from '../../../../../support/builders/session.builder';
import { loadFixture } from '../../../../../fakes/agent-sdk/fixture';
import { recordedHistory } from '../../../../../fakes/agent-sdk/scripted-transcripts';

/** What the parking recordings keep beside the stream (plan 34, F0 · B-01). */
interface Parking {
  readonly tool: string;
  readonly control: boolean;
  readonly parkedInput: unknown;
  readonly resumePrompt: string | null;
  readonly fileWritten: string | null;
  readonly parkedMessages: number;
  readonly parkedCost: unknown;
  readonly resumedCost: { readonly totalCostUsd: number } | null;
}

function parkingOf(name: string): Parking {
  return (loadFixture(name) as unknown as { parking: Parking }).parking;
}

/** The tool cards and the texts the panel shows when the conversation is read back. */
function readBack(name: string): { cards: Record<string, unknown>[]; texts: string[] } {
  const mapper = new SdkMessageMapper('/workspace');
  const events = asRecords(
    recordedHistory(name).flatMap((message) => historicalEvents(message, mapper)),
  );
  return {
    cards: events.filter((event) => event.type === 'tool.completed').map((event) => event.payload),
    texts: events
      .filter((event) => event.type === 'message.completed')
      .flatMap((event) => event.payload['content'] as { type: string; text?: string }[])
      .filter((block) => block.type === 'text')
      .map((block) => String(block.text)),
  };
}

const PARKED = ['park-question', 'park-plan', 'park-permission'] as const;

/**
 * The parking spike, as the fake replays it — plan 34, S-01…S-04. The fixtures are captures of the
 * real agent (discovery 01 §16); these assertions are what the long wait of the F5 is built on.
 */
describe('the parking recordings of plan 34', () => {
  it.each(PARKED)(
    '%s: the parked call reads back as failed, and the conversation goes on from the answer — S-01, S-03',
    (name) => {
      const parking = parkingOf(name);
      const { cards, texts } = readBack(name);

      expect(parking.control).toBe(false);
      expect(parking.parkedCost).toBeNull();
      // Exactly one card failed — the parked call; the plan run also read and ran before it.
      const failed = cards.filter((card) => card['status'] === 'failed');
      expect(failed).toHaveLength(1);
      expect(String(failed[0]?.['summary'])).toContain("doesn't want to proceed");
      expect(texts).toContain('[Request interrupted by user for tool use]');
      expect(texts).toContain('No response requested.');
      expect(texts).toContain(parking.resumePrompt);
      expect(texts.at(-1)).toBe('done');
      expect(cards.at(-1)?.['status']).toBe('succeeded');
      expect(parking.fileWritten).not.toBeNull();
    },
  );

  it('the parked consultation is aborted, and the resumed one starts from a new stream — S-02', () => {
    for (const name of PARKED) {
      const fixture = loadFixture(name);
      const consulted = fixture.canUseTool as readonly { toolName: string; signalAborted?: true }[];

      expect(consulted[0]).toMatchObject({ toolName: parkingOf(name).tool, signalAborted: true });
      expect(consulted.slice(1).every((entry) => entry.signalAborted === undefined)).toBe(true);
      // Two runs: the parked one never reached a result, the resumed one did.
      const results = fixture.messages.filter((message) => message.type === 'result');
      expect(results).toHaveLength(1);
      expect(fixture.messages.indexOf(results[0]!)).toBeGreaterThanOrEqual(
        parkingOf(name).parkedMessages,
      );
    }
  });

  it('an approved write comes back with the very same input, and asks again — S-02', () => {
    const consulted = loadFixture('park-permission').canUseTool;

    expect(consulted.map((entry) => entry.toolName)).toEqual(['Write', 'Write']);
    expect(consulted[1]?.input).toEqual(consulted[0]?.input);
    expect(parkingOf('park-permission').fileWritten).toBe('parked and resumed');
  });

  it('an approved plan is carried out once resumed out of plan mode — S-02', () => {
    const consulted = loadFixture('park-plan').canUseTool.map((entry) => entry.toolName);

    expect(consulted[0]).toBe('ExitPlanMode');
    expect(consulted).toContain('Write');
    expect(parkingOf('park-plan').fileWritten).toMatch(/\S/);
  });

  it('the answered question shapes what the agent wrote — S-01', () => {
    expect(parkingOf('park-question').fileWritten).toMatch(/^# Usage/);
  });

  it('the live control answers once, writes, and has nothing to resume — the comparison', () => {
    const parking = parkingOf('park-control');
    const { cards } = readBack('park-control');

    expect(parking.control).toBe(true);
    expect(parking.resumePrompt).toBeNull();
    expect(parking.resumedCost).toBeNull();
    expect(cards.map((card) => card['status'])).toEqual(['succeeded']);
    // Resuming costs about what the same turn costs live: the prefix comes back from the cache.
    const resumed = parkingOf('park-permission').resumedCost?.totalCostUsd ?? 0;
    const live = (parking.parkedCost as { totalCostUsd: number }).totalCostUsd;
    expect(resumed).toBeLessThan(live * 2);
  });
});
