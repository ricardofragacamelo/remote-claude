import { Copy, Route } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { childPath, childrenOf, copyText, isBranch, isRedacted } from '../lib/log-format';
import { LogMark } from './LogMark';

export interface JsonTreeProps {
  readonly value: Readonly<Record<string, unknown>>;

  /** Puts a text on the clipboard — the screen says whether it worked. */
  onCopy(text: string): void;
}

/**
 * The structured line, as a tree that opens and closes (plan 18, B-17, S-58): every value can be
 * copied, and so can the path that reaches it. A value the redaction removed is its mark, with no way
 * to reveal it (S-60).
 */
export function JsonTree({ value, onCopy }: JsonTreeProps): React.JSX.Element {
  return (
    <ul className="flex flex-col font-code text-ui-sm">
      {childrenOf(value).map(([key, child]) => (
        <Node
          key={String(key)}
          name={key}
          path={childPath('', key)}
          value={child}
          onCopy={onCopy}
        />
      ))}
    </ul>
  );
}

interface NodeProps {
  readonly name: string | number;
  readonly path: string;
  readonly value: unknown;
  onCopy(text: string): void;
}

/** One key of the tree: a branch that opens, or a leaf with its value. */
function Node({ name, path, value, onCopy }: NodeProps): React.JSX.Element {
  if (!isBranch(value)) {
    return (
      <li className="flex min-w-0 flex-wrap items-center gap-1 py-0.5">
        <Key name={name} />
        <Leaf value={value} />
        <CopyButtons path={path} value={value} onCopy={onCopy} />
      </li>
    );
  }

  return (
    <li className="py-0.5">
      <details open>
        <summary className="cursor-pointer">
          <Key name={name} />
        </summary>
        <CopyButtons path={path} value={value} onCopy={onCopy} />
        <ul className="ml-4 border-l border-border pl-2">
          {childrenOf(value).map(([key, child]) => (
            <Node
              key={String(key)}
              name={key}
              path={childPath(path, key)}
              value={child}
              onCopy={onCopy}
            />
          ))}
        </ul>
      </details>
    </li>
  );
}

function Key({ name }: { readonly name: string | number }): React.JSX.Element {
  return <span className="text-muted-foreground">{String(name)}</span>;
}

function Leaf({ value }: { readonly value: unknown }): React.JSX.Element {
  if (isRedacted(value)) {
    return <LogMark kind="redacted" />;
  }

  return <span className="min-w-0 break-all whitespace-pre-wrap">{JSON.stringify(value)}</span>;
}

function CopyButtons({
  path,
  value,
  onCopy,
}: {
  readonly path: string;
  readonly value: unknown;
  onCopy(text: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <span className="inline-flex">
      <IconButton
        icon={Copy}
        label={t('diagnostics.logs.copyValue', { path })}
        className="md:size-5"
        onClick={() => {
          onCopy(copyText(value));
        }}
      />
      <IconButton
        icon={Route}
        label={t('diagnostics.logs.copyPath', { path })}
        className="md:size-5"
        onClick={() => {
          onCopy(path);
        }}
      />
    </span>
  );
}
