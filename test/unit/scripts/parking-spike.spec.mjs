import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PARK_SCENARIOS, recordParking } from '../../../scripts/lib/parking-spike.mjs';

// A parked run and its resumption are two replays of the fake: 2 s alone, 9 s inside gate 7, where
// the root scripts tests run beside the builds of the other workspaces (plan 38, progress, cycle 4).
vi.setConfig({ testTimeout: 30_000 });

/** @param {string} name */
const scenario = (name) => {
  const found = PARK_SCENARIOS.find((s) => s.name === name);
  if (found === undefined) {
    throw new Error(name);
  }
  return found;
};

const QUESTION_INPUT = {
  questions: [
    { question: 'Which section first?', options: [{ label: 'Usage' }, { label: 'License' }] },
  ],
};

/**
 * A fake of the SDK's `query()`: the first run asks about `tool` and, interrupted, ends without a
 * result; a run with `resume` asks again and finishes. Every run writes the transcript line the
 * recorder reads back.
 *
 * @param {{ tool: string, input: Record<string, unknown>, home: string, sessionId?: string | null, asks?: boolean, throws?: boolean, writes?: string }} script
 */
function fakeSdk(script) {
  /** @type {Record<string, unknown>[]} */
  const calls = [];

  /** @param {{ prompt: AsyncIterable<unknown>, options: Record<string, any> }} params */
  const query = ({ prompt, options }) => {
    calls.push(options);
    const signals = new AbortController();
    let interrupted = false;
    /** @type {() => void} */
    let wake = () => {};
    const woken = new Promise((resolve) => {
      wake = () => resolve(undefined);
    });

    async function* stream() {
      const input = prompt[Symbol.asyncIterator]();
      await input.next();
      if (script.throws === true) {
        throw new Error('the CLI went away');
      }
      const sessionId = script.sessionId === undefined ? 's-1' : script.sessionId;
      yield sessionId === null ? { type: 'system' } : { type: 'system', session_id: sessionId };
      if (script.asks !== false) {
        await options.hooks.PreToolUse[0].hooks[0]({ tool_name: script.tool }, 'toolu_1');
        const answer = options.canUseTool(script.tool, script.input, { signal: signals.signal });
        // A second consultation about the same tool, which the recorder simply allows.
        await options.canUseTool(script.tool, script.input, {
          signal: new AbortController().signal,
        });
        const settled = await Promise.race([answer, woken.then(() => 'interrupted')]);
        if (settled === 'interrupted' || interrupted) {
          await answer;
          writeTranscript(options.cwd, sessionId);
          return;
        }
        await options.hooks.PostToolUse[0].hooks[0](
          { tool_name: script.tool, is_interrupt: false },
          undefined,
        );
        await options.hooks.PostToolUseFailure[0].hooks[0]({
          tool_name: script.tool,
          tool_use_id: 'toolu_2',
        });
        if (script.writes !== undefined) {
          fs.writeFileSync(path.join(options.cwd, script.writes), 'written', 'utf8');
        }
      }
      writeTranscript(options.cwd, sessionId);
      options.stderr('a line on stderr');
      yield {
        type: 'result',
        subtype: 'success',
        total_cost_usd: 0.1,
        usage: {
          cache_read_input_tokens: 10,
          cache_creation_input_tokens: 2,
          input_tokens: 1,
          output_tokens: 3,
        },
      };
      yield { type: 'assistant', after: 'the result' };
    }

    /** @param {string} cwd @param {string | null} sessionId */
    function writeTranscript(cwd, sessionId) {
      if (sessionId === null) {
        return;
      }
      const folder = path.join(
        script.home,
        '.claude',
        'projects',
        cwd.replace(/[^A-Za-z0-9]/g, '-'),
      );
      fs.mkdirSync(folder, { recursive: true });
      const lines = [
        { type: 'user', message: { content: 'the prompt' } },
        {
          type: 'assistant',
          message: { content: [{ type: 'tool_use', id: 't1', name: script.tool }] },
        },
        {
          type: 'user',
          message: {
            content: [
              { type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'rejected' },
              { type: 'tool_result', tool_use_id: 't2', content: [{ type: 'text', text: 'ok' }] },
              { type: 'tool_result', tool_use_id: 't3' },
              { type: 'text', text: '[Request interrupted by user for tool use]' },
            ],
          },
        },
        { type: 'system', subtype: 'compact' },
      ];
      fs.appendFileSync(
        path.join(folder, `${sessionId}.jsonl`),
        `${lines.map((line) => JSON.stringify(line)).join('\n')}\n\n`,
        'utf8',
      );
    }

    const iterator = stream();
    return {
      [Symbol.asyncIterator]: () => iterator,
      interrupt: () => {
        interrupted = true;
        signals.abort();
        wake();
        return Promise.resolve();
      },
      close: () => undefined,
    };
  };

  return { calls, sdk: { query, getSessionMessages: () => Promise.resolve([{ type: 'user' }]) } };
}

describe('the parking spike — plan 34, B-01', () => {
  /** @type {string} */
  let home;
  /** @type {string | undefined} */
  let previousHome;
  /** @type {string[]} */
  const workspaces = [];

  const kit = {
    makeWorkspace: (/** @type {Record<string, string>} */ files) => {
      const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-park-spec-'));
      for (const [name, content] of Object.entries(files)) {
        fs.writeFileSync(path.join(directory, name), content, 'utf8');
      }
      workspaces.push(directory);
      return directory;
    },
    normalise: (/** @type {unknown} */ value) => value,
    slugOf: (/** @type {string} */ directory) => directory.replace(/[^A-Za-z0-9]/g, '-'),
    environment: () => ({}),
    userMessage: (/** @type {{ text: string }} */ step) => ({ type: 'user', text: step.text }),
    answered: (/** @type {unknown} */ input) => ({ answered: input }),
  };

  beforeEach(() => {
    previousHome = process.env.HOME;
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-park-home-'));
    process.env.HOME = home;
  });

  afterEach(() => {
    process.env.HOME = previousHome;
    fs.rmSync(home, { recursive: true, force: true });
  });

  it('declares a question, a plan, a write and the live control', () => {
    expect(PARK_SCENARIOS.map((s) => [s.name, s.tool, s.control === true])).toEqual([
      ['park-question', 'AskUserQuestion', false],
      ['park-plan', 'ExitPlanMode', false],
      ['park-permission', 'Write', false],
      ['park-control', 'Write', true],
    ]);
    expect(scenario('park-plan').options).toEqual({ permissionMode: 'plan' });
  });

  it('turns the pending call into the prompt the proposal describes', () => {
    expect(scenario('park-question').resumePrompt(QUESTION_INPUT)).toBe(
      'The answer to your question «Which section first?»: «Usage». Continue.',
    );
    expect(scenario('park-question').resumePrompt({})).toBe(
      'The answer to your question «»: «». Continue.',
    );
    expect(scenario('park-question').resumePrompt({ questions: [{}] })).toBe(
      'The answer to your question «»: «». Continue.',
    );
    expect(scenario('park-plan').resumePrompt({})).toBe('Your plan was approved. Continue.');
    expect(scenario('park-permission').resumePrompt({})).toBe(
      'Your request to write notes.txt was approved. Continue.',
    );
    expect(scenario('park-control').resumePrompt({})).toBe('');
  });

  it('parks the call, reads what was left, and resumes the conversation with the answer', async () => {
    const { calls, sdk } = fakeSdk({ tool: 'AskUserQuestion', input: QUESTION_INPUT, home });

    const run = await recordParking(sdk, scenario('park-question'), kit);

    expect(run.sessionId).toBe('s-1');
    expect(run.parkedInput).toEqual(QUESTION_INPUT);
    expect(run.resumePrompt).toContain('«Usage»');
    expect(calls[1]).toMatchObject({ resume: 's-1', settingSources: ['project'] });
    // The parked consultation saw its signal aborted, and the run ended without a result.
    expect(run.parked.canUseTool[0]).toMatchObject({
      toolName: 'AskUserQuestion',
      signalAborted: true,
    });
    expect(run.parked.cost).toBeNull();
    expect(run.parked.preToolUse).toEqual([{ toolName: 'AskUserQuestion', toolUseId: 'toolu_1' }]);
    // The resumed run answered the question it was asked again, and its result carried the cost.
    expect(run.resumed.cost).toEqual({
      subtype: 'success',
      totalCostUsd: 0.1,
      cacheReadInputTokens: 10,
      cacheCreationInputTokens: 2,
      inputTokens: 1,
      outputTokens: 3,
    });
    expect(run.resumed.outcomes).toEqual([
      { event: 'PostToolUse', toolName: 'AskUserQuestion', toolUseId: null, isInterrupt: false },
      { event: 'PostToolUseFailure', toolName: 'AskUserQuestion', toolUseId: 'toolu_2' },
    ]);
    expect(run.resumed.stderr).toEqual(['a line on stderr']);
    // What the CLI wrote, summed up line by line.
    expect(run.transcriptAfterPark[2].blocks).toEqual([
      { type: 'tool_result', toolUseId: 't1', isError: true, text: 'rejected' },
      {
        type: 'tool_result',
        toolUseId: 't2',
        isError: false,
        text: '[{"type":"text","text":"ok"}]',
      },
      { type: 'tool_result', toolUseId: 't3', isError: false, text: '""' },
      { type: 'text', text: '[Request interrupted by user for tool use]' },
    ]);
    expect(run.transcriptAfterPark[0]).toEqual({ type: 'user', text: 'the prompt', blocks: [] });
    expect(run.transcriptAfterPark[3]).toEqual({ type: 'system', subtype: 'compact', blocks: [] });
    expect(run.transcript.length).toBe(2 * run.transcriptAfterPark.length);
    expect(run.history).toEqual([{ type: 'user' }]);
    expect(run.fileWritten).toBeNull();
    expect(workspaces.every((directory) => !fs.existsSync(directory))).toBe(true);
  });

  it('keeps the file the resumed run wrote', async () => {
    const { sdk } = fakeSdk({
      tool: 'Write',
      input: { file_path: 'notes.txt' },
      home,
      writes: 'notes.txt',
    });

    const run = await recordParking(sdk, scenario('park-permission'), kit);

    expect(run.fileWritten).toBe('written');
    expect(run.resumePrompt).toBe('Your request to write notes.txt was approved. Continue.');
  });

  it('answers the control live, and never resumes it', async () => {
    const { calls, sdk } = fakeSdk({ tool: 'Write', input: { file_path: 'notes.txt' }, home });

    const run = await recordParking(sdk, scenario('park-control'), kit);

    expect(calls).toHaveLength(1);
    expect(run.resumed).toBeNull();
    expect(run.resumePrompt).toBeNull();
    expect(run.parked.cost).toMatchObject({ subtype: 'success' });
  });

  it('answers a live question with the kit, as the product would', async () => {
    const { sdk } = fakeSdk({ tool: 'AskUserQuestion', input: QUESTION_INPUT, home });
    const control = { ...scenario('park-question'), control: true };

    const run = await recordParking(sdk, control, kit);

    expect(run.resumed).toBeNull();
  });

  it('resumes nothing when the agent never asked', async () => {
    const { calls, sdk } = fakeSdk({ tool: 'Write', input: {}, home, asks: false });

    const run = await recordParking(sdk, scenario('park-permission'), kit);

    expect(calls).toHaveLength(1);
    expect(run.parkedInput).toBeNull();
    expect(run.resumed).toBeNull();
  });

  it('reads nothing back when the run named no conversation', async () => {
    const { sdk } = fakeSdk({ tool: 'Write', input: {}, home, sessionId: null });

    const run = await recordParking(sdk, scenario('park-permission'), kit);

    expect(run.sessionId).toBeNull();
    expect(run.transcript).toBeNull();
    expect(run.historyAfterPark).toBeNull();
    expect(run.resumed).toBeNull();
  });

  it('reads no transcript when the CLI wrote none', async () => {
    const { sdk } = fakeSdk({ tool: 'Write', input: {}, home, asks: false });
    const noTranscript = { ...kit, slugOf: () => 'nowhere' };

    const run = await recordParking(sdk, scenario('park-permission'), noTranscript);

    expect(run.transcriptAfterPark).toBeNull();
  });

  it('keeps a stream that broke as a line of stderr, not as a failure of the recording', async () => {
    const { sdk } = fakeSdk({ tool: 'Write', input: {}, home, throws: true });

    const run = await recordParking(sdk, scenario('park-permission'), kit);

    expect(run.parked.stderr).toEqual(['stream ended: Error: the CLI went away']);
    expect(run.sessionId).toBeNull();
  });
});
