import { useState } from 'react';
import { CircleCheck, CircleHelp, CircleX, FlaskConical, Pencil, Play, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowTestCase, WorkflowTestCaseResult } from '@remote-claude/contracts';

import { Badge } from '@/shared/components/Badge';
import type { BadgeTone } from '@/shared/components/Badge';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import { caseInput } from '../hooks/useTestCases';
import type { CaseRefusal, TestCaseInput, TestCases } from '../hooks/useTestCases';

export interface TestCasesPanelProps {
  readonly cases: TestCases;
  /** What the test on screen was asked with — what "Save as a case" keeps. */
  readonly current: Omit<TestCaseInput, 'name' | 'expectedPath'>;
  /** The way the last test went, when it reached an end — offered as the way expected (S-75). */
  readonly path: readonly string[] | null;
  /** The text on the editor, what "Run all" runs the cases over. */
  readonly text: string;
  /** A case opened: its inputs, answers, failures and start put in the test, and the test run. */
  onOpen(testCase: WorkflowTestCase): void;
}

/** What a result says, with its tone and its icon — never the colour alone. */
function verdictOf(result: WorkflowTestCaseResult): {
  readonly tone: BadgeTone;
  readonly icon: typeof CircleCheck;
} {
  const looks: Record<
    WorkflowTestCaseResult['outcome'],
    { tone: BadgeTone; icon: typeof CircleCheck }
  > = {
    passed: { tone: 'success', icon: CircleCheck },
    diverged: { tone: 'destructive', icon: CircleX },
    needsValue: { tone: 'warning', icon: CircleHelp },
    error: { tone: 'destructive', icon: CircleX },
  };
  return looks[result.outcome];
}

/** The result of one case, in words: passed, or the step it left the way at. */
function Verdict({ result }: { readonly result: WorkflowTestCaseResult }): React.JSX.Element {
  const { t } = useTranslation();
  const look = verdictOf(result);
  const label =
    result.outcome === 'diverged'
      ? t('workflowEditor.cases.diverged', {
          step: result.divergence?.actual ?? t('workflowEditor.cases.theEnd'),
          expected: result.divergence?.expected ?? t('workflowEditor.cases.theEnd'),
        })
      : t(`workflowEditor.casesOutcome.${result.outcome}`);
  return (
    <span className="flex flex-col gap-0.5">
      <Badge tone={look.tone} icon={look.icon} label={label} />
      {result.messageKey !== null && (
        <span className="text-ui-xs text-destructive">
          {t(result.messageKey, result.params ?? {})}
        </span>
      )}
    </span>
  );
}

/** One case: its name — renamed in place —, its last result, and what can be done with it. */
function CaseRow({
  testCase,
  result,
  cases,
  onOpen,
}: {
  readonly testCase: WorkflowTestCase;
  readonly result: WorkflowTestCaseResult | undefined;
  readonly cases: TestCases;
  onOpen(testCase: WorkflowTestCase): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [error, setError] = useState<CaseRefusal | null>(null);
  const { id } = testCase;
  const input = caseInput(testCase);
  return (
    <li className="flex flex-col gap-1 border-b py-2 last:border-b-0">
      <div className="flex items-center gap-1">
        {renaming === null ? (
          <button
            type="button"
            className="min-w-0 flex-1 truncate text-left font-ui-strong hover:underline"
            onClick={() => {
              onOpen(testCase);
            }}
          >
            {testCase.name}
          </button>
        ) : (
          <form
            className="flex min-w-0 flex-1 gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              void cases.change(id, { ...input, name: renaming }).then((refused) => {
                setError(refused);
                if (refused === null) {
                  setRenaming(null);
                }
              });
            }}
          >
            <input
              aria-label={t('workflowEditor.cases.newName')}
              value={renaming}
              maxLength={80}
              className="min-w-0 flex-1 rounded border bg-background px-2 py-1"
              onChange={(event) => {
                setRenaming(event.target.value);
              }}
            />
            <Button size="sm" type="submit">
              {t('workflowEditor.cases.rename')}
            </Button>
          </form>
        )}
        <IconButton
          icon={Pencil}
          label={t('workflowEditor.cases.rename')}
          onClick={() => {
            setRenaming(renaming === null ? testCase.name : null);
          }}
        />
        <IconButton
          icon={Trash2}
          label={t('workflowEditor.cases.remove', { name: testCase.name })}
          onClick={() => {
            void cases.remove(id).then(setError);
          }}
        />
      </div>
      {result !== undefined && <Verdict result={result} />}
      {error !== null && (
        <p role="alert" className="text-ui-xs text-destructive">
          {t(error.messageKey, error.params)}
        </p>
      )}
    </li>
  );
}

/** The heading of the cases: how many, and "Run all" — off while it runs, and with none (S-80). */
function CasesHeader({
  cases,
  text,
}: {
  readonly cases: TestCases;
  readonly text: string;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <FlaskConical aria-hidden className="size-4 text-muted-foreground" />
      <h3 id="test-cases-title" className="font-ui-strong">
        {t('workflowEditor.cases.title')}
      </h3>
      <span className="text-ui-xs text-muted-foreground tabular-nums">
        {t('workflowEditor.cases.count', { count: cases.cases.length, limit: cases.limit })}
      </span>
      <Button
        className="ml-auto"
        size="sm"
        disabled={cases.running || cases.cases.length === 0}
        onClick={() => {
          cases.runAll(text);
        }}
      >
        <Play aria-hidden className="size-3.5" />
        {cases.running ? t('workflowEditor.cases.running') : t('workflowEditor.cases.runAll')}
      </Button>
    </div>
  );
}

/** "Save as a case": a name, and the way the last test went as the one expected (S-75, S-77, S-78). */
function SaveCase({
  cases,
  current,
  path,
}: Pick<TestCasesPanelProps, 'cases' | 'current' | 'path'>): React.JSX.Element {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [expect, setExpect] = useState(true);
  const [refused, setRefused] = useState<CaseRefusal | null>(null);
  const full = cases.cases.length >= cases.limit;
  const expected = expect && path !== null ? [...path] : null;
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        void cases
          .create({ ...current, name: name.trim(), expectedPath: expected })
          .then((error) => {
            setRefused(error);
            if (error === null) {
              setName('');
            }
          });
      }}
    >
      <label className="flex flex-col gap-1 font-ui-strong">
        {t('workflowEditor.cases.name')}
        <input
          value={name}
          maxLength={80}
          aria-invalid={refused !== null}
          aria-describedby={refused === null ? undefined : 'test-case-refused'}
          className="rounded border bg-background px-2 py-1 font-normal"
          onChange={(event) => {
            setName(event.target.value);
            setRefused(null);
          }}
        />
      </label>
      {refused !== null && (
        <p id="test-case-refused" role="alert" className="text-ui-xs text-destructive">
          {t(refused.messageKey, refused.params)}
        </p>
      )}
      <label className="flex items-center gap-2 text-ui-xs">
        <input
          type="checkbox"
          checked={expected !== null}
          disabled={path === null}
          onChange={(event) => {
            setExpect(event.target.checked);
          }}
        />
        {path === null ? t('workflowEditor.cases.noPath') : t('workflowEditor.cases.expectPath')}
      </label>
      <Button type="submit" variant="outline" disabled={name.trim() === '' || full}>
        {full
          ? t('workflowEditor.cases.full', { limit: cases.limit })
          : t('workflowEditor.cases.save')}
      </Button>
    </form>
  );
}

/**
 * The test cases (plan 42, B-12, D-04): "Save as a case" — a name, the inputs, the answers, the
 * failures, the start and, optionally, the way the last test went as the way expected (S-75) —, and
 * the list with "Run all" (passed, or where it left the way — S-76), open, rename and delete. An empty
 * list teaches how to keep the first (S-81).
 */
export function TestCasesPanel({
  cases,
  current,
  path,
  text,
  onOpen,
}: TestCasesPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const empty = !cases.loading && cases.error === null && cases.cases.length === 0;
  return (
    <section aria-labelledby="test-cases-title" className="flex flex-col gap-2 border-t pt-3">
      <CasesHeader cases={cases} text={text} />
      <SaveCase cases={cases} current={current} path={path} />
      {cases.error !== null && <ErrorState error={cases.error} />}
      {cases.runError !== null && <ErrorState error={cases.runError} />}
      {empty ? (
        <EmptyState
          title={t('workflowEditor.cases.emptyTitle')}
          description={t('workflowEditor.cases.emptyHelp')}
        />
      ) : (
        <ul aria-label={t('workflowEditor.cases.list')} className="flex flex-col">
          {cases.cases.map((testCase) => (
            <CaseRow
              key={testCase.id}
              testCase={testCase}
              result={cases.results.get(testCase.id)}
              cases={cases}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
