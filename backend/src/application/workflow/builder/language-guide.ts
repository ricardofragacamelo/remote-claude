/**
 * What the workflow assistant is told the `workflow@1` language is (plan 38, B-04): every trigger,
 * every action, every operator of a condition, the templates, the limits, what never goes in a
 * workflow, and a whole example. Neutral of engine — the session that reads it may run on any.
 *
 * Kept in code, in English, and checked against the schema by its test (S-08): a trigger, an action
 * or an operator the schema gains without this guide naming it fails the build.
 */

/** A whole workflow that passes the validation — what the guide shows as an example (S-09). */
export const GUIDE_EXAMPLE = `format: remote-claude/workflow@1
name: "Review the changes of a folder"
description: "A read-only session reviews the folder; a person decides when it finds problems."
trigger: { on: manual }
inputs:
  folder: { type: path, label: "Folder to review", example: "~/projects/app" }
limits: { maxSessions: 3 }
steps:
  review:
    action: session.start
    workspace: "{{ inputs.folder }}"
    permissions: read-only
    prompt: |
      Review the uncommitted changes of this folder. Say whether they are ready.
    output:
      schema:
        verdict: { type: enum, enum: [ready, problems] }
        summary: { type: text }
    closeAfter: true
    next:
      - when: { steps.review.output.verdict: { equals: ready } }
        goto: done
      - goto: ask
  ask:
    action: decision.request
    title: "The review found problems"
    context: "{{ steps.review.output.summary }}"
    questions:
      - id: go-on
        prompt: "Notify the team anyway?"
        kind: confirm
    next: done
  done:
    action: notify
    message: "Review finished: {{ steps.review.output.verdict }}"
    severity: info
`;

/** The guide itself — the first part of the context of the first turn (D-10). */
export const LANGUAGE_GUIDE = `# The workflow@1 language

A workflow is a YAML text. When its trigger fires, its steps run in order, each one an action. The
text is the source of truth: the editor draws it, validates it and saves it as versions.

## Top level
- format: always \`remote-claude/workflow@1\` (required).
- name (required, 1-120 characters), description (optional).
- trigger (required): what starts a run — \`{ on: <trigger>, where: <filter> }\`.
- inputs: what a manual run asks — each \`name: { type, label, default?, options?, example?, required? }\`,
  type one of text, number, boolean, enum (with options), list, path.
- steps (required, at least one): an ordered map \`name: step\`. The first step is the entry. Names are
  lower case, digits and dashes (\`review-code\`), unique, never starting with \`$\`.
- engine: the engine its sessions open on; absent, the installation's default.
- model, effort: the model and the effort of that engine, for every session of it that names none —
  a step, a responder, a diagnosis. A session of another engine never takes them. Absent, each engine
  runs on its configured defaults: write them only when the person asks for one.
- limits: maxDepth, maxRunsPerHour, timeout (a duration), maxCostUsd, maxSessions, maxIterations,
  concurrency (skip, queue or parallel), maxParallel, maxVisits. A run with no timeout has no limit of
  time, and one with no maxCostUsd no limit of cost: write them only when the person asks for one.
- autonomy: supervised, balanced (default) or autonomous — who decides what inside a long run.
- responders: architect and reviewer, each with engine, model, effort, prompt and minConfidence.
- git ({ branch, commit: perItem|atEnd|never, worktree }), verify (the default command of
  verify steps), notifyOn (runStarted, runPaused, runStopped, runFinished, runFailed, budget80,
  itemDone, itemFailed, decision), runs ({ keep }), layout (canvas positions — leave it out).

## Triggers (\`on\`)
- manual — a person starts it, filling its inputs.
- session.started, session.turnCompleted, session.closed, session.questionAsked,
  session.planProposed — a fact of one of the owner's sessions.
- permission.requested — a session asks leave for a call.
- tool.completed — a call of a session ended.
- files.changed — files changed under a folder.
- workflow.runFinished — another workflow's run ended.
- schedule — a time of day or a period.
\`where\` filters a trigger: a condition, with the shortcuts \`workspace\` (a folder and its subfolders),
\`session.origin\` (human, workflow, any) and \`kind\` (the canonical kind of a call: file.read, file.edit,
shell, …). Facts of the assistant's own sessions never trigger anything.

## Actions (\`action\` of a step)
- session.start — opens a session: workspace, prompt and permissions are required; title, engine,
  model, effort, allow, output, waitFor (turn, close, none), closeAfter, holdFor, resume.
- session.prompt — sends a prompt to a session the run opened (session, prompt, waitFor).
- session.interrupt, session.close — stop or close a session the run opened (session).
- notify — a notice to the owner: message, severity (info, success, warning, error), channels (center, push).
- decision.request — asks the owner: title, questions (1-4; kind single, multi, confirm, text, list;
  options up to 4), context, evidence, blocks (run, item), deadline, onDeadline.
- wait — pauses: for (a duration) or until (a condition).
- workflow.run — starts another workflow of the owner (workflow, inputs).
- preflight — checks before a long run: checks, commands, review.
- foreach — runs its own steps once per item: items (a list or a template), as, steps, onItemFailure.
- repeat — runs its own steps until a condition: steps, until, maxIterations.
- verify — runs the verification command of the folder (command, workspace); fails when it fails.
- diagnose — a read-only session explains the last error (error).
- question.answer, plan.decide — answer a question or a plan of a session the trigger names, by fixed
  answers or by a responder; they answer questions and plans, never a call.
- email.send, webhook.call — send a mail or call an allowed address, when the installation offers them.
The catalogue of actions below says which this installation runs and the fields of each.

## Permissions of a session
ask-human (every call asks a person), rules-then-human (the rules first, then a person), rules-only
(what no rule allows is refused), read-only (nothing is written and no command runs), auto (only what
its \`allow\` list names runs alone: \`{ kind, under }\` for file kinds, \`{ kind: shell, command }\`).
Choose the least that does the job; a review is read-only.

## Output of a session
\`output: handoff\` for a long run's note, or \`output: { schema: { field: { type, … } } }\` — types
text, number, boolean, enum (with enum), list (with of), object (with fields); optional, description
and example per field. A later step reads it as \`steps.<name>.output.<field>\`.

## Flow
- next: omitted is the step after it; \`end\`; a step's name; \`{ fail: "why" }\`; or a list of
  \`{ when: <condition>, goto: <step> }\` whose first true entry decides, the last one without when.
- onError, onExhausted: fail, continue or \`{ goto: <step> }\`; maxVisits bounds a loop back; timeout
  bounds a step, which has no limit of time without one. notes and remediations are optional.

## Conditions
A map of path to one operator, all true together, with all, any and not:
\`{ steps.review.output.verdict: { equals: ready } }\`. Operators: equals, notEquals, in, contains,
startsWith, matches (RE2, at most 512 characters), exists, isEmpty, lessThan, greaterThan.

## Templates
Text with \`{{ expression }}\`: a path from trigger, inputs, steps, run, workflow, now or remediation
(inside loops also item, iteration and the \`as\` of a foreach), then filters with \`|\`: bullets, json,
truncate(n), lower, upper, default("text"), date("format"), last, summaries. No logic, no calls.

## Never
- A workflow never approves a call by itself outside an \`auto\` allow list, and there is no mode that
  skips the rules. Prefer read-only and rules-then-human.
- Saving never activates: the person activates a version after reviewing it.
- Do not invent fields, actions or triggers: what the schema does not have, the validation refuses.
- Write the whole text, from \`format\` to the last step, every time you propose one.

## Example
\`\`\`yaml
${GUIDE_EXAMPLE}\`\`\`
`;
