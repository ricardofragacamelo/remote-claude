import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import * as prettier from 'prettier';
import { describe, expect, it } from 'vitest';

import { SessionRunner } from '@adapter/outbound/engines/claude/session-runner';
import { SessionId } from '@domain/session';
import { WorkspacePath } from '@domain/workspace';
import { loadFixture } from '../../../../../fakes/agent-sdk/fixture';
import { scriptedSdk } from '../../../../../fakes/agent-sdk/scripted-query';
import { aConversation } from '../../../../../support/builders/session.builder';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';
import { ManualScheduler } from '../../../../../support/fakes/manual-scheduler';
import { RecordingJournal } from '../../../../../support/fakes/recording-journal';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';
import { StubPermissionGate } from '../../../../../support/fakes/stub-permission-gate';

const DIRECTORY = path.join(import.meta.dirname, '../../../../../fakes/agent-sdk/fixtures');

/** The recordings of a turn that used tools — the ones the asymmetry is about. */
const TOOL_TURNS = ['tool-turn', 'init-turn', 'edit-turn', 'plan-turn'];

/**
 * The single-prompt recordings of plan 08 (B-06) whose replay the panel's tests drive — S-11. Each
 * one is replayed and has to fire and ask exactly what the real SDK did, including the ones no human
 * is asked about (`reference-turn` reads, `task-subagent-turn` delegates).
 */
const PANEL_TURNS = [
  'edit-turn',
  'reference-turn',
  'mention-turn',
  'task-subagent-turn',
  'plan-turn',
  'thinking-turn',
  'thinking-summarized-turn',
  'image-turn',
  'long-tool-turn',
  'todo-write-turn',
  'task-tools-turn',
  'task-tools-listed-model-turn',
  // Plan 26, B-02 — the conversation of the app (S-06).
  'markdown-rich-turn',
  'multi-text-block-turn',
  'explanatory-style-turn',
  'mcp-untitled-tool-turn',
  'subagent-permission-turn',
  // Plan 27, F0 · B-02 — the fixtures the discovery 01 §13 spike asked for (S-03).
  'hook-message-turn',
  'denied-by-rule-turn',
  'mcp-media-result-turn',
];

/** How many `tool_use` blocks the model emitted in a recording. */
function toolUsesIn(name: string): number {
  return loadFixture(name).messages.reduce(
    (count, message) =>
      message.type === 'assistant' && Array.isArray(message.message.content)
        ? count + message.message.content.filter((block) => block.type === 'tool_use').length
        : count,
    0,
  );
}

/**
 * The fake, confronted with what it replays — plan 01, S-89 and S-90, rewritten in plan 04.
 *
 * As first written, S-89 asked that re-recording a script produce the same file, and S-90 that the
 * recording show `6 tool calls → 6 hooks → 2 canUseTool`. Neither could hold: the model does not
 * repeat a stream, and a different prompt gives different numbers. What the suite depends on is
 * narrower and testable — that a recording is stable in its **form**, and that the replay keeps the
 * **asymmetry** the audit trail rests on ([ADR-011](../../../../../../docs/architecture/shared/00-decisions.md)).
 * Writing S-90 as a test found the replay asking `canUseTool` about every invocation of a tool the
 * recording had asked about once; the fake now matches each consultation to its invocation.
 */
describe('the recorded fixtures of the Agent SDK', () => {
  describe('their form — S-89', () => {
    const files = readdirSync(DIRECTORY).filter((file) => file.endsWith('.json'));

    it.each(files)('%s is written the way gate 1 expects', async (file) => {
      const full = path.join(DIRECTORY, file);
      const options = (await prettier.resolveConfig(full)) ?? {};

      expect(await prettier.check(readFileSync(full, 'utf8'), { ...options, filepath: full })).toBe(
        true,
      );
    });

    it.each(files)(
      '%s carries neither the throwaway directory nor the home of the machine',
      (file) => {
        const text = readFileSync(path.join(DIRECTORY, file), 'utf8');

        // As a path and as the slug the CLI names its project folders with. A fragment of the path
        // inside a streamed delta is cut wherever the model's tokens fell, and is left as it is.
        expect(text).not.toMatch(/\/tmp\/rc-fixture-[A-Za-z0-9]{6}/);
        expect(text).not.toMatch(/-tmp-rc-fixture-[A-Za-z0-9]{6}/);
        expect(text).not.toContain(homedir());
      },
    );

    const HAND_WRITTEN = [
      'refusal-fallback-turn.json',
      'unknown-variant-turn.json',
      // Plan 32, B-44: the recorder opens no run with an `outputFormat`.
      'structured-output-turn.json',
      'structured-output-changes-turn.json',
      'structured-output-invalid-turn.json',
      // Plan 34, B-37: the SDK validates the output, so the real agent never ends with a bad note.
      'invalid-handoff-turn.json',
      // Plan 35, D-25: the same, for the answer of a responder held to the options.
      'responder-invalid-turn.json',
      // Plan 38, B-17: the answers of the workflow assistant, the broken one and its correction.
      'builder-broken-turn.json',
      'builder-valid-turn.json',
      'builder-reading-turn.json',
      // Plan 41, B-16: one answer of the assistant in each situation.
      'builder-explain-turn.json',
      'builder-describe-turn.json',
      'builder-review-turn.json',
      'builder-changes-turn.json',
      'builder-diagnose-turn.json',
    ];

    it.each(files.filter((file) => !HAND_WRITTEN.includes(file)))(
      '%s is a capture, not one of the fixtures nothing can provoke on purpose (plan 27, D-09; F7 · B-25/B-26)',
      (file) => {
        expect(
          (JSON.parse(readFileSync(path.join(DIRECTORY, file), 'utf8')) as { handWritten?: true })
            .handWritten,
        ).toBeUndefined();
      },
    );

    it('refusal-fallback-turn is marked hand-written, so the suite never mistakes it for a capture of the real SDK', () => {
      const fixture = loadFixture('refusal-fallback-turn');

      expect(fixture.handWritten).toBe(true);
      expect(
        fixture.messages.some(
          (message) =>
            message.type === 'system' &&
            'subtype' in message &&
            message.subtype === 'model_refusal_fallback',
        ),
      ).toBe(true);
    });

    it('unknown-variant-turn is marked hand-written, and carries a system subtype this build has never seen (plan 27, F8 · B-25/B-26)', () => {
      const fixture = loadFixture('unknown-variant-turn');

      expect(fixture.handWritten).toBe(true);
      expect(
        fixture.messages.some(
          (message) =>
            message.type === 'system' &&
            'subtype' in message &&
            (message.subtype as string) === 'nunca_visto',
        ),
      ).toBe(true);
    });

    it.each([
      ['structured-output-turn', { verdict: 'approved', summary: 'The change holds.' }],
      [
        'structured-output-changes-turn',
        { verdict: 'changes-requested', summary: 'It needs another pass.' },
      ],
    ])(
      '%s is marked hand-written, and ends with the structured output a schema asked for (plan 32, B-44, S-220)',
      (name, structured) => {
        const fixture = loadFixture(name);
        const result = fixture.messages.at(-1);

        expect(fixture.handWritten).toBe(true);
        expect(result).toMatchObject({
          type: 'result',
          subtype: 'success',
          structured_output: structured,
        });
      },
    );

    it('invalid-handoff-turn is marked hand-written, and ends with a note the handoff schema refuses (plan 34, B-37, S-211)', () => {
      const fixture = loadFixture('invalid-handoff-turn');
      const result = fixture.messages.at(-1) as { structured_output?: Record<string, unknown> };

      expect(fixture.handWritten).toBe(true);
      expect(result).toMatchObject({ type: 'result', subtype: 'success' });
      expect(result.structured_output).toBeDefined();
      expect(result.structured_output).not.toHaveProperty('summary');
    });

    it('responder-invalid-turn is marked hand-written, and ends with an answer out of the options (plan 35, D-25, S-81)', () => {
      const fixture = loadFixture('responder-invalid-turn');
      const result = fixture.messages.at(-1) as { structured_output?: Record<string, unknown> };

      expect(fixture.handWritten).toBe(true);
      expect(result).toMatchObject({ type: 'result', subtype: 'success' });
      expect(result.structured_output).toMatchObject({ confidence: 'certain' });
    });

    it('structured-output-invalid-turn is marked hand-written, and ends with the CLI giving up on the schema (plan 32, B-44, S-220)', () => {
      const fixture = loadFixture('structured-output-invalid-turn');
      const result = fixture.messages.at(-1);

      expect(fixture.handWritten).toBe(true);
      expect(result).toMatchObject({
        type: 'result',
        subtype: 'error_max_structured_output_retries',
        is_error: true,
      });
      expect(result).not.toHaveProperty('structured_output');
    });
  });

  describe('the asymmetry they carry — S-90', () => {
    it.each(TOOL_TURNS)(
      '%s: every tool reached the hook, and only some reached canUseTool',
      (name) => {
        const fixture = loadFixture(name);

        expect(fixture.preToolUse).toHaveLength(toolUsesIn(name));
        expect(fixture.canUseTool.length).toBeGreaterThan(0);
        expect(fixture.canUseTool.length).toBeLessThan(fixture.preToolUse.length);
      },
    );

    it.each([...new Set([...TOOL_TURNS, ...PANEL_TURNS])])(
      '%s: the replay fires and asks exactly what the recording did',
      async (name) => {
        const fixture = loadFixture(name);
        const { createQuery, record } = scriptedSdk({ fixture: name });
        const runner = new SessionRunner(
          {
            sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
            workspace: WorkspacePath.create('/srv/projects/app'),
            model: null,
            permissionMode: 'ask',
            conversation: aConversation(),
            onEvent: () => undefined,
            onClosed: () => undefined,
          },
          {
            createQuery,
            recorder: { record: () => Promise.resolve() },
            outcomes: { record: () => Promise.resolve() },
            journal: new RecordingJournal(),
            permissions: new StubPermissionGate(),
            limits: {
              maxBudgetUsd: 10,
              maxTurns: 100,
              autoCompactEnabled: true,
              autoCompactWindow: 0,
            },
            clock: new FixedClock(new Date('2026-09-26T12:00:00.000Z')),
            scheduler: new ManualScheduler(),
            bundledCliVersion: fixture.sdkVersion,
            logger: new RecordingLogger().logger,
            rateLimits: { observe: () => undefined, current: () => [] },
          },
        );

        runner.run();
        runner.prompt(fixture.prompt);
        for (
          let turn = 0;
          turn < 5_000 && record.completed.length < fixture.preToolUse.length;
          turn += 1
        ) {
          await Promise.resolve();
        }
        await runner.close();

        expect(record.hooked).toEqual(fixture.preToolUse.map((entry) => entry.toolName));
        expect(record.asked).toEqual(fixture.canUseTool.map((entry) => entry.toolName));
      },
    );
  });
});

/** The `tool_result` of every `AskUserQuestion` of a recording, with the structured result beside it. */
function questionResultsIn(name: string): { text: string; structured: unknown }[] {
  const fixture = loadFixture(name);
  const asked = new Set(
    fixture.messages.flatMap((message) =>
      message.type === 'assistant' && Array.isArray(message.message.content)
        ? message.message.content
            .filter((block) => block.type === 'tool_use' && block.name === 'AskUserQuestion')
            .map((block) => (block as { id: string }).id)
        : [],
    ),
  );

  return fixture.messages.flatMap((message) => {
    if (message.type !== 'user' || !Array.isArray(message.message.content)) {
      return [];
    }

    return (message.message.content as { type: string; tool_use_id?: string; content?: unknown }[])
      .filter((block) => block.type === 'tool_result' && asked.has(String(block.tool_use_id)))
      .map((block) => ({
        text: JSON.stringify(block.content),
        structured: (message as { tool_use_result?: unknown }).tool_use_result,
      }));
  });
}

/**
 * The questions of the recordings, answered — plan 24, B-11. They were recorded by a recorder that
 * answers, so the CLI said the questions were answered, and its structured result carries the answers.
 */
describe('the recorded questions', () => {
  it.each(['plan-turn', 'question-turn'])(
    'were answered in %s, and the CLI said so — S-56',
    (name) => {
      const results = questionResultsIn(name);

      expect(results.length).toBeGreaterThan(0);
      for (const result of results) {
        expect(result.text).toContain('Your questions have been answered');
        expect(result.text).not.toContain('did not answer');
        expect(
          Object.keys((result.structured as { answers?: object } | undefined)?.answers ?? {}),
        ).not.toHaveLength(0);
      }
    },
  );

  it('asked several questions in one call, one of them multiple and one with previews — S-57', () => {
    const [asked] = loadFixture('question-turn').canUseTool.filter(
      (entry) => entry.toolName === 'AskUserQuestion',
    );
    const questions = (
      asked?.input as {
        questions: { multiSelect: boolean; options: { preview?: string }[] }[];
      }
    ).questions;

    expect(questions.length).toBeGreaterThanOrEqual(2);
    expect(questions.some((question) => question.multiSelect)).toBe(true);
    expect(
      questions.some((question) => question.options.some((option) => option.preview !== undefined)),
    ).toBe(true);
  });
});

/** The `tool_use` id of the call of `name` whose command contains `text`, in a recording. */
function toolUseIdOf(fixtureName: string, text: string): string {
  for (const message of loadFixture(fixtureName).messages) {
    if (message.type !== 'assistant' || !Array.isArray(message.message.content)) {
      continue;
    }
    for (const block of message.message.content) {
      if (
        block.type === 'tool_use' &&
        JSON.stringify((block as { input?: unknown }).input).includes(text)
      ) {
        return (block as { id: string }).id;
      }
    }
  }
  throw new Error(`no call with ${text} in ${fixtureName}`);
}

/**
 * What the spike of plan 14 measured (B-01, discovery 01 §15) — the outcome hooks, written in the
 * recordings the fake replays. A re-recording that stops showing these is a CLI that changed how it
 * reports an outcome, and the adapter's translation has to be measured again.
 */
describe('the outcome of each invocation — plan 14, B-01', () => {
  it('a Bash that exits 0 fires PostToolUse; one that exits 3 and a failed Read fire PostToolUseFailure — S-01', () => {
    const { outcomes = [], preToolUse } = loadFixture('outcome-turn');

    expect(outcomes.map((outcome) => outcome.event)).toEqual([
      'PostToolUse',
      'PostToolUseFailure',
      'PostToolUseFailure',
    ]);
    // Matched by the id of the hook that opened each call, and always with a duration.
    expect(outcomes.map((outcome) => outcome.toolUseId)).toEqual(
      preToolUse.map((entry) => entry.toolUseId),
    );
    expect(outcomes.every((outcome) => typeof outcome.durationMs === 'number')).toBe(true);
    // The exit code exists only as the prefix of the error; the failed Read has none.
    expect(outcomes[1]?.errorHead).toBe('Exit code 3');
    expect(outcomes[2]?.errorHead).not.toMatch(/^Exit code/);
    expect(outcomes.every((outcome) => outcome.isInterrupt !== true)).toBe(true);
  });

  it("no outcome hook fires for a refusal — the project's deny rule, canUseTool, or the PreToolUse hook itself — S-01, S-02", () => {
    const fixture = loadFixture('outcome-refused-turn');
    const ran = toolUseIdOf('outcome-refused-turn', 'refused-by-callback');

    expect(fixture.preToolUse).toHaveLength(3);
    expect(fixture.outcomes ?? []).toEqual([]);
    expect(fixture.canUseTool.map((entry) => entry.toolName)).toEqual(['Bash']);
    expect(JSON.stringify(fixture.canUseTool[0]?.input)).toContain('refused-by-callback');
    // The project's own deny reaches the stream only, as system/permission_denied.
    expect(
      fixture.messages.some(
        (message) =>
          message.type === 'system' &&
          'subtype' in message &&
          message.subtype === 'permission_denied' &&
          (message as { tool_use_id?: string }).tool_use_id ===
            toolUseIdOf('outcome-refused-turn', 'touch forbidden.txt'),
      ),
    ).toBe(true);
    expect(ran).toMatch(/^toolu_/);
  });

  it('an interrupted Bash fires no outcome hook: the runner is the one that knows — S-01', () => {
    const fixture = loadFixture('outcome-interrupt-turn');

    expect(fixture.preToolUse).toHaveLength(1);
    expect(fixture.canUseTool).toHaveLength(1);
    expect(fixture.outcomes ?? []).toEqual([]);
    expect(
      fixture.messages.some(
        (message) => message.type === 'result' && message.subtype !== 'success',
      ),
    ).toBe(true);
  });
});
