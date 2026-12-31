/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// Rewrites package.json, in a CI checkout, to what packaging a built app and
// driving it needs: the devDependencies are cut down to electron-builder and
// Playwright, everything else (the dependencies electron-builder packages,
// the scripts, the `build` configuration) is kept. npm resolves every
// devDependency before it omits them (`--omit=dev` took over a minute with
// no lockfile), so they are taken out of the manifest instead.

import { readFileSync, writeFileSync } from 'node:fs';

const KEPT = ['electron-builder', '@playwright/test'];

const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
manifest.devDependencies = Object.fromEntries(
  KEPT.map(name => {
    const range = manifest.devDependencies?.[name];
    if (!range) {
      throw new Error(`package.json has no devDependency ${name}`);
    }
    return [name, range];
  })
);
// The overrides pin packages of the build's own tree, absent from this one.
delete manifest.overrides;
writeFileSync('package.json', `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  `package.json cut down for packaging: ${Object.keys(manifest.dependencies).join(', ')}; ${KEPT.join(', ')}`
);
