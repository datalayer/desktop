/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Studio's agents, native: signed in, *Your agents* is the app's own
 * page — no web page embedded — listing the person's agents from Spacer
 * (the stub's), each with what its deployments say; one picked shows its
 * spec on Build, says on Try why it cannot be talked to here, lists its
 * sessions with their lineage on Activity, and pauses its deployment for
 * the version it runs on Deployments; the Agent Studio menu's entry shows
 * the page too.
 */

import { expect, test } from '@playwright/test';
import {
  launchApp,
  signInWithToken,
  goTo,
  windowUrls,
  type LaunchedApp,
} from './app';

let launched: LaunchedApp;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  launched = await launchApp({ appsServices: true });
  await signInWithToken(launched);
});

test.afterAll(async () => {
  await launched.close();
});

test('Agent Studio lists your agents, natively', async () => {
  const { window, app } = launched;
  await goTo(window, 'studio/agents');
  const page = window.getByTestId('apps-page');
  await expect(page.getByRole('heading', { name: 'Your agents' })).toBeVisible({
    timeout: 30_000,
  });
  const row = page.locator('[data-app-row="app-1"]');
  await expect(row).toContainText('Desk');
  await expect(row).toContainText('Live · version 3');
  // Somebody else's public demo is not one of the person's agents.
  await expect(page.locator('[data-app-row]')).toHaveCount(1);
  expect((await windowUrls(app)).childViews).toBe(0);
});

test('an application’s Build shows its Appspec, read-only, with Apps on the web a click away', async () => {
  const { window, iam } = launched;
  const page = window.getByTestId('apps-page');
  await page.locator('[data-app-row="app-1"]').click();
  const build = page.getByTestId('apps-build');
  await expect(build).toContainText('accountant', { timeout: 30_000 });
  await expect(build.locator('pre')).toContainText('name: Desk');
  await expect(build.locator('[data-web-url]')).toHaveAttribute(
    'data-web-url',
    `${iam.url}/studio/apps/app-1?tab=build`
  );
});

test('Try says why the application cannot be talked to here', async () => {
  const page = launched.window.getByTestId('apps-page');
  await page.getByRole('button', { name: 'Try' }).click();
  const tried = page.getByTestId('apps-try');
  await expect(tried).toContainText(
    'None of this agent’s deployments can be talked to here.',
    { timeout: 30_000 }
  );
  await expect(tried).toContainText('is not always on');
});

test('Activity lists its sessions with their lineage', async () => {
  const page = launched.window.getByTestId('apps-page');
  await page.getByRole('button', { name: 'Activity' }).click();
  const row = page.locator('[data-activity-row="ses-2"]');
  await expect(row).toContainText('Close the books', { timeout: 30_000 });
  await expect(row).toContainText('Cloned from ses-1 at turn 2');
  // Its mode, as ai-agents listed it.
  await expect(row.locator('[data-session-mode="team"]')).toHaveCount(1);
});

test('Deployments pauses the deployment for the version it runs', async () => {
  const { window, iam } = launched;
  const page = window.getByTestId('apps-page');
  await page.getByRole('button', { name: 'Deployments' }).click();
  const row = page.locator('[data-deployment-row="dep-1"]');
  await expect(row).toContainText('Live · version 3', { timeout: 30_000 });
  await row.getByRole('button', { name: 'Pause' }).click();
  await expect(page).toContainText('Desk is paused (version 3).');
  await expect(row.getByRole('button', { name: 'Resume' })).toBeVisible();
  expect(iam.stateChanges).toEqual([
    { uid: 'dep-1', version: 3, state: 'paused' },
  ]);
});

test('Agent Studio → Your agents shows it as the sidebar does, and nothing broke', async () => {
  const { app, window, pageErrors } = launched;
  await goTo(window, 'studio/environments');
  await expect(window.getByTestId('apps-page')).toBeHidden();
  await app.evaluate(({ Menu }) => {
    const studio = Menu.getApplicationMenu()?.items.find(
      item => item.label === 'Agent Studio'
    );
    studio?.submenu?.items.find(item => item.label === 'Your agents')?.click();
  });
  await expect(window.getByTestId('apps-page')).toBeVisible();
  expect(pageErrors).toEqual([]);
});
