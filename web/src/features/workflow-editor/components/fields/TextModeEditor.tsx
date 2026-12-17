import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';

import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { readYaml, valueAsYaml } from '../../lib/field-yaml';

export interface TextModeEditorProps {
  readonly value: unknown;
  readonly label: string;
  /** Why this field is only text — a union the form cannot draw a control for —, or `null`. */
  readonly hint: string | null;
  onChange(value: unknown): void;
}

/**
 * One field as the text writes it, in YAML: read before it goes back to the workflow — a value that
 * does not read says the line and is never applied. The visual editor is still a click away.
 */
export function TextModeEditor({
  value,
  label,
  hint,
  onChange,
}: TextModeEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const written = valueAsYaml(value);
  const [draft, setDraft] = useState(written);
  const [seen, setSeen] = useState(written);
  if (written !== seen) {
    setSeen(written);
    setDraft(written);
  }
  const reading = readYaml(draft);
  const changed = draft !== written;
  return (
    <div className="flex flex-col gap-1.5">
      {hint !== null && <p className="text-ui-xs text-muted-foreground">{hint}</p>}
      <textarea
        aria-label={t('workflowEditor.field.textOf', { field: label })}
        value={draft}
        spellCheck={false}
        rows={Math.min(12, Math.max(3, draft.split('\n').length + 1))}
        aria-invalid={!reading.ok}
        className={cn(
          'w-full min-w-0 resize-y rounded-lg border bg-background p-2 font-mono text-ui-xs',
          'focus-visible:outline-2 focus-visible:outline-ring',
          reading.ok ? 'border-border' : 'border-destructive',
        )}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
      />
      <div className="flex items-center gap-2">
        {!reading.ok && (
          <p role="alert" className="text-ui-xs text-destructive">
            {reading.line === null
              ? t('workflowEditor.field.yamlInvalid')
              : t('workflowEditor.field.yamlInvalidAt', { line: reading.line })}
          </p>
        )}
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={!changed || !reading.ok}
          onClick={() => {
            if (reading.ok) onChange(reading.value);
          }}
        >
          <Check className="size-4" aria-hidden />
          {t('workflowEditor.field.applyText')}
        </Button>
      </div>
    </div>
  );
}
