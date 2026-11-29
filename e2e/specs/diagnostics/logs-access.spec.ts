import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

import { callApi } from '../../fixtures/api';
import { openSignedIn, signIn } from '../../fixtures/auth';
import { connectedStatus, endSession, send, turnsEnded } from '../../fixtures/claude-panel';
import {
  discard,
  downloaded,
  logLines,
  logList,
  logsAddress,
  openChain,
  ownFolder,
} from '../../fixtures/diagnostics';
import { environment } from '../../fixtures/environment';
import { connected, workspaceFor } from '../../fixtures/live-session';
import { closeTab, openFromDraft, workbenchAddress } from '../../fixtures/workbench';
import { scenario } from '../../scenarios';
import type { ScenarioUser } from '../../scenarios';

/**
 * The two promises plan 18 exists for, through the user's door — F5, B-32: **a secret never shows**,
 * typed in a field and in a prompt, on the logs screen, in the chain of its trace and in the file
 * exported (S-117); **the backend's log is the operator's** — somebody else is told why, never offered
 * "see in the logs", and refused at both doors, while the operator reads that person's lines by their
 * user (S-118); and an error a click provoked leads, by "see in the logs", to the chain of its trace in
 * the backend, from the request of the click to its response (S-124).
 */

const diagnostics = scenario('diagnostics');
const expected = diagnostics.expect as {
  nonOperator: ScenarioUser;
  forbiddenCode: string;
  secrets: {
    field: string;
    fieldMarker: string;
    fieldKind: string;
    prompt: string;
    promptMarker: string;
    promptFixture: string;
    redacted: string;
  };
  refusedFolder: string;
};

const context = workspaceFor(diagnostics.user);

/** The error state of the workbench refusing a folder, and the trace it shows. */
function refusal(page: Page): Locator {
  return page
    .getByRole('alert')
    .filter({ has: page.getByRole('button', { name: 'Copy trace id' }) });
}

/** The trace an error state shows — "Trace <id>". */
async function traceShownIn(state: Locator): Promise<string> {
  const label = await state.getByText(/^Trace \S+$/).textContent();
  return (label ?? '').replace(/^Trace /, '');
}

/**
 * Proves `secret` never reaches the operator's screens by the lines `marker` is in: the list, the
 * line opened, the chain of its trace, the search for the secret itself and the exported file — the
 * marker is there each time, so what is checked is the line that carried the secret, not an empty view.
 */
async function neverShown(page: Page, marker: string, secret: string): Promise<void> {
  // The lines that carried it: the marker beside the mark of what the redaction took out.
  await page.goto(
    `${environment.webUrl}${logsAddress({ q: `${marker} ${expected.secrets.redacted}` })}`,
  );
  await expect(logLines(page).first()).toBeVisible();
  await expect(page.locator('body')).not.toContainText(secret);

  // The line opened: its fields, with the mark of what the redaction took out.
  await logLines(page).first().click();
  const opened = page
    .getByRole('region')
    .filter({ has: page.getByRole('button', { name: 'Close the line' }) });
  await expect(opened).toContainText(marker);
  await expect(opened).toContainText(expected.secrets.redacted);
  await expect(page.locator('body')).not.toContainText(secret);

  // The chain of its trace.
  const drawer = await openChain(page, /^Open the chain of trace /);
  await expect(drawer).not.toContainText(secret);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();

  // The export of the view: the line is in it, the secret is not.
  const file = await downloaded(page, () => page.getByRole('button', { name: 'Export' }).click());
  expect(file).toContain(marker);
  expect(file).toContain(expected.secrets.redacted);
  expect(file).not.toContain(secret);

  // Searching for the secret itself finds nothing: what was removed never comes back by any route.
  await page.goto(`${environment.webUrl}${logsAddress({ q: secret })}`);
  await expect(page.getByText('No line matches this view')).toBeVisible();
}

test.describe('the secret that never shows — plan 18, B-32', () => {
  test('18·S-117 — a credential typed in a field and in a prompt never reaches the logs, the chain nor the export', async ({
    page,
  }) => {
    const { secrets } = expected;

    // The field: a command tested against the rules, with the credential in its header.
    await openSignedIn(page, diagnostics.user, '/rules/test');
    await page.getByRole('radio', { name: secrets.fieldKind }).click();
    const evaluated = page.waitForResponse(
      (response) =>
        response.url().includes('/permission-rules/') &&
        (response.request().postData() ?? '').includes(secrets.fieldMarker),
    );
    await page
      .getByRole('textbox', { name: 'Command' })
      .fill(
        `curl -H "Authorization: Bearer ${secrets.field}" https://${secrets.fieldMarker}.invalid`,
      );
    expect((await evaluated).status()).toBeLessThan(400);

    // The prompt: a token pasted into a turn of a session.
    const folder = ownFolder(context().workspace, 's117');
    try {
      await page.goto(`${environment.webUrl}${workbenchAddress(folder)}`);
      await expect(connectedStatus(page)).toBeVisible();
      await openFromDraft(page);
      await send(
        page,
        `${secrets.promptMarker} token ${secrets.prompt} [fixture:${secrets.promptFixture}]`,
      );
      await expect(turnsEnded(page, 2)).toBeVisible();
      await endSession(page);

      await neverShown(page, secrets.fieldMarker, secrets.field);
      await neverShown(page, secrets.promptMarker, secrets.prompt);
    } finally {
      await closeTab(context().user, folder);
      discard(folder);
    }
  });
});

test.describe('the log is the operator’s — plan 18, B-32', () => {
  test('18·S-118 — somebody who does not operate is told why and refused; the operator reads their lines by user', async ({
    page,
    browser,
  }) => {
    const other = await signIn(browser, expected.nonOperator);

    // The screen explains, before a single line is asked for.
    await openSignedIn(page, expected.nonOperator, '/diagnostics/logs');
    await expect(
      page.getByText('The backend’s log is for whoever operates this installation'),
    ).toBeVisible();
    await expect(page.getByText(/Its lines carry what every user sent/)).toBeVisible();
    await expect(logList(page)).toHaveCount(0);

    // An error of theirs offers the trace to copy — never "see in the logs".
    await page.goto(`${environment.webUrl}${workbenchAddress(expected.refusedFolder)}`);
    await expect(refusal(page)).toBeVisible();
    await expect(refusal(page).getByRole('button', { name: 'See in the logs' })).toHaveCount(0);

    // Both doors refuse them: the page of lines, and the live follow.
    const page403 = await callApi(other, '/diagnostics/logs');
    expect(page403.status).toBe(403);
    expect(((await page403.json()) as { error: { code: string } }).error.code).toBe(
      expected.forbiddenCode,
    );
    const socket = await connected(other);
    try {
      const commandId = socket.send('diag.logs.follow', {});
      const refused = await socket.waitFor(
        (frame) => frame.kind === 'error' && frame.correlationId === commandId,
      );
      expect((refused.payload as { code?: string }).code).toBe(expected.forbiddenCode);
    } finally {
      socket.close();
    }

    // The same explanation, translated.
    const portuguese = await browser.newContext({ locale: 'pt-BR' });
    try {
      const ptPage = await portuguese.newPage();
      await openSignedIn(ptPage, expected.nonOperator, '/diagnostics/logs', undefined, 'Entrar');
      await expect(
        ptPage.getByText('O log do backend é de quem opera esta instalação'),
      ).toBeVisible();
    } finally {
      await portuguese.close();
    }

    // The operator reads that person's lines — their sockets signing in — by their user.
    const operator = await browser.newContext();
    try {
      const opPage = await operator.newPage();
      await openSignedIn(opPage, diagnostics.user, logsAddress({ userId: other.userId }));
      await expect(logLines(opPage).first()).toBeVisible();
      await expect(logList(opPage)).toContainText('ws connection authenticated');
    } finally {
      await operator.close();
    }
  });
});

test.describe('from an error to its chain — plan 18, B-32', () => {
  test('18·S-124 — an error a click provoked leads, by "see in the logs", to the chain of its trace', async ({
    page,
  }) => {
    await openSignedIn(page, diagnostics.user, workbenchAddress(expected.refusedFolder));
    const state = refusal(page);
    await expect(state).toBeVisible();

    // The click: "try again" asks the backend once more, and the error then shows the trace of one
    // of the refusals that click got back — never the one from before it.
    const before = await traceShownIn(state);
    const refused: string[] = [];
    page.on('response', (response) => {
      const trace = response.headers()['x-trace-id'];
      if (response.status() >= 400 && trace !== undefined) {
        refused.push(trace);
      }
    });
    await state.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => traceShownIn(state)).not.toBe(before);
    const traceId = await traceShownIn(state);
    expect(refused).toContain(traceId);

    // "See in the logs": the backend's lines of that trace.
    await state.getByRole('button', { name: 'See in the logs' }).click();
    await page.waitForURL(
      (url) => url.pathname === '/diagnostics/logs' && url.searchParams.get('traceId') === traceId,
    );
    await expect(logList(page)).toContainText('http request');
    await expect(logList(page)).toContainText('http response');

    // And the chain: the edge it came in by, from the request to the response that closed it.
    const drawer = await openChain(page, `Open the chain of trace ${traceId}`);
    await expect(drawer.getByText(traceId, { exact: true })).toBeVisible();
    await expect(drawer.getByRole('heading', { name: 'HTTP and socket' })).toBeVisible();
    const bars = drawer.getByRole('list', { name: 'Operations of the chain' });
    await expect(bars).toContainText('http.request');
    await expect(bars).not.toContainText('hanging — no answer yet');
    await expect(drawer).toContainText('http request');
    await expect(drawer).toContainText('http response');
  });
});
