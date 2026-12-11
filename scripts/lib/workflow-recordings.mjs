/**
 * The recordings of the chained work (plan 34, B-37): the sessions a run of batches opens — each
 * with the `outputFormat` the backend sends, so what the real agent answers is the shape the
 * backend reads. The schemas are the backend's own, printed into `workflow-output-schemas.json`;
 * `backend/test/unit/application/workflow/output-schemas.spec.ts` fails when they drift apart.
 *
 * The workspace is the e2e project in small: `check.mjs` passes once `answer.txt` holds `42`.
 */

import fs from 'node:fs';
import path from 'node:path';

import { repoRoot } from './paths.mjs';

/**
 * The JSON Schemas the backend sends with `output: handoff`, a diagnosis, a planner, a review.
 *
 * @type {{ handoff: object, diagnosis: object, planner: object, review: object }}
 */
export const WORKFLOW_OUTPUT_SCHEMAS = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'scripts', 'lib', 'workflow-output-schemas.json'), 'utf8'),
);

/** The verification of the e2e project: it passes once `answer.txt` holds `42`. */
export const CHECK_SCRIPT = [
  "import fs from 'node:fs';",
  "const answer = fs.existsSync('answer.txt') ? fs.readFileSync('answer.txt', 'utf8').trim() : '';",
  "if (answer === '42') {",
  "  console.log(' Tests  1 passed (1)');",
  '  process.exit(0);',
  '}',
  "console.log(' FAIL  answer.test.js > answer.txt holds 42');",
  "console.log(`AssertionError: expected '${answer}' to be '42'`);",
  "console.log(' Tests  1 failed (1)');",
  'process.exit(1);',
  '',
].join('\n');

/** The workspace every recording of the chained work starts from. */
const PROJECT = {
  'check.mjs': CHECK_SCRIPT,
  'answer.txt': '41\n',
  'spec.md':
    '# A tiny CLI\n\nThree commands: `init` creates the store, `add` adds a line, `list` prints them.\n' +
    'Where the store lives is not said.\n',
};

/**
 * The query option that asks the agent for [schema].
 *
 * @param {object} schema
 * @returns {{ outputFormat: { type: 'json_schema', schema: object } }}
 */
function formatOf(schema) {
  return { outputFormat: { type: 'json_schema', schema } };
}

/**
 * What a recording with an `outputFormat` has to hold: a result with its structured output.
 *
 * @param {readonly string[]} keys
 * @returns {(consulted: unknown, messages: unknown[]) => string[]}
 */
function structured(keys) {
  return (_consulted, messages) => {
    const result =
      /** @type {{ type?: string, structured_output?: Record<string, unknown> | null } | undefined} */ (
        messages.find(
          (message) => /** @type {{ type?: string } | null} */ (message)?.type === 'result',
        )
      );
    const output = result?.structured_output;
    if (output === undefined || output === null) {
      return ['a result with structured_output'];
    }
    return keys.filter((key) => !(key in output)).map((key) => `structured_output.${key}`);
  };
}

const HANDOFF_KEYS = ['status', 'summary', 'filesChanged', 'remaining'];

/**
 * The note of a batch, its file written, with [remaining] still to do.
 *
 * @param {string} file
 * @param {string} line
 * @param {readonly string[]} remaining
 * @returns {string}
 */
function handoffPrompt(file, line, remaining) {
  return (
    `You are implementing one batch of a larger work. Create the file ${file} containing exactly ` +
    `the line: ${line}. Use only the Write tool, once, and do not ask me anything. Then answer ` +
    'with the handoff note: status done, a one-sentence summary, the files you changed, no ' +
    `decisions, and as remaining exactly ${remaining.length === 0 ? 'an empty list' : JSON.stringify(remaining)}.`
  );
}

/** @type {import('../record-agent-sdk-fixtures.mjs').Scenario[]} */
export const WORKFLOW_SCENARIOS = [
  {
    name: 'handoff-turn',
    why: 'plan 34, B-37 — a batch session that writes its file and answers the handoff note, two batches still remaining',
    prompt: handoffPrompt('models.txt', 'models done', ['routes', 'screens']),
    files: PROJECT,
    options: formatOf(WORKFLOW_OUTPUT_SCHEMAS.handoff),
    requires: structured(HANDOFF_KEYS),
  },
  {
    name: 'handoff-partial-turn',
    why: 'plan 34, B-37 — the next iteration of a repeat: one thing remaining (S-212)',
    prompt: handoffPrompt('routes.txt', 'routes done', ['screens']),
    files: PROJECT,
    options: formatOf(WORKFLOW_OUTPUT_SCHEMAS.handoff),
    requires: structured(HANDOFF_KEYS),
  },
  {
    name: 'handoff-done-turn',
    why: 'plan 34, B-37 — the last iteration of a repeat: nothing remaining, the loop ends (S-212)',
    prompt: handoffPrompt('screens.txt', 'screens done', []),
    files: PROJECT,
    options: formatOf(WORKFLOW_OUTPUT_SCHEMAS.handoff),
    requires: structured(HANDOFF_KEYS),
  },
  {
    name: 'fix-turn',
    why: 'plan 34, B-37 — the fix that writes the right content, so the verification passes',
    prompt:
      'The verification failed: answer.txt must hold 42. Fix it: use the Write tool once to write ' +
      'answer.txt with exactly the line 42. Do not ask me anything. Then answer with the handoff ' +
      'note: status done, a one-sentence summary, the files you changed, no decisions, an empty ' +
      'remaining list.',
    files: PROJECT,
    options: formatOf(WORKFLOW_OUTPUT_SCHEMAS.handoff),
    requires: structured(HANDOFF_KEYS),
  },
  {
    name: 'diagnosis-turn',
    why: 'plan 34, B-37 — a read-only diagnosis of a verification that failed three times the same way',
    prompt:
      "A verification failed three times the same way: \"expected '41' to be '42'\" from " +
      '`node check.mjs`. Read check.mjs and answer.txt, without changing anything, and answer ' +
      'with your diagnosis: the probable cause, the evidence, how confident you are, which ' +
      'remediation you suggest (retryWithGuidance) and the guidance for another attempt.',
    files: PROJECT,
    options: {
      ...formatOf(WORKFLOW_OUTPUT_SCHEMAS.diagnosis),
      disallowedTools: ['Write', 'Edit', 'Bash'],
    },
    requires: structured(['probableCause', 'confidence', 'suggestedRemediation', 'guidance']),
  },
  {
    name: 'planner-turn',
    why: 'plan 34, B-37 — the planner of a work item, its batches in order (S-213)',
    prompt:
      'Break this work item into batches a session can implement one at a time, in order:\n<<<\n' +
      'Add a CLI with three commands: init, add and list.\n>>>\nAnswer with three batches, one per ' +
      'command. Do not use any tool.',
    files: PROJECT,
    options: formatOf(WORKFLOW_OUTPUT_SCHEMAS.planner),
    requires: structured(['batches']),
  },
  {
    name: 'review-turn',
    why: 'plan 34, B-37 — the review of the preflight: the ambiguities of a spec, as questions',
    prompt:
      'Read spec.md, without changing anything, and list the ambiguities a person must answer ' +
      'before the work starts — at most two, each with two options and the one you recommend.',
    files: PROJECT,
    options: {
      ...formatOf(WORKFLOW_OUTPUT_SCHEMAS.review),
      disallowedTools: ['Write', 'Edit', 'Bash'],
    },
    requires: structured(['ambiguities']),
  },
];
