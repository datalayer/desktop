/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Sign-in with a stub IAM: with a provider in a
 * sign-in window of its own — IAM asked for the page with the
 * `datalayer://auth` callback, its page sent on to the callback, the token
 * kept, the app signed in, the window closed, the menu with its signed-in
 * entries; the typed token as the second way; sign-out; the token kept
 * across a relaunch.
 */

import { expect, test } from '@playwright/test';
import { startStubIam } from '../mocks/iam';
import {
  accountEntries,
  FILE_SESSION_ENTRIES,
  launchApp,
  loginHeading,
  menuLabels,
  menuOf,
  ON_MAC,
  signInWithToken,
  windowUrls,
  sidebar,
  type LaunchedApp,
} from './app';

test.describe.configure({ mode: 'serial' });

test('signs in with GitHub in a sign-in window, then signs out', async () => {
  const launched = await launchApp();
  const { window, app, iam } = launched;
  try {
    await expect(loginHeading(window)).toBeVisible({ timeout: 60_000 });
    // The form is ready to type: the handle has the focus.
    await expect(window.getByRole('textbox', { name: /Handle/ })).toBeFocused();
    await window.getByTestId('sign-in-github').click();

    await expect(sidebar(window)).toBeVisible({ timeout: 60_000 });
    expect(iam.authzAsked).toHaveLength(1);
    expect(iam.authzAsked[0]).toMatchObject({
      provider: 'github',
      callbackUri: 'datalayer://auth',
    });
    expect(iam.authzAsked[0].nonce).toMatch(/^[0-9a-f]{64}$/);

    await expect.poll(async () => (await windowUrls(app)).urls.length).toBe(1);
    expect((await windowUrls(app)).childViews).toBe(0);

    const menu = await menuLabels(app);
    expect(menu.File).toEqual(
      ON_MAC
        ? FILE_SESSION_ENTRIES
        : [...FILE_SESSION_ENTRIES, 'Sign out', 'Quit']
    );
    expect((await accountEntries(app)).map(([label]) => label)).toEqual([
      'Sign out',
      'Quit',
    ]);

    await window.getByRole('button', { name: /User menu for/ }).click();
    await window.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(loginHeading(window)).toBeVisible({ timeout: 30_000 });
    // Signed out again, the form takes the focus again.
    await expect(window.getByRole('textbox', { name: /Handle/ })).toBeFocused();
    // Signed out, File lists the same entries: only Quit needs no account.
    await expect
      .poll(async () => [
        ...((await menuOf(app, 'File'))?.entries || [])
          .slice(0, 3)
          .map(entry => [entry.label, entry.enabled]),
        ...(await accountEntries(app)),
      ])
      .toEqual([
        ['Work in a folder…', false],
        ['New session on Datalayer…', false],
        ['Import a session…', false],
        ['Sign out', false],
        ['Quit', true],
      ]);
  } finally {
    await launched.close();
  }
});

test('a provider sign-in that fails says why on the Login page', async () => {
  const launched = await launchApp();
  const { window, iam } = launched;
  try {
    await expect(loginHeading(window)).toBeVisible({ timeout: 60_000 });
    await iam.close();
    await window.getByTestId('sign-in-github').click();
    await expect(
      window.getByText(/Datalayer could not sign you in/)
    ).toBeVisible({ timeout: 30_000 });
    await expect(window.getByTestId('sign-in-github')).toBeEnabled();
  } finally {
    await launched.app.close().catch(() => undefined);
  }
});

test('the typed token is the second way, and the token is kept across a relaunch', async () => {
  // One stub IAM for both launches: a launch closes the IAM it started.
  const iam = await startStubIam();
  const first = await launchApp({ iam });
  const { userData } = first;
  await signInWithToken(first);
  await first.close(true);

  const second = await launchApp({ userData, iam });
  try {
    await expect(sidebar(second.window)).toBeVisible({ timeout: 60_000 });
  } finally {
    await second.close();
    await iam.close();
  }
});
