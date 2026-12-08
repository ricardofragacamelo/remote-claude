import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';
import type { Response } from 'express';

import {
  dispositionOf,
  WorkflowRunExchangeController,
} from '@adapter/inbound/http/workflow/workflow-run-exchange.controller';
import type { ExportTarget, RunExport } from '@application/workflow';
import { UserId } from '@domain/auth';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

/** A response that keeps what it was told, and can be made to apply back-pressure. */
class FakeResponse extends EventEmitter {
  headersSent = false;
  writableEnded = false;
  destroyed = false;
  statusCode = 0;
  readonly headers: Record<string, string> = {};
  readonly written: Uint8Array[] = [];
  full = false;
  req: { headers: Record<string, string | undefined> } = { headers: { 'accept-language': 'en' } };

  status(code: number): this {
    this.statusCode = code;
    return this;
  }
  setHeader(name: string, value: string): void {
    this.headers[name] = value;
    this.headersSent = true;
  }
  write(chunk: Uint8Array): boolean {
    this.written.push(chunk);
    return !this.full;
  }
  end(): void {
    this.writableEnded = true;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

function controllerOf(
  one: (target: ExportTarget) => Promise<void>,
  logger = new RecordingLogger(),
) {
  const exports = {
    one: async (
      _id: string,
      _user: string,
      _format: string,
      _locale: string | null,
      target: ExportTarget,
    ) => {
      await one(target);
      return { fileName: 'r.md', bytes: 3, runs: 1 };
    },
    many: async (
      _ids: readonly string[],
      _user: string,
      _locale: string | null,
      target: ExportTarget,
    ) => {
      await one(target);
      return { fileName: 'runs.zip', bytes: 3, runs: 2 };
    },
  } as unknown as RunExport;
  return new WorkflowRunExchangeController(exports, logger.logger);
}

const user = UserId.create('auth|owner');

describe('the export of runs over HTTP — plan 33, B-09', () => {
  it('names a file with an accent in UTF-8, and an ASCII fallback — S-15', () => {
    expect(dispositionOf('Revisão "x".zip')).toBe(
      'attachment; filename="Revis_o _x_.zip"; filename*=UTF-8\'\'Revis%C3%A3o%20%22x%22.zip',
    );
    expect(dispositionOf("it's (1).md")).toContain("filename*=UTF-8''it%27s%20%281%29.md");
  });

  it('writes, waits for the drain, ends, and logs the size and the duration, never a byte — S-37', async () => {
    const response = new FakeResponse();
    const logger = new RecordingLogger();
    const controller = controllerOf(async (target) => {
      target.start({ fileName: 'r.md', contentType: 'text/markdown' });
      response.full = true;
      const drained = target.write(new Uint8Array([1]));
      response.emit('drain');
      await drained;
      response.full = false;
      await target.write(new Uint8Array([2]));
    }, logger);

    await controller.exportOne('r1', { format: 'md' }, user, response as unknown as Response);

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-disposition']).toContain('r.md');
    expect(response.writableEnded).toBe(true);
    const line = logger.withOp('workflowRun.export')[0];
    expect(line).toMatchObject({ ids: ['r1'], format: 'md', bytes: 3, runs: 1, aborted: false });
    expect(typeof line?.['durationMs']).toBe('number');
    expect(JSON.stringify(logger.lines)).not.toContain('"written"');
  });

  it('lets a refusal before the first byte reach the error envelope', async () => {
    const controller = controllerOf(() => Promise.reject(new Error('refused')));

    await expect(
      controller.exportMany({ ids: ['a'] }, user, new FakeResponse() as unknown as Response),
    ).rejects.toThrow('refused');
  });

  it('cuts the response when it fails after it started, and says so — S-35', async () => {
    const response = new FakeResponse();
    const logger = new RecordingLogger();
    const controller = controllerOf((target) => {
      target.start({ fileName: 'r.zip', contentType: 'application/zip' });
      return Promise.reject(new Error('gone mid-way'));
    }, logger);

    await controller.exportOne('r1', { format: 'bundle' }, user, response as unknown as Response);

    expect(response.destroyed).toBe(true);
    expect(logger.withOp('workflowRun.export')[0]?.msg).toContain('cut after it started');
  });

  it('knows when the client went, and stops waiting for a drain', async () => {
    const response = new FakeResponse();
    let gone = false;
    const controller = controllerOf(async (target) => {
      target.start({ fileName: 'r.md', contentType: 'text/markdown' });
      response.full = true;
      const pending = target.write(new Uint8Array([1]));
      response.emit('close');
      await pending;
      gone = target.gone;
      await target.write(new Uint8Array([2]));
    });

    await controller.exportOne('r1', { format: 'md' }, user, response as unknown as Response);

    expect(gone).toBe(true);
  });
});
