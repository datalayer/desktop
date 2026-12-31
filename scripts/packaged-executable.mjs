/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Prints the executable of the unpacked app electron-builder wrote under
 * `dist-electron/` for this platform (`linux-unpacked/`, `win-unpacked/`,
 * the `.app` of `mac-universal/`), for the e2e suite to drive the packaged
 * app:
 *
 *     DATALAYER_DESKTOP_E2E_EXECUTABLE="$(node scripts/packaged-executable.mjs)" npm run test:e2e
 *
 * Exits 1, saying what it looked for, when there is none or more than one.
 *
 * @module scripts/packaged-executable
 */

import { accessSync, constants, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUTPUT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'dist-electron'
);

/** What Electron ships beside the app's own executable on Linux. */
const LINUX_HELPERS = new Set(['chrome-sandbox', 'chrome_crashpad_handler']);

/** The entries of a folder, none when it is not there. */
function entries(folder) {
  return existsSync(folder) ? readdirSync(folder, { withFileTypes: true }) : [];
}

/** Whether a file may be executed. */
function isExecutable(path) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** The executables of the unpacked app for a platform. */
export function packagedExecutables(platform = process.platform) {
  if (platform === 'darwin') {
    // `mac-universal/`, `mac-arm64/` or `mac/`, never the `-temp` folders
    // a universal build merges from.
    return entries(OUTPUT)
      .filter(
        entry =>
          entry.isDirectory() &&
          entry.name.startsWith('mac') &&
          !entry.name.endsWith('-temp')
      )
      .flatMap(folder =>
        entries(join(OUTPUT, folder.name))
          .filter(entry => entry.name.endsWith('.app'))
          .flatMap(app => {
            const macos = join(OUTPUT, folder.name, app.name, 'Contents/MacOS');
            return entries(macos).map(entry => join(macos, entry.name));
          })
      );
  }
  if (platform === 'win32') {
    const folder = join(OUTPUT, 'win-unpacked');
    return entries(folder)
      .filter(entry => entry.isFile() && entry.name.endsWith('.exe'))
      .map(entry => join(folder, entry.name));
  }
  const folder = join(OUTPUT, 'linux-unpacked');
  return entries(folder)
    .filter(
      entry =>
        entry.isFile() &&
        !entry.name.includes('.') &&
        !LINUX_HELPERS.has(entry.name) &&
        isExecutable(join(folder, entry.name))
    )
    .map(entry => join(folder, entry.name));
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const found = packagedExecutables();
  if (found.length !== 1) {
    console.error(
      `Expected one packaged executable under ${OUTPUT} for ${process.platform}, found ${found.length}: ${found.join(', ') || 'none'}. Run npm run package:dir first.`
    );
    process.exit(1);
  }
  process.stdout.write(found[0]);
}
