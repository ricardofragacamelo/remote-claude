import { beforeEach, describe, expect, it } from 'vitest';

import { AuditEntry } from '@domain/audit';
import { PermissionRule } from '@domain/permission';
import { SessionId } from '@domain/session';
import { DescribePermissionRuleUseCase, ListPermissionRulesUseCase } from '@application/permission';
import {
  PERMISSION_NOW,
  PERMISSION_OWNER,
  TEST_PERMISSION_SETTINGS,
  aPermissionModule,
} from '../../../support/builders/permission.builder';
import type { PermissionHarness } from '../../../support/builders/permission.builder';

const DAY_MS = 86_400_000;
const TEN_DAYS_AGO = new Date(PERMISSION_NOW.getTime() - 10 * DAY_MS);

/**
 * The window of the trail a rule's usage is counted over follows the settings screen
 * (`RC_AUDIT_RETENTION_DAYS`, ADR-033): a listing or a description that starts after a change counts
 * over the new window.
 */
describe('the usage of a rule over the audit window in force — ADR-033, S-74', () => {
  let harness: PermissionHarness;
  let days: number;

  beforeEach(() => {
    harness = aPermissionModule();
    days = 30;
    harness.rules.rules.push(
      PermissionRule.restore({
        id: 'rule-1',
        userId: PERMISSION_OWNER,
        sessionId: null,
        projectPath: null,
        pattern: 'shell(git status:*)',
        engine: null,
        decision: 'allow',
        scope: 'always',
        createdAt: new Date(PERMISSION_NOW.getTime() - 20 * DAY_MS),
        // Far ahead: the fake repository lists the active ones by the real clock.
        expiresAt: new Date(PERMISSION_NOW.getTime() + 10_000 * DAY_MS),
        revokedAt: null,
      }),
    );
    harness.trailReader.rows.push({
      seq: 1,
      userId: PERMISSION_OWNER,
      ruleId: 'rule-1',
      entry: AuditEntry.record({
        id: 'entry-1',
        userId: PERMISSION_OWNER,
        sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
        toolUseId: null,
        toolName: 'Bash',
        toolKind: 'shell',
        input: { command: 'git status' },
        decision: 'allowed',
        origin: { deviceId: null, ip: null },
        at: TEN_DAYS_AGO,
        verdict: {
          requestId: 'req-1',
          auto: true,
          ruleId: 'rule-1',
          scope: 'always',
          resolvedBy: null,
          resolvedFrom: null,
        },
      }),
    });
  });

  it('lists a rule with the usage the window of now covers', async () => {
    const list = new ListPermissionRulesUseCase(
      harness.rules,
      harness.clock,
      harness.trailReader,
      harness.folders,
      () => days,
      TEST_PERMISSION_SETTINGS,
    );

    const usage = async (sort: 'grantedAt' | 'useCount') =>
      (
        await list.search({
          userId: PERMISSION_OWNER,
          filter: {
            status: [],
            scope: null,
            decision: null,
            engine: null,
            kind: null,
            folder: null,
            expiresBefore: null,
            q: null,
          },
          sort,
          order: 'desc',
          cursor: null,
          pageSize: 50,
        })
      ).items[0]?.usage;

    expect(await usage('grantedAt')).toEqual({ count: 1, lastUsedAt: TEN_DAYS_AGO });
    expect(await usage('useCount')).toEqual({ count: 1, lastUsedAt: TEN_DAYS_AGO });

    days = 5;

    expect(await usage('grantedAt')).toEqual({ count: 0, lastUsedAt: null });
    expect(await usage('useCount')).toEqual({ count: 0, lastUsedAt: null });
  });

  it('describes a rule with the usage the window of now covers', async () => {
    const describeRule = new DescribePermissionRuleUseCase(
      harness.rules,
      harness.clock,
      harness.folders,
      harness.trailReader,
      () => days,
      TEST_PERMISSION_SETTINGS,
    );

    expect((await describeRule.execute(PERMISSION_OWNER, 'rule-1')).usage).toEqual({
      count: 1,
      lastUsedAt: TEN_DAYS_AGO,
    });

    days = 5;

    expect((await describeRule.execute(PERMISSION_OWNER, 'rule-1')).usage?.count).toBe(0);
  });

  it('keeps a fixed window given as a number', async () => {
    const describeRule = new DescribePermissionRuleUseCase(
      harness.rules,
      harness.clock,
      harness.folders,
      harness.trailReader,
      5,
      TEST_PERMISSION_SETTINGS,
    );

    expect((await describeRule.execute(PERMISSION_OWNER, 'rule-1')).usage?.count).toBe(0);
  });
});
