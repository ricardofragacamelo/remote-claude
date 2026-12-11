import type { PendingInteraction } from '@application/workflow';
import type { ToolSubject } from '@domain/engine';
import { patternForInvocation } from '@domain/permission';
import type { PermissionRequest } from '@domain/permission';

/** What a call acts on, in a few words: its command, its paths, its address — what a card names. */
export function subjectOf(subject: ToolSubject): string {
  return (
    subject.command ??
    subject.paths?.join(', ') ??
    subject.url ??
    subject.pattern ??
    subject.query ??
    subject.tool ??
    subject.description ??
    ''
  );
}

/**
 * What a session of a run asked a person, as the run keeps it while it waits (plan 34, B-24): the
 * questions with their options by label, the plan's text, or the call outside the rules with the
 * pattern of the rule that lets it run again in the reopened session (D-01). A call no pattern can
 * name is not one the run can ask again: `null`.
 */
export function pendingOf(request: PermissionRequest): PendingInteraction | null {
  const interaction = request.interaction;
  if (interaction?.kind === 'question') {
    return {
      requestId: request.id,
      kind: 'question',
      questions: interaction.questions.map((question) => ({
        prompt: question.prompt,
        multiSelect: question.multiSelect,
        options: question.options.map((option) => option.label),
      })),
    };
  }
  if (interaction?.kind === 'plan') {
    return { requestId: request.id, kind: 'plan', plan: interaction.markdown };
  }
  const pattern = patternForInvocation(request.tool, request.projectPath);
  return pattern === null
    ? null
    : {
        requestId: request.id,
        kind: 'permission',
        permission: { kind: request.tool.kind, subject: subjectOf(request.tool.subject), pattern },
      };
}
