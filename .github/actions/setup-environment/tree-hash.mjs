/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// Prints the SHA-256 of the tree npm installed (node_modules/.package-lock.json,
// the lockfile npm keeps of what is in node_modules), nothing when there is
// none: the key node_modules is cached under.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const lock = 'node_modules/.package-lock.json';
if (existsSync(lock)) {
  process.stdout.write(
    createHash('sha256').update(readFileSync(lock)).digest('hex')
  );
}
