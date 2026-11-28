import { describe, expect, it } from 'vitest';
import type { Response } from 'express';

import {
  ChangeLogLevelUseCase,
  ExportLogsUseCase,
  QueryLogsUseCase,
  ReadCapabilitiesUseCase,
} from '@application/diagnostics';
import type { LogLevelControl } from '@application/diagnostics';
import { DiagnosticsController } from '@adapter/inbound/http/diagnostics/diagnostics.controller';
import {
  logFilterQuerySchema,
  logPageQuerySchema,
} from '@adapter/inbound/http/diagnostics/diagnostics.dto';
import { logFilterFields } from '@adapter/inbound/log-filter.payload';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { LogBuffer, ONE_OPERATOR, OPERATOR } from '../../../../../support/fakes/log-buffer';

const SECRET = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzZWNyZXQifQ.cGxhbnRlZC1zZWNyZXQ';
const PASSWORD = 'planted-password-value';

/** A value every parameter the DTOs accept takes, chosen to match the planted line. */
const VALUES: Readonly<Record<string, string>> = {
  level: 'trace',
  levels: 'info',
  module: 'secrets',
  op: 'plant.',
  traceId: 't-secret',
  sessionId: 's-secret',
  userId: 'auth|planted',
  q: 'planted',
  from: '2026-01-01T00:00:00.000Z',
  to: '2027-01-01T00:00:00.000Z',
  limit: '10',
};

function fakeResponse(): { response: Response; body: () => string } {
  let body = '';
  const response = {
    status: () => response,
    setHeader: () => response,
    write: (chunk: string) => {
      body += chunk;
      return true;
    },
    end: (chunk: string) => {
      body += chunk;
    },
  } as unknown as Response;
  return { response, body: () => body };
}

function controllerOver(buffer: LogBuffer): DiagnosticsController {
  const control: LogLevelControl = {
    configured: 'info',
    current: () => 'info',
    set: () => undefined,
  };
  const levels = new ChangeLogLevelUseCase(buffer.reading, control, buffer.trail, buffer.clock);

  return new DiagnosticsController(
    new ReadCapabilitiesUseCase(ONE_OPERATOR, buffer.store, levels),
    new QueryLogsUseCase(buffer.reading),
    new ExportLogsUseCase(buffer.reading, buffer.trail, buffer.clock),
    levels,
  );
}

/**
 * No route, parameter or header hands a line back before the redaction — S-34: every parameter
 * the DTOs of the logs accept, one at a time, against a line with a secret of every shape.
 */
describe('the redaction of the read, by contract — plan 18, B-13, S-34', () => {
  const buffer = new LogBuffer();
  buffer.write({
    level: 'debug',
    module: 'secrets',
    op: 'plant.secret',
    traceId: 't-secret',
    sessionId: 's-secret',
    userId: 'auth|planted',
    msg: `planted Bearer ${SECRET}`,
    password: PASSWORD,
    nested: { url: `/x?token=${SECRET}`, list: [`access_token=${SECRET}`] },
  });
  const controller = controllerOver(buffer);
  const page = new ZodPipe(logPageQuerySchema);
  const filter = new ZodPipe(logFilterQuerySchema);
  const parameters = [...Object.keys(logFilterFields), 'limit'];

  it('knows a value for every parameter the DTOs accept', () => {
    expect(Object.keys(VALUES).sort()).toEqual([...parameters].sort());
  });

  it.each(parameters)('serves the line through the redaction when asked by `%s`', async (name) => {
    const query = { [name]: VALUES[name] };
    const { response, body } = fakeResponse();
    const isFilter = name !== 'limit';

    const answers = [
      controller.readPage(page.transform(query), OPERATOR),
      ...(isFilter ? [controller.readFacets(filter.transform(query), OPERATOR)] : []),
      controller.readTrace('t-secret', OPERATOR),
    ];
    if (isFilter) {
      await controller.export(filter.transform(query), OPERATOR, response);
    }

    const served = JSON.stringify(answers) + body();
    expect(served).toContain('planted');
    expect(served).not.toContain(SECRET);
    expect(served).not.toContain(PASSWORD);
  });

  it('serves it through the redaction from any cursor', () => {
    const cursor = buffer.cursor(1);
    const served = JSON.stringify([
      controller.readPage(page.transform({ after: cursor }), OPERATOR),
      controller.readPage(page.transform({ before: cursor }), OPERATOR),
      controller.readPage(page.transform({ after: 'e7.1' }), OPERATOR),
    ]);

    expect(served).not.toContain(SECRET);
  });
});
