/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Spaces, the fifth product: its menu between Agent Server and Help with
 * its entries, usable with nobody signed in (the files of this machine
 * need no account) while the other products' menus wait; signed in, the
 * header's switch lists Home, Agent Ready, Agent Studio, Agent Server and
 * Spaces in that order, Spaces shows its two sections — Cloud spaces, which
 * says the stub serves no space, and This machine — and Ctrl+5 leads there.
 */

import { expect, test } from '@playwright/test';
import {
  launchApp,
  loginHeading,
  menuLabels,
  menuOf,
  sidebar,
  signInWithToken,
  type LaunchedApp,
} from './app';

let launched: LaunchedApp;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  launched = await launchApp();
});

test.afterAll(async () => {
  await launched.close();
});

/** The Spaces menu's entries with no recent file: *Open recent* is not there. */
const SPACES_MENU = [
  'Open Spaces',
  'Cloud spaces',
  'This machine',
  'New document…',
  'New notebook…',
  'New deck…',
  'New spreadsheet…',
  'New board…',
  'Open a file…',
];

/** The top-level menus around Spaces (Window sits before Help on macOS only). */
const aroundSpaces = (labels: string[]): string[] =>
  labels.filter(label => label !== 'Window').slice(-3);

test('signed out, the menu lists Spaces between Agent Server and Help, usable with no account', async () => {
  const { app, window } = launched;
  await expect(loginHeading(window)).toBeVisible({ timeout: 60_000 });
  const menu = await menuLabels(app);
  expect(aroundSpaces(Object.keys(menu))).toEqual([
    'Agent Server',
    'Spaces',
    'Help',
  ]);
  expect(menu.Spaces).toEqual(SPACES_MENU);

  const spaces = await menuOf(app, 'Spaces');
  expect(spaces?.enabled).toBe(true);
  // The files of this machine and their list need no account; the cloud
  // spaces are the account's.
  expect(spaces?.entries.map(entry => [entry.label, entry.enabled])).toEqual(
    SPACES_MENU.map(label => [label, label !== 'Cloud spaces'])
  );
  // What needs the account waits for it.
  for (const label of ['Agent Ready', 'Agent Studio', 'Agent Server']) {
    expect((await menuOf(app, label))?.enabled, label).toBe(false);
  }
});

test('signed in, the switch lists Home, Agent Ready, Agent Studio, Agent Server and Spaces', async () => {
  const { window } = launched;
  await signInWithToken(launched);
  const products = window.locator('[data-product]');
  await expect(products).toHaveCount(5);
  expect(
    await products.evaluateAll(buttons =>
      buttons.map(button => [
        button.getAttribute('data-product'),
        (button.getAttribute('aria-label') || button.textContent || '').trim(),
      ])
    )
  ).toEqual([
    ['home', 'Home'],
    ['ready', 'Agent Ready'],
    ['studio', 'Agent Studio'],
    ['server', 'Agent Server'],
    ['spaces', 'Spaces'],
  ]);
});

test('Spaces shows Cloud spaces and This machine', async () => {
  const { window } = launched;
  await window.locator('[data-product="spaces"]').click();
  const cloud = sidebar(window).locator('[data-place="spaces/cloud"]');
  const local = sidebar(window).locator('[data-place="spaces/local"]');
  await expect(cloud).toHaveText(/Cloud spaces/);
  await expect(local).toHaveText(/This machine/);

  // Signed in, Spaces opens on the cloud spaces: the stub serves none, and
  // the page says they were not read.
  await expect(cloud).toHaveAttribute('aria-current', 'page');
  await expect(window.getByTestId('artifacts-cloud')).toBeVisible();
  await expect(window.getByTestId('artifacts-cloud-problem')).toContainText(
    'Your spaces were not read:',
    { timeout: 30_000 }
  );
  await expect(window.getByTestId('artifacts-local')).toBeHidden();

  await local.click();
  await expect(local).toHaveAttribute('aria-current', 'page');
  await expect(window.getByTestId('artifacts-local')).toBeVisible();
  await expect(window.getByTestId('artifacts-cloud')).toBeHidden();
  await expect(
    window.getByTestId('artifacts-local').getByRole('button', {
      name: 'Open a file…',
    })
  ).toBeVisible();
});

test('signed in, the Spaces menu has its entries, each with its shortcut where it has one', async () => {
  const { app } = launched;
  const menu = await menuLabels(app);
  expect(aroundSpaces(Object.keys(menu))).toEqual([
    'Agent Server',
    'Spaces',
    'Help',
  ]);
  expect(menu.Spaces).toEqual(SPACES_MENU);
  // The files moved here from File, and are not in both.
  for (const label of SPACES_MENU) {
    expect(menu.File, label).not.toContain(label);
  }
  const spaces = await menuOf(app, 'Spaces');
  expect(spaces?.enabled).toBe(true);
  expect(spaces?.entries.filter(entry => !entry.enabled)).toEqual([]);
  expect(spaces?.entries[0]).toMatchObject({
    label: 'Open Spaces',
    accelerator: 'CmdOrCtrl+5',
  });
  expect((await menuOf(app, 'Agent Server'))?.enabled).toBe(true);
});

test('the Spaces menu leads to its sections', async () => {
  const { app, window } = launched;
  await window.locator('[data-product="home"]').click();
  // Home lists every product's sections: none of Spaces' is in front.
  await expect(
    sidebar(window).locator('[data-place="spaces/cloud"]')
  ).not.toHaveAttribute('aria-current', 'page');
  const click = (label: string) =>
    app.evaluate(({ Menu }, wanted) => {
      Menu.getApplicationMenu()
        ?.items.find(item => item.label === 'Spaces')
        ?.submenu?.items.find(item => item.label === wanted)
        ?.click();
    }, label);

  await click('Cloud spaces');
  await expect(
    sidebar(window).locator('[data-place="spaces/cloud"]')
  ).toHaveAttribute('aria-current', 'page');
  await click('This machine');
  await expect(
    sidebar(window).locator('[data-place="spaces/local"]')
  ).toHaveAttribute('aria-current', 'page');
});

test('Open Spaces, the entry Ctrl+5 is bound to, goes to Spaces', async () => {
  const { app, window, pageErrors } = launched;
  await window.locator('[data-product="home"]').click();
  // Home lists every product's sections: none of Spaces' is in front.
  await expect(
    sidebar(window).locator('[data-place="spaces/local"]')
  ).not.toHaveAttribute('aria-current', 'page');

  // The shortcut is the menu entry's accelerator (asserted above), which a
  // key pressed in the page does not reach under the test driver: the entry
  // is what runs.
  await app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()
      ?.items.find(item => item.label === 'Spaces')
      ?.submenu?.items.find(item => item.label === 'Open Spaces')
      ?.click();
  });

  // Spaces is found on the section it was left on.
  await expect(
    sidebar(window).locator('[data-place="spaces/local"]')
  ).toHaveAttribute('aria-current', 'page');
  await expect(window.getByTestId('artifacts-local')).toBeVisible();
  expect(pageErrors).toEqual([]);
});
