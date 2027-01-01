/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A board of this machine: the app launched on a `.board` file, with nobody
 * signed in, opens it in the board editor (its title, its columns, its
 * card); a card added there makes the file unsaved, and Save writes it to
 * the file as YAML. A second board handed to the running app opens beside
 * the first, and the time it takes is said in the run's log.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './app';

const boardOf = (title: string, card: string): string =>
  [
    'board:',
    `  title: ${title}`,
    'columns:',
    '  - id: todo',
    '    name: To do',
    '  - id: done',
    '    name: Done',
    'cards:',
    '  - id: c1',
    '    column: todo',
    `    title: ${card}`,
    '',
  ].join('\n');

let folder: string;
let launched: LaunchedApp;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'desktop-e2e-boards-'));
  writeFileSync(join(folder, 'plan.board'), boardOf('Launch plan', 'Write'));
  writeFileSync(join(folder, 'next.board'), boardOf('Next quarter', 'Hire'));
  launched = await launchApp({ files: [join(folder, 'plan.board')] });
});

test.afterAll(async () => {
  await launched.close();
  rmSync(folder, { recursive: true, force: true });
});

test('a .board file the app is launched on opens in the board editor', async () => {
  const { window } = launched;
  const editor = window.locator(
    '[data-testid="file-editor"][data-file-kind="board"]'
  );
  await expect(editor).toBeVisible({ timeout: 60_000 });
  await expect(editor.locator('[data-board] h2')).toHaveText('Launch plan', {
    timeout: 60_000,
  });
  await expect(editor.getByText('To do', { exact: true })).toBeVisible();
  await expect(editor.getByText('Done', { exact: true })).toBeVisible();
  await expect(editor.getByText('Write', { exact: true })).toBeVisible();
});

test('a card added is unsaved, and Save writes the file', async () => {
  const { window, pageErrors } = launched;
  const editor = window.locator(
    '[data-testid="file-editor"][data-file-kind="board"]'
  );
  await editor.getByRole('button', { name: 'Add a card to To do' }).click();
  await window.keyboard.type('Review the copy');
  await window.keyboard.press('Enter');
  await expect(editor.getByText('Review the copy')).toBeVisible();
  await expect(editor.getByText('Not saved')).toBeVisible();

  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(() => readFileSync(join(folder, 'plan.board'), 'utf8'))
    .toContain('title: Review the copy');
  await expect(editor.getByText('Not saved')).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test('a card is dropped below an empty column’s cards, and lands in it', async () => {
  const { window } = launched;
  const card = window.locator('[data-board-card][data-board-id="c1"]');
  const column = window.locator('[data-board-column][data-board-id="done"]');
  const from = await card.boundingBox();
  const to = await column.boundingBox();
  if (!from || !to) {
    throw new Error('The card or the column is not drawn.');
  }
  await window.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await window.mouse.down();
  await window.mouse.move(to.x + to.width / 2, to.y + to.height + 60, {
    steps: 8,
  });
  await expect(column.locator('[data-board-drop-line]')).toBeVisible();
  await window.mouse.up();
  await expect(column.locator('[data-board-card]')).toHaveCount(1);

  // Saved: an app closed on an unsaved board asks first, and would wait.
  const editor = window.locator(
    '[data-testid="file-editor"][data-file-kind="board"]'
  );
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor.getByText('Not saved')).toBeHidden();
  expect(readFileSync(join(folder, 'plan.board'), 'utf8')).toMatch(
    /id: c1\s+column: done/
  );
});

test('a second board handed to the running app opens at once', async () => {
  const { app, window } = launched;
  const path = join(folder, 'next.board');
  const asked = Date.now();
  await app.evaluate(({ app: electronApp }, file) => {
    electronApp.emit('second-instance', {}, ['datalayer-desktop', file], '/');
  }, path);
  await expect(
    window.locator('[data-board] h2', { hasText: 'Next quarter' })
  ).toBeVisible({ timeout: 30_000 });
  const took = Date.now() - asked;
  console.log(`[boards] a .board file opened in ${took} ms`);
  // The editor is already loaded: a board opens in well under five seconds.
  expect(took).toBeLessThan(5_000);
});
