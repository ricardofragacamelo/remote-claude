import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';

import type {
  DryRunChoice,
  StoredTestCase,
  TestCaseFields,
  TestCaseWrite,
  WorkflowTestCaseStore,
} from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { workflows, workflowTestCases } from '@infra/database/schema';
import { runLogged } from '../query-logging';
import { isUniqueViolation } from './run-rows';

type Row = typeof workflowTestCases.$inferSelect;

function caseOf(row: Row): StoredTestCase {
  return {
    id: row.id,
    workflowId: row.workflowId,
    userId: row.userId,
    name: row.name,
    inputs: row.inputs,
    choices: row.choices as DryRunChoice[],
    failures: row.failures,
    from: row.fromStep,
    expectedPath: row.expectedPath,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function columnsOf(
  fields: TestCaseFields,
): Omit<
  typeof workflowTestCases.$inferInsert,
  'id' | 'workflowId' | 'userId' | 'createdAt' | 'updatedAt'
> {
  return {
    name: fields.name,
    inputs: { ...fields.inputs },
    choices: fields.choices.map((choice) => ({ ...choice })),
    failures: [...fields.failures],
    fromStep: fields.from,
    expectedPath: fields.expectedPath === null ? null : [...fields.expectedPath],
  };
}

/**
 * `workflow_test_cases`, in PostgreSQL (plan 42, B-05, migration `0060`). A create locks the row of
 * the workflow, counts its cases and inserts in one transaction — two creates at the ceiling never
 * both pass —; a name another tab took first breaks the unique index and answers `nameTaken` (S-39).
 */
@Injectable()
export class DrizzleWorkflowTestCases implements WorkflowTestCaseStore {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async list(workflowId: string): Promise<readonly StoredTestCase[]> {
    const rows = await runLogged(
      this.context.logger,
      'workflowTestCases.list',
      this.context.db
        .select()
        .from(workflowTestCases)
        .where(eq(workflowTestCases.workflowId, workflowId))
        .orderBy(asc(workflowTestCases.name)),
    );
    return rows.map(caseOf);
  }

  async create(testCase: StoredTestCase, limit: number): Promise<TestCaseWrite> {
    try {
      return await this.context.db.transaction(async (tx) => {
        await runLogged(
          this.context.logger,
          'workflowTestCases.lockWorkflow',
          tx
            .select({ id: workflows.id })
            .from(workflows)
            .where(eq(workflows.id, testCase.workflowId))
            .for('update'),
        );
        const [counted] = await runLogged(
          this.context.logger,
          'workflowTestCases.count',
          tx
            .select({ total: count() })
            .from(workflowTestCases)
            .where(eq(workflowTestCases.workflowId, testCase.workflowId)),
        );
        if ((counted?.total ?? 0) >= limit) {
          return { kind: 'limit' } as const;
        }
        const rows = await runLogged(
          this.context.logger,
          'workflowTestCases.create',
          tx
            .insert(workflowTestCases)
            .values({
              ...columnsOf(testCase),
              id: testCase.id,
              workflowId: testCase.workflowId,
              userId: testCase.userId,
              createdAt: testCase.createdAt,
              updatedAt: testCase.updatedAt,
            })
            .returning(),
        );
        return { kind: 'written', testCase: caseOf(rows[0] as Row) } as const;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { kind: 'nameTaken' };
      }
      throw error;
    }
  }

  async change(
    workflowId: string,
    caseId: string,
    fields: TestCaseFields,
    at: Date,
  ): Promise<TestCaseWrite> {
    try {
      const rows = await runLogged(
        this.context.logger,
        'workflowTestCases.change',
        this.context.db
          .update(workflowTestCases)
          .set({ ...columnsOf(fields), updatedAt: at })
          .where(
            and(eq(workflowTestCases.workflowId, workflowId), eq(workflowTestCases.id, caseId)),
          )
          .returning(),
      );
      const row = rows[0];
      return row === undefined ? { kind: 'missing' } : { kind: 'written', testCase: caseOf(row) };
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { kind: 'nameTaken' };
      }
      throw error;
    }
  }

  async remove(workflowId: string, caseId: string): Promise<boolean> {
    const rows = await runLogged(
      this.context.logger,
      'workflowTestCases.remove',
      this.context.db
        .delete(workflowTestCases)
        .where(and(eq(workflowTestCases.workflowId, workflowId), eq(workflowTestCases.id, caseId)))
        .returning({ id: workflowTestCases.id }),
    );
    return rows.length > 0;
  }
}
