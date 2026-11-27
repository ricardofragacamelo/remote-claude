import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';

import { verificationCodeOf } from '@domain/auth';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

/** The second account, used wherever the rule is about one user not reaching another's. */
const OTHER = 'auth|other';

/**
 * What plan 17's F1 adds to the device HTTP surface — the device recognising itself (B-06), the
 * push state (B-08), the enriched read (B-09) and the owner's label (B-10) — against the real
 * application and PostgreSQL.
 */
describe('the device HTTP surface — plan 17', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let otherToken: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    token = await identity.accessToken({ subject: SUBJECT });
    otherToken = await identity.accessToken({ subject: OTHER });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    // `audit_events` is not cleaned, and cannot be — the assertions on it are scoped by subject.
    await context().db.execute('DELETE FROM devices');
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());

  const context = (): PersistenceContext =>
    harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT);

  const registration = {
    installId: 'install-0123456789',
    name: 'Pixel 8',
    platform: 'android',
    appVersion: '1.0.0',
    pushToken: 'push-token-abcdef',
    locale: 'pt-BR',
    model: 'Pixel 8',
    osVersion: 'Android 15',
    notificationPermission: 'granted',
  };

  const register = (as: string, body: Record<string, unknown> = registration): request.Test =>
    http().post('/devices').set('authorization', `Bearer ${as}`).send(body);

  /** Approves as whoever `as` is, with a login of now — approving asks for one (plan 17, D-12). */
  const approve = async (as: string, deviceId: string): Promise<request.Response> => {
    const recent = await identity.accessToken({
      subject: as === otherToken ? OTHER : SUBJECT,
      authTime: new Date(),
    });

    return http()
      .post(`/devices/${deviceId}/approval`)
      .set('authorization', `Bearer ${recent}`)
      .send({});
  };

  const revoke = (as: string, deviceId: string): request.Test =>
    http().delete(`/devices/${deviceId}/approval`).set('authorization', `Bearer ${as}`);

  const list = (as: string): request.Test =>
    http().get('/devices').set('authorization', `Bearer ${as}`);

  const detail = (as: string, deviceId: string): request.Test =>
    http().get(`/devices/${deviceId}`).set('authorization', `Bearer ${as}`);

  const rename = (
    as: string,
    deviceId: string,
    body: Record<string, unknown>,
    installId?: string,
  ): request.Test => {
    const call = http()
      .patch(`/devices/${deviceId}`)
      .set('authorization', `Bearer ${as}`)
      .send(body);

    return installId === undefined ? call : call.set('x-install-id', installId);
  };

  /** The trail of one device, oldest first. */
  const trailFor = async (
    deviceId: string,
  ): Promise<{ kind: string; details: Record<string, unknown> | null }[]> => {
    const rows = await context().db.execute(
      `SELECT kind, details FROM audit_events WHERE subject_id = '${deviceId}' ORDER BY seq`,
    );

    return rows.rows.map((row) => ({
      kind: String(row['kind']),
      details: row['details'] as Record<string, unknown> | null,
    }));
  };

  /** Moves one device's instants, as days passing would. */
  const age = async (deviceId: string, column: string, days: number): Promise<void> => {
    await context().db.execute(
      `UPDATE devices SET ${column} = now() - interval '${String(days)} days' WHERE id = '${deviceId}'`,
    );
  };

  describe('the device recognises itself (B-06)', () => {
    // D-04: the code comes back in the 201, and is the one derived from the installation.
    it('answers the verification code in the 201 of the registration, every time', async () => {
      const first = await register(token);
      const again = await register(token);

      expect(first.status).toBe(201);
      expect(first.body.verificationCode).toBe(verificationCodeOf(registration.installId));
      expect(again.body.verificationCode).toBe(first.body.verificationCode);
      expect(first.body.verificationCode).toMatch(/^[A-HJKMNP-Z2-9]{3}-[A-HJKMNP-Z2-9]{3}$/);
    });

    it('keeps what the phone reports about itself', async () => {
      const response = await register(token);

      expect(response.body).toMatchObject({
        model: 'Pixel 8',
        osVersion: 'Android 15',
        reportedName: 'Pixel 8',
        displayName: 'Pixel 8',
        label: null,
        push: { tokenPresent: true, osPermission: 'granted' },
      });
    });

    // Plan 17 · S-01, with the new fields: an app that sends none of them still registers.
    it('reads an app that reports nothing about itself as having said nothing', async () => {
      const response = await register(token, {
        installId: 'install-older',
        name: 'Old phone',
        platform: 'android',
        appVersion: '1.0.0',
      });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        model: null,
        osVersion: null,
        push: { tokenPresent: false, osPermission: null, lastDelivery: null },
      });
    });
  });

  describe('the push state (B-08)', () => {
    // S-23
    it('says the notification is off on the phone when the app reports denied, token or not — S-23', async () => {
      const registered = await register(token, {
        ...registration,
        notificationPermission: 'denied',
      });

      expect(registered.body.push).toMatchObject({ tokenPresent: true, osPermission: 'denied' });
      expect((await detail(token, registered.body.id)).body.push.osPermission).toBe('denied');
    });

    // S-24
    it('says push is not configured without a credential, and the server still answers — S-24', async () => {
      await register(token);

      const response = await list(token);

      expect(response.status).toBe(200);
      expect(response.body.pushConfigured).toBe(false);
    });

    it('says push is configured once the credential file is there and reads', async () => {
      const file = process.env['RC_PUSH_CREDENTIALS_FILE'] ?? '';
      writeFileSync(
        file,
        JSON.stringify({
          client_email: 'sender@example.test',
          private_key: 'not-a-real-key',
          token_uri: 'https://push.invalid/token',
        }),
      );

      try {
        expect((await list(token)).body.pushConfigured).toBe(true);
      } finally {
        writeFileSync(file, 'not json');
      }

      expect((await list(token)).body.pushConfigured).toBe(false);
    });
  });

  describe('the enriched read (B-09)', () => {
    // S-27
    it('lists pending devices first, then by last access — S-27', async () => {
      const old = await register(token, { ...registration, installId: 'i-old', name: 'Old' });
      await approve(token, old.body.id);
      const recent = await register(token, { ...registration, installId: 'i-new', name: 'New' });
      await approve(token, recent.body.id);
      const waiting = await register(token, { ...registration, installId: 'i-wait', name: 'Wait' });
      await age(old.body.id, 'last_seen_at', 3);
      await age(recent.body.id, 'last_seen_at', 1);
      await age(waiting.body.id, 'last_seen_at', 2);

      const listed = (await list(token)).body.devices.map((device: { id: string }) => device.id);

      expect(listed).toEqual([waiting.body.id, recent.body.id, old.body.id]);
    });

    // S-28, at the edge
    it('answers when a pending registration stops being approvable', async () => {
      const registered = await register(token);
      const registeredAt = Date.parse(registered.body.registeredAt);

      expect(Date.parse(registered.body.pendingExpiresAt)).toBe(
        registeredAt + 7 * 24 * 60 * 60 * 1000,
      );
      expect((await approve(token, registered.body.id)).body.pendingExpiresAt).toBeNull();
    });

    // S-29
    it('leaves out a pending device on its eighth day, before the sweep; shows it on the sixth — S-29', async () => {
      const registered = await register(token);

      await age(registered.body.id, 'registered_at', 6);
      expect((await list(token)).body.devices).toHaveLength(1);
      expect((await detail(token, registered.body.id)).status).toBe(200);

      await age(registered.body.id, 'registered_at', 8);
      expect((await list(token)).body.devices).toEqual([]);
      expect((await detail(token, registered.body.id)).status).toBe(404);
    });

    // D-10: revoked devices stay in the answer — the screen's filter hides them.
    it('keeps a revoked device in the list', async () => {
      const registered = await register(token);
      await revoke(token, registered.body.id);

      expect(
        (await list(token)).body.devices.map((device: { status: string }) => device.status),
      ).toEqual(['revoked']);
    });

    // S-30
    it('never answers the push token nor the installation id whole, on any route — S-30', async () => {
      const registered = await register(token);
      const answers = [
        registered.body,
        (await list(token)).body,
        (await detail(token, registered.body.id)).body,
        (await rename(token, registered.body.id, { label: 'Work' })).body,
        (await approve(token, registered.body.id)).body,
        (await revoke(token, registered.body.id)).body,
      ].map((body: unknown) => JSON.stringify(body));

      for (const answer of answers) {
        expect(answer).not.toContain('push-token');
        expect(answer).not.toContain('abcdef');
        expect(answer).not.toContain(registration.installId);
      }
    });

    // S-31
    it('answers a device of somebody else exactly as one that does not exist — S-31', async () => {
      const theirs = await register(otherToken);

      const foreign = await detail(token, theirs.body.id);
      const missing = await detail(token, 'nope');

      expect(foreign.status).toBe(404);
      expect(missing.status).toBe(404);
      expect(foreign.body.error.code).toBe('NOT_FOUND');
      expect(foreign.body.error.messageKey).toBe(missing.body.error.messageKey);
    });

    // S-32
    it('never lists the device of somebody else, not even with the same installation — S-32', async () => {
      const theirs = await register(otherToken);
      await approve(otherToken, theirs.body.id);
      const mine = await register(token);

      const listed = (await list(token)).body.devices;

      expect(listed.map((device: { id: string }) => device.id)).toEqual([mine.body.id]);
      expect(listed[0].status).toBe('pending');
    });

    it('answers the detail in the same shape as an entry of the list', async () => {
      const registered = await register(token);

      const one = (await detail(token, registered.body.id)).body;
      const entry = (await list(token)).body.devices[0];

      expect(one).toEqual(entry);
    });
  });

  describe('the owner names a device (B-10)', () => {
    // S-33
    it('writes the label and records device.renamed with the label before and after — S-33', async () => {
      const registered = await register(token);

      const response = await rename(token, registered.body.id, { label: '  Work phone ' });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        displayName: 'Work phone',
        label: 'Work phone',
        reportedName: 'Pixel 8',
      });
      expect((await trailFor(registered.body.id)).slice(-1)).toEqual([
        { kind: 'device.renamed', details: { from: null, to: 'Work phone' } },
      ]);
    });

    // S-34
    it.each([
      ['an empty label', ''],
      ['a label of spaces', '    '],
      ['a label of 61 characters', 'a'.repeat(61)],
      ['a label with a control character', 'Work\u0007phone'],
    ])('answers 400 INVALID_INPUT for %s, and writes nothing — S-34', async (_, label) => {
      const registered = await register(token);

      const response = await rename(token, registered.body.id, { label });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_INPUT');
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'label' })]),
      );
      expect((await detail(token, registered.body.id)).body.label).toBeNull();
    });

    // S-34, the boundary that passes
    it('takes a label of exactly sixty characters — S-34', async () => {
      const registered = await register(token);

      const response = await rename(token, registered.body.id, { label: 'a'.repeat(60) });

      expect(response.status).toBe(200);
      expect(response.body.label).toBe('a'.repeat(60));
    });

    // S-35
    it('takes the label away with null, back to the reported name — S-35', async () => {
      const registered = await register(token);
      await rename(token, registered.body.id, { label: 'Work phone' });

      const response = await rename(token, registered.body.id, { label: null });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ label: null, displayName: 'Pixel 8' });
      expect((await trailFor(registered.body.id)).slice(-1)).toEqual([
        { kind: 'device.renamed', details: { from: 'Work phone', to: null } },
      ]);
    });

    // S-36
    it('keeps the label when the app reopens under another name — S-36', async () => {
      const registered = await register(token);
      await rename(token, registered.body.id, { label: 'Work phone' });

      const reopened = await register(token, { ...registration, name: 'SM-S918B' });

      expect(reopened.body).toMatchObject({
        label: 'Work phone',
        displayName: 'Work phone',
        reportedName: 'SM-S918B',
        name: 'SM-S918B',
      });
    });

    // S-37
    it('writes nothing and records nothing for the same label again — S-37', async () => {
      const registered = await register(token);
      await rename(token, registered.body.id, { label: 'Work phone' });
      const before = await trailFor(registered.body.id);

      const again = await rename(token, registered.body.id, { label: 'Work phone ' });

      expect(again.status).toBe(200);
      expect(await trailFor(registered.body.id)).toEqual(before);
    });

    // S-38
    it('answers 403 FORBIDDEN when a device asks, and writes nothing — S-38', async () => {
      const registered = await register(token);

      const response = await rename(
        token,
        registered.body.id,
        { label: 'Mine now' },
        registration.installId,
      );

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
      expect((await detail(token, registered.body.id)).body.label).toBeNull();
    });

    // S-39
    it('answers 404 for a device of somebody else, as for one that does not exist — S-39', async () => {
      const theirs = await register(otherToken);

      expect((await rename(token, theirs.body.id, { label: 'Mine' })).status).toBe(404);
      expect((await rename(token, 'nope', { label: 'Mine' })).status).toBe(404);
      expect((await detail(otherToken, theirs.body.id)).body.label).toBeNull();
    });

    it('renames a revoked device too — the label helps tell its history apart', async () => {
      const registered = await register(token);
      await revoke(token, registered.body.id);

      const response = await rename(token, registered.body.id, { label: 'Lost phone' });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ status: 'revoked', displayName: 'Lost phone' });
    });
  });
});
