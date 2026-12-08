import { describe, expect, it } from 'vitest';

import { AjvRunSchema } from '@adapter/outbound/workflow/ajv-run.schema';
import { aRunRecord } from '../../../../support/builders/run-record.builder';

const schema = new AjvRunSchema();

describe('the schema of run@1, strict — plan 33, B-13', () => {
  it('takes a record as the export writes it', () => {
    expect(schema.check(aRunRecord())).toEqual([]);
  });

  it('says where a record breaks it, a field it lacks and one it does not have, by path — S-71', () => {
    const fields = schema
      .check({ ...aRunRecord(), extra: true, decisions: 'none' })
      .map((i) => i.field);

    expect(fields).toEqual(expect.arrayContaining(['/extra', '/decisions']));
    expect(schema.check(null).map((issue) => issue.field)).toEqual(['/']);
  });

  it('refuses a decision the box would not keep: its state, author and channel', () => {
    const decision = {
      id: 'd',
      seq: 1,
      step: 's',
      title: 't',
      status: 'maybe',
      answers: null,
      by: 'robot',
      from: 'fax',
      at: null,
    };

    expect(schema.check({ ...aRunRecord(), decisions: [decision] }).map((i) => i.field)).toEqual(
      expect.arrayContaining(['/decisions/0/status', '/decisions/0/by', '/decisions/0/from']),
    );
    expect(schema.check({ ...aRunRecord(), decisions: [null] }).map((i) => i.field)).toEqual(
      expect.arrayContaining(['/decisions/0/status']),
    );
  });
});
