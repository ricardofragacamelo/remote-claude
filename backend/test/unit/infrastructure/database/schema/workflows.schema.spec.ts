import { describe, expect, it } from 'vitest';
import { getTableConfig } from 'drizzle-orm/pg-core';

import {
  workflowActivations,
  workflowDeliveries,
  workflowRunItems,
  workflowSchedules,
  workflowHeldTriggers,
  workflowRemediations,
  workflowRunDecisions,
  workflowRunLogs,
  workflowRunSteps,
  workflowRuns,
  workflowSettings,
  workflowTestCases,
  workflowTriggerKeys,
  workflowVersions,
  workflowWaits,
  workflows,
} from '@infra/database/schema';

const TABLES = [
  workflows,
  workflowVersions,
  workflowActivations,
  workflowRuns,
  workflowRunSteps,
  workflowRemediations,
  workflowRunDecisions,
  workflowTriggerKeys,
  workflowWaits,
  workflowRunLogs,
  workflowSettings,
  workflowHeldTriggers,
];

/**
 * The tables of the workflows, as Drizzle types them (plan 32, B-11) — the queries are typed over
 * this, and a column, an index or a key that drifted from migration `0041` would compile and fail.
 */
describe('the schema of the workflows — plan 32, B-11', () => {
  it('names the tables as the migration does', () => {
    expect(TABLES.map((table) => getTableConfig(table).name)).toEqual([
      'workflows',
      'workflow_versions',
      'workflow_activations',
      'workflow_runs',
      'workflow_run_steps',
      'workflow_remediations',
      'workflow_run_decisions',
      'workflow_trigger_keys',
      'workflow_waits',
      'workflow_run_logs',
      'workflow_settings',
      'workflow_held_triggers',
    ]);
  });

  it('removes what hangs on a workflow and on a run with it, and keeps a run of a deleted workflow', () => {
    const removals = TABLES.flatMap((table) =>
      getTableConfig(table).foreignKeys.map((key) => [
        getTableConfig(table).name,
        getTableConfig(key.reference().foreignTable).name,
        key.onDelete,
      ]),
    );

    expect(removals).toEqual([
      ['workflow_versions', 'workflows', 'cascade'],
      ['workflow_activations', 'workflows', 'cascade'],
      ['workflow_runs', 'workflows', 'set null'],
      ['workflow_runs', 'workflow_versions', 'no action'],
      ['workflow_run_steps', 'workflow_runs', 'cascade'],
      ['workflow_remediations', 'workflow_runs', 'cascade'],
      ['workflow_run_decisions', 'workflow_runs', 'cascade'],
      ['workflow_trigger_keys', 'workflow_runs', 'cascade'],
      ['workflow_waits', 'workflow_runs', 'cascade'],
      ['workflow_run_logs', 'workflow_runs', 'cascade'],
      ['workflow_held_triggers', 'workflows', 'cascade'],
    ]);
  });

  it('declares the indexes, the unique keys and the checks of the migration', () => {
    const named = (table: (typeof TABLES)[number]) => {
      const config = getTableConfig(table);
      return [
        ...config.indexes.map((index) => index.config.name),
        ...config.checks.map((check) => check.name),
        ...config.primaryKeys.map((key) => key.getName()),
      ];
    };

    expect(named(workflowVersions)).toEqual(
      expect.arrayContaining([
        'workflow_versions_workflow_id_number_key',
        'workflow_versions_origin_known',
      ]),
    );
    expect(named(workflowRuns)).toEqual(
      expect.arrayContaining([
        'workflow_runs_active_idx',
        'workflow_runs_status_known',
        'workflow_runs_depth_range',
      ]),
    );
    expect(named(workflowRunSteps)).toEqual(
      expect.arrayContaining(['workflow_run_steps_status_known']),
    );
    expect(named(workflowWaits)).toEqual(expect.arrayContaining(['workflow_waits_kind_known']));
    expect(named(workflowHeldTriggers)).toEqual(
      expect.arrayContaining(['workflow_held_triggers_workflow_id_event_id_key']),
    );
    for (const table of TABLES) {
      expect(named(table).length + getTableConfig(table).columns.length).toBeGreaterThan(0);
    }
  });

  it('keeps a log as bytes', () => {
    const content = getTableConfig(workflowRunLogs).columns.find(
      (column) => column.name === 'content',
    );

    expect(content?.getSQLType()).toBe('bytea');
  });
});

describe('the test cases of a workflow — plan 42, B-05', () => {
  it('names the table, goes with its workflow and keeps the name unique in it', () => {
    const config = getTableConfig(workflowTestCases);

    expect(config.name).toBe('workflow_test_cases');
    expect(
      config.foreignKeys.map((key) => [
        getTableConfig(key.reference().foreignTable).name,
        key.onDelete,
      ]),
    ).toEqual([['workflows', 'cascade']]);
    expect([
      ...config.indexes.map((index) => index.config.name),
      ...config.checks.map((check) => check.name),
    ]).toEqual([
      'workflow_test_cases_workflow_name_key',
      'workflow_test_cases_name_length',
      'workflow_test_cases_inputs_object',
      'workflow_test_cases_choices_array',
      'workflow_test_cases_failures_array',
      'workflow_test_cases_expected_path_array',
    ]);
  });

  it('gives the runs the index of the statistics, and a step its agent', () => {
    expect(getTableConfig(workflowRuns).indexes.map((index) => index.config.name)).toContain(
      'workflow_runs_stats_idx',
    );
    expect(getTableConfig(workflowRunSteps).columns.map((column) => column.name)).toContain(
      'agent',
    );
  });
});

describe('the tables later plans added — plans 34 and 37', () => {
  it('goes with the run, or with the workflow, each of them', () => {
    expect(
      [workflowRunItems, workflowDeliveries, workflowSchedules].map((table) => {
        const config = getTableConfig(table);
        return [
          config.name,
          config.foreignKeys.map((key) => getTableConfig(key.reference().foreignTable).name),
          config.indexes.length + config.checks.length + config.primaryKeys.length > 0,
        ];
      }),
    ).toEqual([
      ['workflow_run_items', ['workflow_runs'], true],
      ['workflow_deliveries', ['workflow_runs'], true],
      ['workflow_schedules', ['workflows'], true],
    ]);
  });
});
