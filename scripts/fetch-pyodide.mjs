/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Puts Pyodide and what its Jupyter kernel needs in `resources/pyodide`,
 * the renderer's static files: the app runs Python in its window with no
 * CDN and no network (`renderer/services/kernelSources`).
 *
 * What is fetched, each file checked against a SHA-256 before it is kept:
 *
 * - Pyodide's runtime (`pyodide.mjs`, `pyodide.asm.js`, `pyodide.asm.wasm`,
 *   `python_stdlib.zip`, `pyodide-lock.json`), pinned below;
 * - the packages of Pyodide's lock the kernel loads (IPython, micropip,
 *   ssl, sqlite3 and what they depend on) and the ones listed in
 *   `EXTRA_PACKAGES`, by the lock's own hashes;
 * - the kernel's wheels (piplite, pyodide-kernel, the ipykernel and
 *   widgetsnbextension shims, comm), pinned below, in `pypi/` with the
 *   `all.json` index piplite reads.
 *
 * A file already there with the right hash is not fetched again, so a
 * second run needs no network. `manifest.json` says what the folder
 * holds; the renderer reads it to point the kernel at the files.
 *
 * `node scripts/fetch-pyodide.mjs` (run by `npm run build`).
 *
 * @module scripts/fetch-pyodide
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Pyodide's version: the one the kernel's wheels are built for. */
export const PYODIDE_VERSION = '0.27.1';

const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

/** Pyodide's runtime, each file with its SHA-256. */
export const RUNTIME_FILES = {
  'pyodide.mjs':
    'af4d025bfbab868d857c74148aa06f18913454e5f7c280922c561c5b4c9c145c',
  'pyodide.asm.js':
    '865ed4ad7c44a6527151f693084bb69279469667df7da61b555d35379c182d95',
  'pyodide.asm.wasm':
    'ff2a1ae2762f8abb73c4d30de9a2b8f46b96af994df0e534cca97b396713c7b3',
  'python_stdlib.zip':
    '2be1031dab638f0a620da9a4bef630d373669ffb2e17a0efddb04666633f91c6',
  'pyodide-lock.json':
    'ea42c47ebdcbce314b30484c91de065e2806e7611851d2e6e3cd87efd71e0a28',
};

/** The packages of the lock loaded with Pyodide: what the kernel imports. */
export const LOCK_PACKAGES = ['micropip', 'ssl', 'sqlite3', 'ipython'];

/**
 * More packages of the lock to ship beside, each with what it depends on:
 * a notebook then installs one with `%pip install <name>`, offline. None
 * by default, for the app's size: numpy adds 12 MB, pandas 23 MB,
 * matplotlib 23 MB with what it depends on. A package not listed here is
 * not in the app.
 */
export const EXTRA_PACKAGES = [];

const DATALAYER_PYPI = 'https://assets.datalayer.tech/pypi/';

/** The kernel's wheels, outside Pyodide's lock: name, version, where, SHA-256. */
export const WHEELS = [
  {
    name: 'piplite',
    version: '0.5.1',
    filename: 'piplite-0.5.1-py3-none-any.whl',
    url: `${DATALAYER_PYPI}piplite-0.5.1-py3-none-any.whl`,
    sha256: 'c7c8c7ded720dc3a9f3346607d95f70cd490cb0b27c6a67918e0cfadb5c50315',
  },
  {
    name: 'pyodide-kernel',
    version: '0.5.1',
    filename: 'pyodide_kernel-0.5.1-py3-none-any.whl',
    url: `${DATALAYER_PYPI}pyodide_kernel-0.5.1-py3-none-any.whl`,
    sha256: '0d556c201e155c19ddb3da7cc6b6cf2b18daeeb399f2978cf3c206ba42ccfacc',
  },
  {
    name: 'ipykernel',
    version: '6.9.2',
    filename: 'ipykernel-6.9.2-py3-none-any.whl',
    url: `${DATALAYER_PYPI}ipykernel-6.9.2-py3-none-any.whl`,
    sha256: 'd53285dbf2d9e7730a911ed3a1fe245b4747710930636c2fd000354c5614fbc9',
  },
  {
    name: 'widgetsnbextension',
    version: '3.6.999',
    filename: 'widgetsnbextension-3.6.999-py3-none-any.whl',
    url: `${DATALAYER_PYPI}widgetsnbextension-3.6.999-py3-none-any.whl`,
    sha256: '9fbb27700eb35a49469b9c8c51e9ba434348372d07d7c6063839dd4462b27e97',
  },
  {
    name: 'widgetsnbextension',
    version: '4.0.999',
    filename: 'widgetsnbextension-4.0.999-py3-none-any.whl',
    url: `${DATALAYER_PYPI}widgetsnbextension-4.0.999-py3-none-any.whl`,
    sha256: 'd603779885ca57bfaeca1099bf9f69d82cd58f616a9a40c8756bc457874d0fa5',
  },
  {
    name: 'comm',
    version: '0.2.2',
    filename: 'comm-0.2.2-py3-none-any.whl',
    url: 'https://files.pythonhosted.org/packages/e6/75/49e5bfe642f71f272236b5b2d2691cf915a7283cc0ceda56357b61daa538/comm-0.2.2-py3-none-any.whl',
    sha256: 'e6fb86cb70ff661ee8c9c14e7d36d6de3b4066f1441be4063df9c5009f0a64d3',
  },
];

/** The folder of the wheels, under Pyodide's. */
export const PYPI_FOLDER = 'pypi';

/** A package's name as an index writes it. */
const canonical = name => name.toLowerCase().replace(/[-_.]+/g, '-');

/**
 * The packages of a lock to ship for some of them: those, and everything
 * they depend on.
 *
 * @param lock - Pyodide's lock (`pyodide-lock.json`, parsed).
 * @param names - The packages asked.
 *
 * @returns The lock's entries, by name, sorted.
 */
export function closureOf(lock, names) {
  const byName = new Map(
    Object.entries(lock.packages).map(([key, entry]) => [canonical(key), entry])
  );
  const kept = new Map();
  const queue = names.map(canonical);
  while (queue.length > 0) {
    const name = queue.pop();
    if (kept.has(name)) {
      continue;
    }
    const entry = byName.get(name);
    if (!entry) {
      throw new Error(`Pyodide's lock has no package ${name}.`);
    }
    kept.set(name, entry);
    queue.push(...(entry.depends ?? []).map(canonical));
  }
  return [...kept.keys()].sort().map(name => kept.get(name));
}

/**
 * The index piplite reads (`all.json`) for the wheels shipped: each release
 * at a path beside the index, with its hash.
 *
 * @param wheels - The wheels.
 *
 * @returns The index.
 */
export function indexOf(wheels) {
  const index = {};
  for (const wheel of wheels) {
    index[wheel.name] ??= { releases: {} };
    index[wheel.name].releases[wheel.version] = [
      {
        comment_text: '',
        digests: { sha256: wheel.sha256 },
        downloads: -1,
        filename: wheel.filename,
        has_sig: false,
        packagetype: 'bdist_wheel',
        python_version: 'py3',
        requires_python: '>=3.8',
        url: `./${wheel.filename}`,
        yanked: false,
        yanked_reason: null,
      },
    ];
  }
  return index;
}

/**
 * What `manifest.json` says of the folder.
 *
 * @returns The manifest the renderer reads.
 */
export function manifestOf() {
  const piplite = WHEELS.find(wheel => wheel.name === 'piplite');
  return {
    version: PYODIDE_VERSION,
    entry: 'pyodide.mjs',
    pipliteWheel: `${PYPI_FOLDER}/${piplite.filename}`,
    index: `${PYPI_FOLDER}/all.json`,
    packages: [...LOCK_PACKAGES],
  };
}

const sha256Of = bytes => createHash('sha256').update(bytes).digest('hex');

/** A file with the hash asked: read when it is there, fetched otherwise. */
async function ensure(path, url, sha256) {
  try {
    const there = await readFile(path);
    if (sha256Of(there) === sha256) {
      return { bytes: there, fetched: false };
    }
  } catch {
    // Not there yet.
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}.`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const got = sha256Of(bytes);
  if (got !== sha256) {
    throw new Error(
      `${url} is not the file expected: SHA-256 ${got}, not ${sha256}. Nothing was kept.`
    );
  }
  await mkdir(dirname(path), { recursive: true });
  // Written beside, then renamed: never half a file.
  await writeFile(`${path}.part`, bytes);
  await rename(`${path}.part`, path);
  return { bytes, fetched: true };
}

/**
 * Fills the folder.
 *
 * @param target - The folder (`resources/pyodide`).
 * @param say - Told each line.
 */
export async function fetchPyodide(target, say = console.log) {
  let fetched = 0;
  let size = 0;
  const one = async (path, url, sha256) => {
    const file = await ensure(join(target, path), url, sha256);
    fetched += file.fetched ? 1 : 0;
    size += file.bytes.length;
    return file.bytes;
  };
  let lock;
  for (const [name, sha256] of Object.entries(RUNTIME_FILES)) {
    const bytes = await one(name, `${PYODIDE_URL}${name}`, sha256);
    if (name === 'pyodide-lock.json') {
      lock = JSON.parse(bytes.toString('utf8'));
    }
  }
  const packages = closureOf(lock, [...LOCK_PACKAGES, ...EXTRA_PACKAGES]);
  for (const entry of packages) {
    await one(
      entry.file_name,
      `${PYODIDE_URL}${entry.file_name}`,
      entry.sha256
    );
  }
  for (const wheel of WHEELS) {
    await one(join(PYPI_FOLDER, wheel.filename), wheel.url, wheel.sha256);
  }
  await writeFile(
    join(target, PYPI_FOLDER, 'all.json'),
    `${JSON.stringify(indexOf(WHEELS), null, 2)}\n`
  );
  await writeFile(
    join(target, 'manifest.json'),
    `${JSON.stringify(manifestOf(), null, 2)}\n`
  );
  say(
    `Pyodide ${PYODIDE_VERSION} is in ${target}: ${packages.length} packages of its lock, ${WHEELS.length} wheels, ${(size / 1024 / 1024).toFixed(1)} MB; ${fetched} file${fetched === 1 ? '' : 's'} fetched.`
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const target = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../resources/pyodide'
  );
  fetchPyodide(target).catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
