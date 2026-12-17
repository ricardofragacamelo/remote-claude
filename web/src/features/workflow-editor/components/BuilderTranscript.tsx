import { ArrowDown, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { useTranscriptFollow } from '../hooks/useTranscriptFollow';
import type { Ask } from '../lib/quick-asks';

/**
 * Where the assistant's conversation scrolls: its end followed while the person is there, and "Go to
 * the latest" once they scrolled up to read — what arrives never pulls them away from what they read.
 */
export function BuilderTranscript({
  conversationId,
  className,
  children,
}: {
  readonly conversationId: string;
  readonly className?: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { scroller, content, tail } = useTranscriptFollow(conversationId);
  return (
    <div
      ref={scroller}
      data-builder-transcript
      className={cn('relative min-h-0 flex-1 overflow-y-auto overscroll-contain', className)}
    >
      <div ref={content} className="flex min-w-0 flex-col gap-2">
        {children}
      </div>
      {!tail.following && (
        <div className="pointer-events-none sticky bottom-2 flex justify-center">
          <Button
            size="sm"
            variant="outline"
            className="pointer-events-auto bg-background shadow-md"
            onClick={tail.toEnd}
          >
            <ArrowDown className="size-4" aria-hidden />
            {t('workflowEditor.builder.toLatest')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The requests written while the assistant works: each goes when the answer in course ends. */
export function QueuedAsks({
  queued,
  onRemove,
}: {
  readonly queued: readonly Ask[];
  onRemove(index: number): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (queued.length === 0) return null;
  return (
    <section
      aria-label={t('workflowEditor.builder.queuedTitle')}
      className="flex flex-col gap-1 rounded-lg border border-dashed border-border bg-muted/30 p-2"
    >
      <p className="text-ui-xs font-ui-strong">{t('workflowEditor.builder.queuedTitle')}</p>
      <p className="text-ui-xs text-muted-foreground">{t('workflowEditor.builder.queuedHelp')}</p>
      <ol className="flex flex-col gap-1">
        {queued.map((ask, index) => (
          <li
            key={`${String(index)}:${ask.prompt}`}
            className="flex min-w-0 items-start gap-2 rounded-md bg-background px-2 py-1 text-ui-sm"
          >
            <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">{ask.prompt}</span>
            <IconButton
              label={t('workflowEditor.builder.queuedRemove')}
              icon={X}
              onClick={() => {
                onRemove(index);
              }}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
