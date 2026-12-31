/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The app launches: the window opens on the Login page
 * with the two ways to sign in, no web page is embedded (Apps is the
 * app's own page), the menu says what the app can do while signed out, and
 * no renderer can ask for the token.
 */

import { expect, test } from '@playwright/test';
import {
  accountEntries,
  APP_MENU,
  FILE_SESSION_ENTRIES,
  launchApp,
  loginHeading,
  menuLabels,
  menuOf,
  ON_MAC,
  windowUrls,
  type LaunchedApp,
} from './app';

let launched: LaunchedApp;

test.beforeAll(async () => {
  launched = await launchApp();
});

test.afterAll(async () => {
  await launched.close();
});

test('opens on the Login page with a provider sign-in, a handle and password, and the token under More options', async () => {
  const { window } = launched;
  await expect(loginHeading(window)).toBeVisible({ timeout: 60_000 });
  await expect(window.getByTestId('sign-in-github')).toBeVisible();
  await expect(window.getByTestId('sign-in-google')).toBeVisible();
  await expect(window.getByRole('textbox', { name: /Handle/ })).toBeVisible();
  await expect(window.getByRole('textbox', { name: /API Token/ })).toHaveCount(
    0
  );
  await window.getByRole('button', { name: 'More options' }).click();
  await window
    .getByRole('button', { name: 'Sign in with an API token instead' })
    .click();
  await expect(
    window.getByRole('textbox', { name: /API Token/ })
  ).toBeVisible();
  await expect(window).toHaveTitle(/Datalayer/);
});

test('embeds no web page: one window, no child view', async () => {
  const seen = await windowUrls(launched.app);
  expect(seen.urls).toHaveLength(1);
  expect(seen.childViews).toBe(0);
});

test('the menu, signed out: every entry listed, what needs the account greyed out', async () => {
  const menu = await menuLabels(launched.app);
  expect(Object.keys(menu)).toEqual([
    ...(ON_MAC ? [APP_MENU] : []),
    'File',
    'Edit',
    'View',
    'Agent Ready',
    'Agent Studio',
    'Agent Server',
    'Spaces',
    ...(ON_MAC ? ['Window'] : []),
    'Help',
  ]);
  // The files of this machine are under Spaces.
  // What needs the account is listed too, greyed out. Sign out and Quit
  // end File, or are in the app's own menu on macOS.
  expect(menu.File).toEqual(
    ON_MAC
      ? FILE_SESSION_ENTRIES
      : [...FILE_SESSION_ENTRIES, 'Sign out', 'Quit']
  );
  expect(
    (await menuOf(launched.app, 'File'))?.entries.slice(0, 3)
  ).toMatchObject([
    { label: 'Work in a folder…', enabled: false },
    { label: 'New session on Datalayer…', enabled: false },
    { label: 'Import a session…', enabled: false },
  ]);
  expect(await accountEntries(launched.app)).toEqual([
    ['Sign out', false],
    ['Quit', true],
  ]);
  // The window and the clipboard need no account; the pages of the account do.
  expect((await menuOf(launched.app, 'Edit'))?.enabled).toBe(true);
  const view = await menuOf(launched.app, 'View');
  expect(view?.enabled).toBe(true);
  expect(view?.entries.slice(0, 6)).toMatchObject([
    { label: 'Home', enabled: false },
    { label: 'Profile', enabled: false },
    { label: 'Settings…', enabled: false },
    { label: 'Command palette…', enabled: false },
    { label: 'Reload', enabled: true },
    { label: 'Force Reload', enabled: true },
  ]);
  for (const label of ['Agent Ready', 'Agent Studio', 'Agent Server']) {
    expect((await menuOf(launched.app, label))?.enabled, label).toBe(false);
  }
  const help = await menuOf(launched.app, 'Help');
  expect(help?.enabled).toBe(true);
  expect(help?.entries.filter(entry => !entry.enabled)).toEqual([]);
  expect(menu.View.slice(0, 4)).toEqual([
    'Home',
    'Profile',
    'Settings…',
    'Command palette…',
  ]);
  expect(menu['Agent Ready'].slice(0, 3)).toEqual([
    'Open Agent Ready',
    'Audit a website…',
    'Past audits',
  ]);
  expect(menu['Agent Studio']).toEqual([
    'Open Agent Studio',
    'Your agents',
    'Environments',
    'New agent on datalayer.ai',
  ]);
  expect(menu['Agent Server'].slice(0, 10)).toEqual([
    'Open Agent Server',
    'Open approvals',
    'Add a website…',
    'Traffic',
    'Running agents',
    'Sessions',
    'Websites',
    'Actions',
    'Permissions',
    'Open the last session',
  ]);
  // About ends Help, or opens the app's own menu on macOS.
  expect(menu.Help).toEqual([
    'Datalayer docs',
    'Report a problem',
    'GitHub',
    'Developer Tools',
    ...(ON_MAC ? [] : ['About Datalayer Desktop']),
  ]);
  if (ON_MAC) {
    expect(menu[APP_MENU][0]).toBe('About Datalayer Desktop');
  }
});

test('no renderer can ask for the token', async () => {
  const exposed = await launched.window.evaluate(() => {
    const client =
      (window as unknown as { datalayerClient?: Record<string, unknown> })
        .datalayerClient || {};
    return {
      login: typeof client.login,
      credentials: Object.keys(client).filter(name => /credential/i.test(name)),
    };
  });
  expect(exposed).toEqual({ login: 'function', credentials: [] });
});
