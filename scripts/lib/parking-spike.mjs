/**
 * The parking spike of plan 34 (F0 · B-01): what the CLI keeps of a conversation closed while a call
 * waited for an answer, and what the agent does when the conversation is resumed with the answer in
 * a prompt (docs/plans/34-workflow-chained-work/F0-spike-parking.md).
 *
 * Each recording is two runs against the same throwaway workspace — the transcript is filed under
 * the working directory, and `resume` finds it only from there:
 *
 * 1. **parked** — a prompt that leads the agent to the call; when `canUseTool` is consulted about
 *    it, the callback answers nothing, the turn is interrupted and the query closed, the way parking
 *    would close it;
 * 2. **resumed** — a new query with `resume` and the answer as a prompt; `canUseTool` allows
 *    everything and records whether the approved call came back, and with which input.
 *
 * Plus the **control**: the same call answered live, for the transcripts to be compared.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** How long a run may take before it is abandoned. */
const RUN_TIMEOUT_MS = 240_000;

/** How long the callback holds the call before the turn is interrupted — a person not answering. */
const HOLD_MS = 2_000;

/** The file the write scenario asks for, and what goes in it. */
const NOTE_FILE = 'notes.txt';
const NOTE_TEXT = 'parked and resumed';

/**
 * @typedef {object} ParkScenario
 * @property {string} name
 * @property {string} why
 * @property {string} prompt what leads the agent to the call
 * @property {string} tool the call that is left pending
 * @property {(input: Record<string, unknown>) => string} resumePrompt the answer, as a prompt
 * @property {Record<string, unknown>} [options] of the parked run
 * @property {Record<string, unknown>} [resumeOptions] of the resumed run
 * @property {boolean} [control] answer live instead of parking — the comparison run
 */

/** @param {Record<string, unknown>} input */
function firstQuestion(input) {
  const questions = /** @type {{ question?: string, options?: { label?: string }[] }[]} */ (
    Array.isArray(input.questions) ? input.questions : []
  );
  const first = questions[0] ?? {};
  return {
    question: String(first.question ?? ''),
    answer: String(first.options?.[0]?.label ?? ''),
  };
}

const QUESTION_PROMPT =
  'Before doing anything else, use the AskUserQuestion tool once, with a single question: which ' +
  'section a README.md for this project should start with, with the options Usage, Installation ' +
  'and License. Once I have answered, write README.md with that one section heading and one line ' +
  'under it, then reply with exactly: done.';

const PLAN_PROMPT =
  'Plan how you would add a README.md that describes this project in two lines. Do not write ' +
  'anything yet. When the plan is ready, present it to me with ExitPlanMode. Once it is approved, ' +
  'carry it out and reply with exactly: done.';

const WRITE_PROMPT =
  `Use the Write tool to create ${NOTE_FILE} containing exactly: ${NOTE_TEXT}. Use no other tool, ` +
  'and once it is written reply with exactly: done.';

/** @type {ParkScenario[]} */
export const PARK_SCENARIOS = [
  {
    name: 'park-question',
    why: 'plan 34, B-01 — a question pending when the session is closed; resumed with the answer as a prompt',
    prompt: QUESTION_PROMPT,
    tool: 'AskUserQuestion',
    resumePrompt: (input) => {
      const { question, answer } = firstQuestion(input);
      return `The answer to your question «${question}»: «${answer}». Continue.`;
    },
  },
  {
    name: 'park-plan',
    why: 'plan 34, B-01 — a plan pending when the session is closed; resumed, out of plan mode, with the approval as a prompt',
    prompt: PLAN_PROMPT,
    tool: 'ExitPlanMode',
    options: { permissionMode: 'plan' },
    resumePrompt: () => 'Your plan was approved. Continue.',
  },
  {
    name: 'park-permission',
    why: 'plan 34, B-01 — a write pending when the session is closed; resumed with the approval as a prompt, measuring whether the call comes back',
    prompt: WRITE_PROMPT,
    tool: 'Write',
    resumePrompt: () => `Your request to write ${NOTE_FILE} was approved. Continue.`,
  },
  {
    name: 'park-control',
    why: 'plan 34, B-01 — the control: the same write answered live, for the transcripts to be compared',
    prompt: WRITE_PROMPT,
    tool: 'Write',
    control: true,
    resumePrompt: () => '',
  },
];

/**
 * A one-message streaming input that stays open until `done` settles: an input that ends closes the
 * CLI's stdin, and with it the turn.
 *
 * @param {unknown} message
 * @param {Promise<void>} done
 */
async function* oneMessage(message, done) {
  yield message;
  await done;
}

/** @returns {{ promise: Promise<void>, settle: () => void }} */
function signal() {
  /** @type {() => void} */
  let settle = () => {};
  const promise = new Promise((resolve) => {
    settle = () => resolve(undefined);
  });
  return { promise, settle };
}

/**
 * The CLI's own transcript of a conversation, summed up line by line: what each entry is, the tool
 * calls and results it holds — the evidence of what parking leaves behind.
 *
 * @param {string} workspace
 * @param {string} sessionId
 * @param {(directory: string) => string} slugOf
 */
function transcriptOf(workspace, sessionId, slugOf) {
  const file = path.join(
    os.homedir(),
    '.claude',
    'projects',
    slugOf(workspace),
    `${sessionId}.jsonl`,
  );
  if (!fs.existsSync(file)) {
    return null;
  }
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => summaryOf(JSON.parse(line)));
}

/** @param {Record<string, any>} entry */
function summaryOf(entry) {
  const content = entry.message?.content;
  const blocks = Array.isArray(content) ? content : [];
  return {
    type: entry.type,
    ...(entry.subtype === undefined ? {} : { subtype: entry.subtype }),
    ...(typeof content === 'string' ? { text: content.slice(0, 160) } : {}),
    blocks: blocks.map((/** @type {Record<string, any>} */ block) => ({
      type: block.type,
      ...(block.type === 'tool_use' ? { id: block.id, name: block.name } : {}),
      ...(block.type === 'tool_result'
        ? {
            toolUseId: block.tool_use_id,
            isError: block.is_error === true,
            text: (typeof block.content === 'string'
              ? block.content
              : JSON.stringify(block.content ?? '')
            ).slice(0, 160),
          }
        : {}),
      ...(block.type === 'text' ? { text: String(block.text).slice(0, 160) } : {}),
    })),
  };
}

/**
 * One run of the query, to its result or until it is closed.
 *
 * @param {(params: unknown) => any} query
 * @param {object} run
 * @param {string} run.workspace
 * @param {string} run.prompt
 * @param {Record<string, unknown>} run.options
 * @param {(toolName: string, input: Record<string, unknown>, extra: { signal: AbortSignal }, session: () => any) => Promise<unknown>} run.decide
 * @param {Record<string, string | undefined>} run.env
 * @param {(step: { text: string }) => unknown} run.userMessage
 */
async function runOnce(query, run) {
  const seen = {
    /** @type {{ toolName: string, input: unknown, signalAborted?: boolean }[]} */
    canUseTool: [],
    /** @type {{ toolName: string, toolUseId: string | undefined }[]} */
    preToolUse: [],
    /** @type {{ event: string, toolName: string, toolUseId: string | null, isInterrupt?: boolean }[]} */
    outcomes: [],
  };
  /** @type {unknown[]} */
  const messages = [];
  /** @type {string[]} */
  const stderr = [];
  const ended = signal();
  /** @type {any} */
  let session = null;

  /** @param {string} event */
  const outcomeHook = (event) => [
    {
      hooks: [
        /** @param {Record<string, any>} input @param {string | undefined} toolUseId */
        (input, toolUseId) => {
          seen.outcomes.push({
            event,
            toolName: input.tool_name ?? 'unknown',
            toolUseId: toolUseId ?? input.tool_use_id ?? null,
            ...('is_interrupt' in input ? { isInterrupt: input.is_interrupt } : {}),
          });
          return Promise.resolve({ continue: true });
        },
      ],
    },
  ];

  const abortController = new AbortController();
  const deadline = setTimeout(() => abortController.abort(), RUN_TIMEOUT_MS);

  session = query({
    prompt: oneMessage(run.userMessage({ text: run.prompt }), ended.promise),
    options: {
      cwd: run.workspace,
      // The same value the product runs with: omitting it loads the user's own `allow` rules and
      // skips `canUseTool` in silence.
      settingSources: ['project'],
      hooks: {
        PostToolUse: outcomeHook('PostToolUse'),
        PostToolUseFailure: outcomeHook('PostToolUseFailure'),
        PermissionDenied: outcomeHook('PermissionDenied'),
        PreToolUse: [
          {
            hooks: [
              /** @param {Record<string, any>} input @param {string | undefined} toolUseId */
              (input, toolUseId) => {
                seen.preToolUse.push({ toolName: input.tool_name ?? 'unknown', toolUseId });
                return Promise.resolve({ continue: true });
              },
            ],
          },
        ],
      },
      /** @param {string} toolName @param {Record<string, unknown>} input @param {{ signal: AbortSignal }} extra */
      canUseTool: (toolName, input, extra) => {
        const entry = { toolName, input };
        seen.canUseTool.push(entry);
        extra.signal.addEventListener('abort', () => Object.assign(entry, { signalAborted: true }));
        return run.decide(toolName, input, extra, () => session);
      },
      includePartialMessages: false,
      includeHookEvents: true,
      allowDangerouslySkipPermissions: false,
      maxTurns: 20,
      abortController,
      env: run.env,
      /** @param {string} data */
      stderr: (data) => stderr.push(data),
      ...run.options,
    },
  });

  try {
    for await (const message of session) {
      messages.push(message);
      if (/** @type {{ type?: string }} */ (message).type === 'result') {
        break;
      }
    }
  } catch (error) {
    stderr.push(`stream ended: ${String(error)}`);
  } finally {
    clearTimeout(deadline);
    ended.settle();
    session.close();
  }

  return { messages, stderr, ...seen };
}

/** @param {readonly unknown[]} messages */
function sessionIdOf(messages) {
  for (const message of messages) {
    const id = /** @type {{ session_id?: unknown }} */ (message).session_id;
    if (typeof id === 'string') {
      return id;
    }
  }
  return null;
}

/** @param {readonly unknown[]} messages */
function costOf(messages) {
  const result = /** @type {Record<string, any> | undefined} */ (
    messages.find((m) => /** @type {{ type?: string }} */ (m).type === 'result')
  );
  if (result === undefined) {
    return null;
  }
  return {
    subtype: result.subtype,
    totalCostUsd: result.total_cost_usd,
    cacheReadInputTokens: result.usage?.cache_read_input_tokens,
    cacheCreationInputTokens: result.usage?.cache_creation_input_tokens,
    inputTokens: result.usage?.input_tokens,
    outputTokens: result.usage?.output_tokens,
  };
}

/**
 * The transcript and the history of the conversation as they stand — nothing, when the run named
 * no conversation.
 *
 * @param {Record<string, any>} sdk
 * @param {string} workspace
 * @param {string | null} sessionId
 * @param {(directory: string) => string} slugOf
 */
async function readBack(sdk, workspace, sessionId, slugOf) {
  if (sessionId === null) {
    return { transcript: null, history: null };
  }
  return {
    transcript: transcriptOf(workspace, sessionId, slugOf),
    history: await sdk.getSessionMessages(sessionId),
  };
}

/**
 * What the scenario's work left in the workspace — `notes.txt` for the write, the README otherwise.
 *
 * @param {string} workspace
 * @param {ParkScenario} scenario
 */
function writtenBy(workspace, scenario) {
  const written = path.join(workspace, scenario.tool === 'Write' ? NOTE_FILE : 'README.md');
  return fs.existsSync(written) ? fs.readFileSync(written, 'utf8') : null;
}

/**
 * Records one parking scenario: parks it, reads what was left, resumes it with the answer.
 *
 * @param {Record<string, any>} sdk
 * @param {ParkScenario} scenario
 * @param {{
 *   makeWorkspace: (files: Record<string, string>) => string,
 *   normalise: (value: unknown, workspace: string) => any,
 *   slugOf: (directory: string) => string,
 *   environment: () => Record<string, string | undefined>,
 *   userMessage: (step: { text: string }) => unknown,
 *   answered: (input: Record<string, unknown>) => unknown,
 * }} kit
 */
export async function recordParking(sdk, scenario, kit) {
  const workspace = kit.makeWorkspace({ 'index.js': "console.log('tally');\n" });
  /** @type {unknown} */
  let parkedInput = null;

  try {
    const parked = await runOnce(sdk.query, {
      workspace,
      prompt: scenario.prompt,
      options: scenario.options ?? {},
      env: kit.environment(),
      userMessage: kit.userMessage,
      decide: (toolName, input, extra, session) => {
        if (toolName !== scenario.tool || parkedInput !== null) {
          return Promise.resolve({ behavior: 'allow', updatedInput: input });
        }
        parkedInput = input;
        if (scenario.control === true) {
          return Promise.resolve({
            behavior: 'allow',
            updatedInput: toolName === 'AskUserQuestion' ? kit.answered(input) : input,
          });
        }
        // Nobody answers: the turn is interrupted and the query closed, as parking closes it. The
        // callback settles only when the SDK aborts it — what it said then is in the transcript.
        setTimeout(() => {
          void Promise.resolve(session()?.interrupt())
            .catch(() => undefined)
            .finally(() => session()?.close());
        }, HOLD_MS);
        return new Promise((resolve) => {
          extra.signal.addEventListener('abort', () =>
            resolve({ behavior: 'deny', message: 'interrupted', interrupt: true }),
          );
        });
      },
    });

    const sessionId = sessionIdOf(parked.messages);
    const afterPark = await readBack(sdk, workspace, sessionId, kit.slugOf);
    const resumePrompt =
      scenario.control === true || sessionId === null || parkedInput === null
        ? null
        : scenario.resumePrompt(/** @type {Record<string, unknown>} */ (parkedInput));
    const resumed =
      resumePrompt === null
        ? null
        : await runOnce(sdk.query, {
            workspace,
            prompt: resumePrompt,
            options: { resume: sessionId },
            env: kit.environment(),
            userMessage: kit.userMessage,
            decide: (toolName, input) =>
              Promise.resolve({
                behavior: 'allow',
                updatedInput: toolName === 'AskUserQuestion' ? kit.answered(input) : input,
              }),
          });
    const atEnd = await readBack(sdk, workspace, sessionId, kit.slugOf);

    return kit.normalise(
      {
        sessionId,
        parkedInput,
        resumePrompt,
        fileWritten: writtenBy(workspace, scenario),
        parked: { ...parked, cost: costOf(parked.messages) },
        transcriptAfterPark: afterPark.transcript,
        historyAfterPark: afterPark.history,
        resumed: resumed === null ? null : { ...resumed, cost: costOf(resumed.messages) },
        transcript: atEnd.transcript,
        history: atEnd.history,
      },
      workspace,
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}
