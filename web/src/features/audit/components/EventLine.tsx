import { createElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { AuditEventFact } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import type { ConversationTarget } from './AuditDetail';
import { FILE_FATE_KEYS, engineOf, eventKindOf, filesOf } from '../lib/event-kinds';

/**
 * A fact of the account in the list, explained by its kind (plan 14, B-26): its icon and its sentence.
 * A kind this build does not know still shows — its raw name, and that this version cannot explain it
 * (S-116).
 */
export function EventLine({ event }: { readonly event: AuditEventFact }): React.JSX.Element {
  const { t } = useTranslation();
  const kind = eventKindOf(event.kind);
  return (
    <span className="flex min-w-0 items-center gap-2">
      {createElement(kind.icon, {
        'aria-hidden': true,
        className: 'size-4 shrink-0 text-muted-foreground',
      })}
      <span className="min-w-0 truncate text-ui-sm" title={event.subjectLabel}>
        {t(kind.sentence, {
          subject: event.subjectLabel,
          kind: event.kind,
          engine: engineOf(event),
        })}
      </span>
    </span>
  );
}

/** Where a fact of the account can lead. */
export interface EventActions {
  onOpenDevice(deviceId: string): void;
  onOpenRule(ruleId: string): void;
  onOpenConversation(target: ConversationTarget): void;
}

export interface EventDetailProps extends EventActions {
  readonly event: AuditEventFact;
}

/**
 * A fact open beside the list, or at its own address: the sentence, and where it leads — the phone's
 * history, the rule in whatever state it is now (S-118), or the files an undo touched, the first few
 * and "N more" (S-117).
 */
export function EventDetail({
  event,
  onOpenDevice,
  onOpenRule,
  onOpenConversation,
}: EventDetailProps): React.JSX.Element {
  const { t } = useTranslation();
  const link = eventKindOf(event.kind).link;
  const files = filesOf(event);

  return (
    <div className="flex flex-col gap-3 text-ui-sm">
      <EventLine event={event} />
      {link === 'device' && (
        <Button variant="outline" onClick={() => onOpenDevice(event.subjectId)}>
          {t('audit.event.openDevice')}
        </Button>
      )}
      {link === 'rule' && (
        <Button variant="outline" onClick={() => onOpenRule(event.subjectId)}>
          {t('audit.action.openRule')}
        </Button>
      )}
      {link === 'conversation' && <ConversationOfFact event={event} onOpen={onOpenConversation} />}
      {link === 'files' && (
        <section aria-label={t('audit.event.files')}>
          <ul className="flex flex-col gap-1">
            {files.shown.map((file) => (
              <li key={file.path} className="flex justify-between gap-2">
                <span className="truncate font-mono" title={file.path}>
                  {file.path}
                </span>
                <span className="text-muted-foreground">{t(FILE_FATE_KEYS[file.fate])}</span>
              </li>
            ))}
          </ul>
          {files.more > 0 && (
            <p className="text-muted-foreground">
              {t('audit.event.moreFiles', { count: files.more })}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

/**
 * The conversation a resume or a fork continued — its folder is the label of the fact, its engine in
 * its details. A fact recorded before the engine was kept leads nowhere, and says nothing.
 */
function ConversationOfFact({
  event,
  onOpen,
}: {
  readonly event: AuditEventFact;
  onOpen(target: ConversationTarget): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const engine = engineOf(event);

  return engine === undefined ? null : (
    <Button
      variant="outline"
      className="self-start"
      onClick={() =>
        onOpen({
          folder: event.subjectLabel,
          conversation: { engine, id: event.subjectId },
          toolUseId: null,
        })
      }
    >
      {t('audit.event.openConversation')}
    </Button>
  );
}
