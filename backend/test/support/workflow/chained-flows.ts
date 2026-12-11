import { steps } from './actions-harness';
import type { chainedHarness } from './chained-harness';

/**
 * The flows and the answers the tests of the chained work share (plan 34, F3, F4): the fixing flow of
 * the proposal §9.8, the note every batch session answers with, a trusted diagnosis.
 */
export const WORKSPACE = '/home/user/project';

export const session = (name: string, prompt: string, extra = '') =>
  `      ${name}:\n        action: session.start\n        workspace: ${WORKSPACE}\n        prompt: "${prompt}"\n        permissions: rules-then-human\n        output: handoff\n${extra}`;

/** The flow of the proposal §9.8: implement, verify, fix up to three times, diagnose, escalate. */
export const WORK = (items = '[a, b]', policy = 'escalate', head = '') =>
  steps(
    `  each:\n    action: foreach\n    items: ${items}\n    as: batch\n    onItemFailure: ${policy}\n    steps:\n` +
      session('implement', 'implemente {{ batch }}') +
      `      check:\n        action: verify\n        command: npm test\n        workspace: ${WORKSPACE}\n        maxVisits: 4\n        onError: { goto: fix }\n        next: end\n` +
      session(
        'fix',
        'corrija {{ batch }}: {{ steps.check.output.summary }} {{ remediation.guidance | default(\\"\\") }}',
        '        maxVisits: 3\n        onExhausted: { goto: diagnose }\n        next: check\n',
      ) +
      '      diagnose: { action: diagnose }\n',
    head,
  );

export const NOTE = {
  status: 'done',
  summary: 'feito',
  filesChanged: [],
  decisionsTaken: [],
  remaining: [],
  openIssues: [],
  needsDecision: [],
};

export const DIAGNOSIS = {
  probableCause: 'o mock do relógio',
  evidence: ['src/a.test.ts:12'],
  confidence: 'high',
  suggestedRemediation: 'retryWithGuidance',
  guidance: 'use o relógio falso',
};

export type Harness = ReturnType<typeof chainedHarness>;

/** Each session of the run answers in turn with the note — until [until] sessions have. */
export async function answerSessions(
  h: Harness,
  runId: string,
  until = 20,
  diagnosis: Readonly<Record<string, unknown>> = DIAGNOSIS,
): Promise<void> {
  for (let index = 1; index <= until; index += 1) {
    const run = await h.read(runId);
    if (run.wait?.kind !== 'turn') {
      return;
    }
    const isDiagnosis = run.steps.at(-1)?.action === 'diagnose';
    await h.turn(runId, String(run.wait.reference), { structured: isDiagnosis ? diagnosis : NOTE });
  }
}

export const fail = (output: string) => ({ exitCode: 1, output });
